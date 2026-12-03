"""Modelo de vista superior (PC08 Enderezado), como lo plantea el CP1 (sección 3).

Entrada: un RECORTE de la hoja (solo el machete, en horizontal), el mismo formato que usa el
dashboard. Salida: los 8 puntos de la estación.

  golpes, huellas, poros, mal pulido -> PatchCore (ResNet-18 preentrenada, ver patchcore.py).
      Aprende solo con hojas buenas y da un mapa de dónde la hoja se aparta de lo normal.
      Cada zona anómala recibe un TIPO SUGERIDO por su forma y su brillo (fase 1). Ponerle nombre
      con un detector entrenado (YOLO11n) es la fase 2 del CP1, cuando haya rechazos etiquetados.
  hoja ampollada/quemada -> anomalía + segmentación por color (Lab), como dice el CP1: la red
      es poco sensible al color, así que la coloración por calor se busca aparte.
  torcido, ondulado del lomo -> se miden en la vista lateral (CP1: contorno lateral en mm).
  enconchado -> instrumento (galga); se registra a mano en la UI.

El umbral de anomalía y la validación salen de scripts/15_entrenar_patchcore.py.
"""
from __future__ import annotations

import json
import time
from dataclasses import dataclass, field

import cv2
import numpy as np
from PIL import Image

import patchcore as PC

VERSION = "superficie-patchcore-v0.2"
CATALOGO = {
    "torcido": "Torcido", "ondulado": "Ondulado del lomo", "enconchado": "Enconchado",
    "golpes": "Golpes", "huellas": "Huellas", "poros": "Poros",
    "pulido": "Mal pulido", "quemada": "Hoja ampollada/quemada",
}
SUPERFICIE = ("golpes", "huellas", "poros", "pulido", "quemada")
MODELO = PC.MODELOS / "superficie_v2.json"
BANCO = PC.MODELOS / "patchcore_banco.npy"
U = {
    "anomalia": 3.6,        # puntaje PatchCore por encima del máximo de las hojas buenas (lo fija scripts/15)
    "margen_v": 0.10,       # franja superior/inferior del recorte que no se evalúa (bordes, mesa)
    "margen_h": 0.015,
    "quemada_dE": 18.0,     # distancia de color (Lab a*b*) al tono típico del recorte
    "quemada_frac": 0.02,   # fracción del recorte con ese color (recortes buenos: máx 1.9 %)
    "pulido_area": 0.012,   # zona anómala amplia (fracción del recorte) con textura áspera
}
META: dict = {}
if MODELO.exists():
    META = json.loads(MODELO.read_text(encoding="utf-8"))
    U.update(META.get("umbrales", {}))
_banco = None


def banco() -> np.ndarray:
    global _banco
    if _banco is None:
        _banco = np.load(BANCO).astype(np.float32)
    return _banco


@dataclass
class Hallazgo:
    tipo: str
    bbox: list[int]      # [x, y, w, h] en px de la imagen recibida
    score: float
    valor: float = 0.0


@dataclass
class ResultadoSup:
    verdict: str
    confidence: float
    puntos: dict
    hallazgos: list[Hallazgo]
    image_size: tuple[int, int]
    inference_ms: float
    mapa: np.ndarray = field(repr=False, default=None)
    anomalia_max: float = 0.0

    def to_api(self) -> dict:
        return {
            "verdict": self.verdict,
            "confidence": round(self.confidence, 3),
            "mode": "c",
            "detections": [{"bbox": h.bbox, "score": round(h.score, 3), "label": h.tipo} for h in self.hallazgos],
            "image_size": list(self.image_size),
            "inference_ms": round(self.inference_ms, 1),
            "anomalia_max": round(self.anomalia_max, 3),
            "umbral_anomalia": U["anomalia"],
            "puntos": self.puntos,
        }


def _sig(x: float) -> float:
    return float(1 / (1 + np.exp(-x)))


def _interior(shape) -> np.ndarray:
    h, w = shape
    v = np.zeros((h, w), bool)
    v[int(U["margen_v"] * h):h - int(U["margen_v"] * h), int(U["margen_h"] * w):w - int(U["margen_h"] * w)] = True
    return v


def _tipo(r: np.ndarray, zona: np.ndarray, area_rel: float) -> str:
    """Tipo sugerido de una zona anómala (fase 1, por física de la marca con luz de lado)."""
    if area_rel > U["pulido_area"]:
        return "pulido"          # zona amplia y áspera
    marca = zona & (r < -0.25)   # parte oscura de la marca
    if marca.sum() == 0:
        return "poros"
    borde = cv2.dilate(marca.astype(np.uint8), np.ones((7, 7), np.uint8)).astype(bool) & ~marca
    if (r[borde] > 0.35).mean() > 0.25:
        return "golpes"          # sombra con brillo pegado: abolladura vista con luz de lado
    if marca.sum() >= 5:
        ys, xs = np.nonzero(marca)
        (_, _), (a, b), _ = cv2.minAreaRect(np.column_stack([xs, ys]).astype(np.float32))
        if max(a, b) / max(1.0, min(a, b)) >= 3:
            return "huellas"     # marca alargada
    return "poros"               # punto oscuro compacto


