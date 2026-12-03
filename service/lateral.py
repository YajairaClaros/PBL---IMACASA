"""Modelo de vista lateral (PC08 Enderezado): ¿la hoja está levantada respecto a la mesa?

Idea: con la cámara a ras de la mesa, una hoja recta apoya en todo su largo y su borde inferior
corre paralelo al riel de la mesa. Si está doblada, el borde se separa del riel (aparece una cuña
oscura), casi siempre hacia la punta.

Pipeline (sin redes, explicable, corre en CPU en ~0.1 s):
  1. recortar_franja: ubica el borde hoja/riel (borde horizontal más fuerte entre 55 % y 75 % de la
     altura) y recorta ±6.5 % de la altura alrededor. Quita la pila del fondo y al operador.
  2. trazar: por columnas, borde inferior de la hoja (mancha brillante y poco saturada) y borde
     superior del riel (borde oscuro→claro debajo de la hoja).
  3. medir: ajusta una recta robusta (RANSAC) al riel y calcula la separación hoja-riel a lo largo.
  4. rasgos: cuánto sube la separación respecto a la base de la hoja (px).
  5. decisión como plantea el CP1: medición en mm contra el límite, sin entrenamiento.
     Torcido: se levanta más de 1.0 mm. Ondulado del lomo: ondas cortas del borde (límite 0.5 mm).
"""
from __future__ import annotations

import json
from dataclasses import dataclass, field
from pathlib import Path

import cv2
import numpy as np

ARRIBA, ABAJO = 0.065, 0.065
BUSCAR = (0.55, 0.75)
W = 1224          # ancho de trabajo en px
STEP = 6          # ancho de cada columna de medición
X_UTIL = (0.03, 0.93)  # fracción del ancho donde se mide (fuera queda la esquina de la máquina)
NOMBRES_RASGOS = ["sube_punta_p75", "sube_p95", "sube_punta_mediana"]


# ---------- 1. recorte ----------
def encontrar_ancla(img: np.ndarray) -> float:
    h, w = img.shape[:2]
    g = cv2.cvtColor(cv2.resize(img, (W, round(h * W / w))), cv2.COLOR_BGR2GRAY).astype(np.float32)
    sy = cv2.Sobel(cv2.GaussianBlur(g, (5, 5), 0), cv2.CV_32F, 0, 1, ksize=3)
    perfil = np.median(sy[:, 60:-60], axis=1)
    H = g.shape[0]
    lo, hi = int(BUSCAR[0] * H), int(BUSCAR[1] * H)
    return (lo + int(np.argmin(perfil[lo:hi]))) / H


def recortar_franja(img: np.ndarray) -> tuple[np.ndarray, tuple[int, int]]:
    """Foto completa (BGR) -> franja hoja/mesa y sus filas (y0, y1) en la foto original."""
    h = img.shape[0]
    a = encontrar_ancla(img)
    y0, y1 = max(0, round((a - ARRIBA) * h)), min(h, round((a + ABAJO) * h))
    return img[y0:y1], (y0, y1)


