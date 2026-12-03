"""Pipeline de rectitud para la estación de Enderezado (modo b).

preproceso -> segmentación de la hoja (U2-Net vía rembg) -> medición del lomo -> veredicto + bbox

Idea clave: una proyección en perspectiva lleva rectas a rectas. Si el lomo de la hoja es
recto en el mundo, también lo es en la foto (salvo distorsión del lente). Por eso podemos
medir la rectitud aunque la foto no sea perfectamente cenital; lo que NO sale de la foto es
la flecha en milímetros sin una referencia de escala.
"""
from __future__ import annotations

import time
from dataclasses import dataclass, field

import cv2
import numpy as np
from PIL import Image, ImageOps

_SESSION = None


def _session():
    global _SESSION
    if _SESSION is None:
        from rembg import new_session
        _SESSION = new_session("u2net")
    return _SESSION


@dataclass
class Result:
    verdict: str
    confidence: float
    deviation_pct: float            # flecha máxima del lomo / largo de la hoja, en %
    detections: list = field(default_factory=list)
    image_size: tuple = (0, 0)
    inference_ms: float = 0.0
    debug: dict = field(default_factory=dict)

    def to_api(self) -> dict:
        return {
            "verdict": self.verdict,
            "confidence": round(self.confidence, 3),
            "mode": "b",
            "detections": self.detections,
            "image_size": list(self.image_size),
            "inference_ms": round(self.inference_ms, 1),
            "deviation_pct": round(self.deviation_pct, 3),
        }


# --------------------------------------------------------------------------- preproceso
def load_image(path_or_file, max_side: int = 1280) -> Image.Image:
    im = ImageOps.exif_transpose(Image.open(path_or_file)).convert("RGB")
    im.thumbnail((max_side, max_side))
    return im


# --------------------------------------------------------------------------- segmentación
def segment_blade(im: Image.Image, work_side: int = 640) -> np.ndarray:
    """Máscara binaria (uint8 0/255) de la hoja, al tamaño de `im`."""
    from rembg import remove
    small = im.copy(); small.thumbnail((work_side, work_side))
    m = np.array(remove(small, session=_session(), only_mask=True))
    m = cv2.resize(m, im.size, interpolation=cv2.INTER_LINEAR)
    m = (m > 127).astype(np.uint8) * 255
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    n, lab, stats, _ = cv2.connectedComponentsWithStats(m)
    if n <= 1:
        return np.zeros_like(m)
    big = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
    return (lab == big).astype(np.uint8) * 255


# --------------------------------------------------------------------------- medición
def measure_spine(mask: np.ndarray, trim: float = 0.10, tip_trim: float = 0.25, bins: int = 120) -> dict:
    """Mide cuánto se aleja de una recta cada borde largo de la hoja.

    1. PCA de los píxeles de la máscara -> eje largo de la hoja.
    2. Se rota a ese eje y se toman, por tramos, el borde superior e inferior.
    3. A cada borde se le ajusta una recta. Se descarta `trim` del lado de la espiga y
       `tip_trim` del lado de la punta, porque la punta del machete es curva por diseño.
       La punta se reconoce como el extremo más ancho de la hoja.
    4. El lomo es el borde más recto; su residuo máximo / largo = flecha relativa.
    """
    ys, xs = np.nonzero(mask)
    if len(xs) < 500:
        raise ValueError("No se encontró la hoja en la imagen")
    pts = np.column_stack([xs, ys]).astype(np.float64)
    mu = pts.mean(0)
    _, _, vt = np.linalg.svd(pts - mu, full_matrices=False)
    u, v = vt[0], vt[1]                       # eje largo, eje corto
    a = (pts - mu) @ u                        # coordenada a lo largo
    b = (pts - mu) @ v                        # coordenada transversal
    length = a.max() - a.min()
    # ¿de qué lado está la punta? el extremo más ancho (20 % de cada lado)
    def _width(sel):
        return np.ptp(b[sel]) if sel.sum() > 10 else 0.0
    w_lo = _width(a < a.min() + 0.2 * length)
    w_hi = _width(a > a.max() - 0.2 * length)
    tip_at_hi = w_hi >= w_lo
    lo = a.min() + (trim if tip_at_hi else tip_trim) * length
    hi = a.max() - (tip_trim if tip_at_hi else trim) * length
    edges_a, top, bot = [], [], []
    for e0, e1 in zip(np.linspace(lo, hi, bins)[:-1], np.linspace(lo, hi, bins)[1:]):
        sel = (a >= e0) & (a < e1)
        if sel.sum() < 3:
            continue
        edges_a.append((e0 + e1) / 2); top.append(b[sel].min()); bot.append(b[sel].max())
    edges_a, top, bot = map(np.array, (edges_a, top, bot))

    def fit(edge):
        p = np.polyfit(edges_a, edge, 1)
        r = edge - np.polyval(p, edges_a)
        # flecha = distancia perpendicular a la recta (corrige la pendiente)
        r = r / np.sqrt(1 + p[0] ** 2)
        return p, r

    p_top, r_top = fit(top)
    p_bot, r_bot = fit(bot)
    spine_is_top = np.abs(r_top).max() <= np.abs(r_bot).max()
    p, r, edge = (p_top, r_top, top) if spine_is_top else (p_bot, r_bot, bot)
    dev = float(np.abs(r).max() / length * 100)
    return dict(u=u, v=v, mu=mu, a=a, b=b, length=length, bins_a=edges_a,
                spine=edge, fit=p, resid=r, deviation_pct=dev, spine_is_top=spine_is_top,
                width_px=float(np.median(bot - top)))