def predecir(im: Image.Image) -> ResultadoSup:
    t0 = time.perf_counter()
    rgb = np.array(im.convert("RGB"))
    H0, W0 = rgb.shape[:2]
    a = PC.a_trabajo(rgb)
    h, w = a.shape[:2]
    kx, ky = W0 / w, H0 / h
    dentro = _interior((h, w))

    mapa = PC.mapa_anomalia(a, banco())
    mapa[~dentro] = 0
    amax = float(mapa.max())

    g = cv2.cvtColor(a, cv2.COLOR_RGB2GRAY).astype(np.float32)
    r = g / (cv2.GaussianBlur(g, (0, 0), 12) + 1) - 1        # brillo relativo a la iluminación local

    hall: list[Hallazgo] = []
    # histéresis: el pico debe pasar el umbral; la zona se extiende hasta el 80 % del umbral
    zonas = (mapa > 0.8 * U["anomalia"]).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(zonas)
    for i in range(1, n):
        zona = lab == i
        if mapa[zona].max() <= U["anomalia"]:
            continue
        area_rel = float(zona.mean())
        x, y, bw, bh = (int(st[i, k]) for k in (cv2.CC_STAT_LEFT, cv2.CC_STAT_TOP, cv2.CC_STAT_WIDTH, cv2.CC_STAT_HEIGHT))
        pico = float(mapa[zona].max())
        hall.append(Hallazgo(_tipo(r, zona, area_rel),
                             [int(x * kx), int(y * ky), max(1, int(bw * kx)), max(1, int(bh * ky))],
                             _sig(4 * (pico - U["anomalia"]) + 1), pico))

    # quemada: color fuera del tono típico del recorte (segmentación por color)
    ab = cv2.cvtColor(a, cv2.COLOR_RGB2LAB).astype(np.float32)[..., 1:]
    dE = cv2.GaussianBlur(np.sqrt(((ab - np.median(ab[dentro], axis=0)) ** 2).sum(-1)), (0, 0), 3)
    color = ((dE > U["quemada_dE"]) & dentro).astype(np.uint8)
    color = cv2.morphologyEx(color, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    frac_q = float(color.sum() / dentro.sum())
    if frac_q > U["quemada_frac"]:
        cs, _ = cv2.findContours(color, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        for c in sorted(cs, key=cv2.contourArea, reverse=True)[:3]:
            if cv2.contourArea(c) > 0.2 * U["quemada_frac"] * dentro.sum():
                x, y, bw, bh = cv2.boundingRect(c)
                hall.append(Hallazgo("quemada", [int(x * kx), int(y * ky), int(bw * kx), int(bh * ky)],
                                     _sig(3 * (frac_q / U["quemada_frac"] - 1)), frac_q))

    puntos: dict = {}
    for t in ("golpes", "huellas", "poros"):
        hs = [x for x in hall if x.tipo == t]
        puntos[t] = {"estado": "defecto" if hs else "ok", "valor": len(hs), "unidad": "zonas"}
    pul = [x for x in hall if x.tipo == "pulido"]
    puntos["pulido"] = {"estado": "defecto" if pul else "ok", "valor": len(pul), "unidad": "zonas"}
    puntos["quemada"] = {"estado": "defecto" if frac_q > U["quemada_frac"] else "ok",
                         "valor": round(frac_q * 100, 2), "unidad": "% del recorte",
                         "limite": round(U["quemada_frac"] * 100, 2)}
    for t in ("torcido", "ondulado"):
        puntos[t] = {"estado": "pendiente", "nota": "se mide en la vista lateral (?vista=lateral), en mm"}
    puntos["enconchado"] = {"estado": "pendiente", "nota": "se mide con galga y se registra en la UI"}
    for t in ("golpes", "huellas", "poros", "pulido"):
        puntos[t]["metodo"] = "PatchCore (anomalía) + tipo sugerido"
    puntos["quemada"]["metodo"] = "color (Lab)"
    puntos = {k: dict(nombre=CATALOGO[k], **puntos[k]) for k in CATALOGO}

    hall = sorted(hall, key=lambda x: -x.score)[:10]
    malos = [k for k in SUPERFICIE if puntos[k]["estado"] == "defecto"]
    margen = abs(amax - U["anomalia"])
    conf = max([x.score for x in hall], default=0.0) if malos else _sig(4 * margen + 1)
    return ResultadoSup("DEFECTO" if malos else "OK", float(max(0.5, conf)), puntos, hall, (W0, H0),
                        (time.perf_counter() - t0) * 1000, mapa, amax)


COLORES = {"golpes": (225, 29, 72), "huellas": (217, 119, 6), "poros": (124, 58, 237),
           "pulido": (8, 145, 178), "quemada": (180, 83, 9)}


def dibujar(im: Image.Image, res: ResultadoSup) -> Image.Image:
    """Recorte con el mapa de anomalía encima (como lo vería el operario) y las cajas por tipo."""
    a = np.array(im.convert("RGB")).copy()
    if res.mapa is not None:
        m = cv2.resize(res.mapa, (a.shape[1], a.shape[0]))
        lo = 0.6 * U["anomalia"]
        calor = cv2.applyColorMap(np.clip((m - lo) / (U["anomalia"] * 1.3 - lo) * 255, 0, 255).astype(np.uint8),
                                  cv2.COLORMAP_JET)[..., ::-1]
        alfa = np.clip((m - lo) / (U["anomalia"] - lo), 0, 1)[..., None] * 0.55
        a = (a * (1 - alfa) + calor * alfa).astype(np.uint8)
    grosor = max(2, a.shape[0] // 120)
    for hh in res.hallazgos:
        x, y, w, h = hh.bbox
        c = COLORES.get(hh.tipo, (255, 0, 0))
        cv2.rectangle(a, (x, y), (x + w, y + h), c, grosor)
        cv2.putText(a, hh.tipo, (x, max(14, y - 4)), cv2.FONT_HERSHEY_SIMPLEX, a.shape[0] / 400, c, grosor)
    return Image.fromarray(a)