# ---------- 2-3. trazado y medición ----------
def _trazar(franja: np.ndarray):
    im = cv2.resize(franja, (W, round(franja.shape[0] * W / franja.shape[1])), interpolation=cv2.INTER_AREA)
    H = im.shape[0]
    hsv = cv2.cvtColor(im, cv2.COLOR_BGR2HSV)
    v = cv2.GaussianBlur(hsv[..., 2].astype(np.float32), (5, 5), 0)
    s = hsv[..., 1].astype(np.float32)
    m = ((v > np.percentile(v, 80)) & (s < 60)).astype(np.uint8)
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((5, 15), np.uint8))
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((3, 9), np.uint8))
    sy = cv2.Sobel(v, cv2.CV_32F, 0, 1, ksize=5)
    xs, hoja, riel = [], [], []
    for x in range(int(X_UTIL[0] * W), int(X_UTIL[1] * W), STEP):
        col = m[: int(0.8 * H), x:x + STEP].max(axis=1)
        ys = np.where(col > 0)[0]
        if len(ys) < 4:
            continue
        tramos = np.split(ys, np.where(np.diff(ys) > 2)[0] + 1)
        t = max(tramos, key=len)
        if len(t) < 4:
            continue
        b = int(t[-1])
        seg = sy[b + 2:min(H, b + int(0.3 * H)), x:x + STEP].mean(axis=1)
        if len(seg) < 3:
            continue
        xs.append(x + STEP // 2)
        hoja.append(b)
        riel.append(b + 2 + int(np.argmax(seg)))
    return im, np.array(xs, float), np.array(hoja, float), np.array(riel, float)


def _recta_robusta(x: np.ndarray, y: np.ndarray, umbral: float = 3.0, iters: int = 300) -> np.ndarray:
    """RANSAC simple (sin sklearn): devuelve (pendiente, intercepto)."""
    rng = np.random.default_rng(0)
    mejor, mejor_in = None, -1
    for _ in range(iters):
        i, j = rng.choice(len(x), 2, replace=False)
        if x[i] == x[j]:
            continue
        a = (y[j] - y[i]) / (x[j] - x[i])
        b = y[i] - a * x[i]
        inl = np.abs(y - (a * x + b)) < umbral
        if inl.sum() > mejor_in:
            mejor, mejor_in = inl, inl.sum()
    return np.polyfit(x[mejor], y[mejor], 1)


@dataclass
class Medicion:
    xs: np.ndarray
    borde_hoja: np.ndarray
    riel: np.ndarray            # recta ajustada al riel evaluada en xs
    separacion: np.ndarray      # riel - borde de la hoja (px a ancho 1224)
    rasgos: np.ndarray
    valida: bool
    imagen: np.ndarray = field(repr=False)


def medir(franja: np.ndarray) -> Medicion:
    im, xs, hoja, riel_pts = _trazar(franja)
    if len(xs) < 30:
        return Medicion(xs, hoja, riel_pts, np.zeros_like(xs), np.zeros(len(NOMBRES_RASGOS)), False, im)
    a, b = _recta_robusta(xs, riel_pts)
    riel = a * xs + b
    sep = riel - hoja
    n = len(sep)
    base = np.median(sep[int(0.1 * n):int(0.5 * n)])
    punta = sep[int(0.7 * n):]
    rasgos = np.array([np.percentile(punta, 75) - base,
                       np.percentile(sep - base, 95),
                       np.median(sep[int(0.75 * n):]) - base])
    return Medicion(xs, hoja, riel, sep, rasgos, True, im)


# ---------- 4-5. medición en mm contra el límite (CP1: torcido 1.0 mm, ondulado 0.5 mm) ----------
@dataclass
class Config:
    """Escala y límites. Sin patrón de calibración en estas fotos, la escala es ESTIMADA: la hoja
    visible (~1140 px a ancho 1224) se toma como 22 in (559 mm). En planta se calibra con bloques
    patrón de 0.5/1.0/1.5 mm (CP1 §4.1) y basta con cambiar mm_por_px."""
    mm_por_px: float = 559 / 1140
    limite_torcido_mm: float = 1.0
    limite_ondulado_mm: float = 0.5
    rasgo: str = "sube_p95"            # levantamiento: percentil 95 de la separación sobre la base
    meta: dict = field(default_factory=dict)

    @classmethod
    def cargar(cls, ruta: Path) -> "Config":
        d = json.loads(Path(ruta).read_text(encoding="utf-8"))
        return cls(d["mm_por_px"], d["limite_torcido_mm"], d["limite_ondulado_mm"], d["rasgo"], d.get("meta", {}))

    def guardar(self, ruta: Path) -> None:
        ruta.write_text(json.dumps({"mm_por_px": round(self.mm_por_px, 4), "limite_torcido_mm": self.limite_torcido_mm,
                                    "limite_ondulado_mm": self.limite_ondulado_mm, "rasgo": self.rasgo,
                                    "meta": self.meta}, indent=2, ensure_ascii=False), encoding="utf-8")


def ondulado_mm(m: Medicion, cfg: Config) -> float:
    """Ondas cortas del borde de la hoja: residuo contra una curva suave (grado 3), pico a pico p5-p95."""
    h = m.borde_hoja
    x = np.linspace(0, 1, len(h))
    hm = np.array([np.median(h[max(0, i - 2):i + 3]) for i in range(len(h))])
    res = hm - np.polyval(np.polyfit(x, hm, 3), x)
    return float((np.percentile(res, 95) - np.percentile(res, 5)) * cfg.mm_por_px)


@dataclass
class Resultado:
    veredicto: str            # "RECTO" | "DOBLADO" | "NO_MEDIBLE"
    sube_mm: float            # cuánto se levanta la hoja sobre la mesa (mm, escala estimada)
    ondulado_mm: float
    franja_y: tuple[int, int]
    medicion: Medicion
    limite_mm: float = 1.0

    def to_dict(self) -> dict:
        return {"verdict": self.veredicto, "sube_mm": round(self.sube_mm, 2), "ondulado_mm": round(self.ondulado_mm, 2),
                "franja_y": list(self.franja_y),
                "rasgos_px": dict(zip(NOMBRES_RASGOS, np.round(self.medicion.rasgos, 3).tolist()))}


def predecir(img: np.ndarray, cfg: Config, ya_recortada: bool = False) -> Resultado:
    if ya_recortada:
        franja, fy = img, (0, img.shape[0])
    else:
        franja, fy = recortar_franja(img)
    m = medir(franja)
    if not m.valida:
        return Resultado("NO_MEDIBLE", 0.0, 0.0, fy, m, cfg.limite_torcido_mm)
    sube = float(m.rasgos[NOMBRES_RASGOS.index(cfg.rasgo)] * cfg.mm_por_px)
    return Resultado("DOBLADO" if sube > cfg.limite_torcido_mm else "RECTO", sube, ondulado_mm(m, cfg), fy, m,
                     cfg.limite_torcido_mm)


def tramo_levantado(res: Resultado, cfg: Config) -> np.ndarray:
    """Columnas (x a ancho W) donde la hoja se separa de la mesa más que el límite."""
    m = res.medicion
    n = len(m.separacion)
    sube = (m.separacion - np.median(m.separacion[int(0.1 * n):int(0.5 * n)])) * cfg.mm_por_px
    return m.xs[sube > cfg.limite_torcido_mm]


def dibujar(res: Resultado) -> np.ndarray:
    im = res.medicion.imagen.copy()
    m = res.medicion
    base = np.median(m.separacion) if len(m.separacion) else 0
    for x, yh, yr, s in zip(m.xs, m.borde_hoja, m.riel, m.separacion):
        cv2.circle(im, (int(x), int(yr)), 1, (255, 255, 0), -1)
        cv2.circle(im, (int(x), int(yh)), 2, (0, 0, 255) if s - base > 2 else (0, 200, 0), -1)
    color = (0, 0, 255) if res.veredicto == "DOBLADO" else (0, 200, 0)
    cv2.putText(im, f"{res.veredicto}  se levanta {res.sube_mm:.2f} mm (limite {res.limite_mm:.1f} mm)",
                (8, 26), cv2.FONT_HERSHEY_SIMPLEX, 0.8, color, 2)
    return im


def leer(ruta: Path) -> np.ndarray:
    return cv2.imdecode(np.fromfile(str(ruta), dtype=np.uint8), cv2.IMREAD_COLOR)