def defect_bbox(m: dict, frac: float = 0.5) -> list[int]:
    """Caja [x, y, w, h] alrededor del tramo donde el lomo se aleja más de la recta."""
    r = np.abs(m["resid"])
    zone = m["bins_a"][r >= frac * r.max()]
    a0, a1 = zone.min() - 0.03 * m["length"], zone.max() + 0.03 * m["length"]
    sel = (m["a"] >= a0) & (m["a"] <= a1)
    pts = m["mu"] + np.outer(m["a"][sel], m["u"]) + np.outer(m["b"][sel], m["v"])
    x0, y0 = pts.min(0); x1, y1 = pts.max(0)
    return [int(x0), int(y0), int(x1 - x0), int(y1 - y0)]


# --------------------------------------------------------------------------- veredicto
def predict(im: Image.Image, threshold_pct: float = 1.0, mask: np.ndarray | None = None) -> Result:
    t0 = time.perf_counter()
    if mask is None:
        mask = segment_blade(im)
    m = measure_spine(mask)
    dev = m["deviation_pct"]
    defect = dev > threshold_pct
    # confianza: qué tan lejos está la medición del umbral (sigmoide sobre la razón)
    z = (dev - threshold_pct) / (0.35 * threshold_pct)
    p_def = 1 / (1 + np.exp(-z))
    conf = float(p_def if defect else 1 - p_def)
    dets = [{"bbox": defect_bbox(m), "score": round(float(p_def), 3)}] if defect else []
    return Result("DEFECTO" if defect else "OK", conf, dev, dets, im.size,
                  (time.perf_counter() - t0) * 1000, debug={"mask": mask, "measure": m})


def draw(im: Image.Image, res: Result) -> Image.Image:
    """Imagen para la interfaz: contorno, lomo ajustado y caja del defecto."""
    out = np.array(im).copy()
    mask = res.debug["mask"]; m = res.debug["measure"]
    cnts, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    cv2.drawContours(out, cnts, -1, (0, 200, 255), 2)
    to_img = lambda a, b: m["mu"] + np.outer(a, m["u"]) + np.outer(b, m["v"])
    spine = to_img(m["bins_a"], m["spine"]).astype(np.int32)
    line = to_img(m["bins_a"], np.polyval(m["fit"], m["bins_a"])).astype(np.int32)
    cv2.polylines(out, [line], False, (0, 255, 0), 2)
    cv2.polylines(out, [spine], False, (255, 0, 255), 2)
    color = (220, 30, 30) if res.verdict == "DEFECTO" else (30, 170, 60)
    for d in res.detections:
        x, y, w, h = d["bbox"]; cv2.rectangle(out, (x, y), (x + w, y + h), (255, 40, 40), 3)
    s = max(0.6, im.size[0] / 900)
    cv2.putText(out, f"{res.verdict}  flecha {res.deviation_pct:.2f}%", (12, int(36 * s)),
                cv2.FONT_HERSHEY_SIMPLEX, s, color, max(2, int(2 * s)))
    return Image.fromarray(out)


# --------------------------------------------------------------------------- defectos sintéticos
def synthetic_bend(im: Image.Image, mask: np.ndarray, sag_pct: float, center: float = 0.5) -> tuple[Image.Image, np.ndarray]:
    """Dobla la hoja `sag_pct` % de su largo (arco suave con máximo en `center`).

    Sirve para generar casos DEFECTO con flecha conocida mientras no haya fotos reales
    de piezas torcidas. Debe declararse como dato sintético en el reporte.
    """
    m = measure_spine(mask)
    h, w = mask.shape
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float64)
    P = np.stack([xx - m["mu"][0], yy - m["mu"][1]], -1)
    a = P @ m["u"]
    t = (a - m["a"].min()) / m["length"]
    t = np.clip(t, 0, 1)
    # perfil de flexión: 0 en las puntas, 1 en `center`
    prof = np.where(t < center, t / center, (1 - t) / (1 - center))
    prof = np.sin(prof * np.pi / 2) ** 2
    shift = sag_pct / 100 * m["length"] * prof
    map_x = (xx - shift * m["v"][0]).astype(np.float32)
    map_y = (yy - shift * m["v"][1]).astype(np.float32)
    arr = np.array(im)
    fg = cv2.remap(arr, map_x, map_y, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
    new_mask = cv2.remap(mask, map_x, map_y, cv2.INTER_NEAREST, borderValue=0)
    # fondo: rellenar donde estaba la hoja original con inpainting y pegar la hoja doblada
    bg = cv2.inpaint(arr, cv2.dilate(mask, np.ones((9, 9), np.uint8)), 7, cv2.INPAINT_TELEA)
    soft = cv2.GaussianBlur(new_mask, (5, 5), 0)[..., None] / 255.0
    out = (fg * soft + bg * (1 - soft)).astype(np.uint8)
    return Image.fromarray(out), new_mask
