"""PatchCore mínimo (Roth et al., CVPR 2022) sobre onnxruntime, sin PyTorch en el servicio.

1. Cada imagen pasa por una ResNet-18 preentrenada en ImageNet (sin reentrenar). De layer2 y
   layer3 sale un descriptor por parche (cada parche ≈ 8×8 px de la imagen de trabajo).
2. Entrenamiento: los descriptores de hojas BUENAS forman un banco de memoria, reducido con
   muestreo greedy de coreset (se queda con los parches que mejor cubren la variedad normal).
3. Inferencia: la anomalía de cada parche es la distancia a su vecino más cercano en el banco.
   El mapa resultante dice dónde la hoja se aparta de lo normal.
"""
from __future__ import annotations

from pathlib import Path

import cv2
import numpy as np

MODELOS = Path(__file__).resolve().parent / "models"
ONNX = MODELOS / "patchcore_resnet18.onnx"
ALTO = 320                       # alto de trabajo: cerca de la resolución nativa del recorte (poros de ~4 px)
MEDIA = np.array([0.485, 0.456, 0.406], np.float32)
DESV = np.array([0.229, 0.224, 0.225], np.float32)
_sesion = None


def _onnx():
    global _sesion
    if _sesion is None:
        import onnxruntime as ort
        _sesion = ort.InferenceSession(str(ONNX), providers=["CPUExecutionProvider"])
    return _sesion


def a_trabajo(rgb: np.ndarray) -> np.ndarray:
    """Recorte -> alto fijo de ALTO px, conservando la proporción (múltiplo de 16 en el ancho)."""
    h, w = rgb.shape[:2]
    W = max(64, int(round(w * ALTO / h / 16)) * 16)
    return cv2.resize(rgb, (W, ALTO), interpolation=cv2.INTER_AREA)


def caracteristicas(rgb_trabajo: np.ndarray) -> np.ndarray:
    """(h, w, 384) descriptores por parche, con contexto local (promedio 3×3) como en el artículo."""
    x = (rgb_trabajo.astype(np.float32) / 255 - MEDIA) / DESV
    f2, f3 = _onnx().run(None, {"imagen": x.transpose(2, 0, 1)[None]})
    f2, f3 = f2[0].transpose(1, 2, 0), f3[0].transpose(1, 2, 0)
    f3 = _prom3(f3).repeat(2, 0).repeat(2, 1)[:f2.shape[0], :f2.shape[1]]  # layer3 a la malla de layer2
    return np.concatenate([_prom3(f2), _prom3(f3)], axis=2)


def _prom3(f: np.ndarray) -> np.ndarray:
    """Promedio 3×3 por canal (numpy: OpenCV limita el número de canales)."""
    p = np.pad(f, ((1, 1), (1, 1), (0, 0)), mode="edge")
    h, w = f.shape[:2]
    return sum(p[i:i + h, j:j + w] for i in range(3) for j in range(3)) / 9


def coreset(f: np.ndarray, n: int, semilla: int = 0) -> np.ndarray:
    """Muestreo greedy k-center sobre una proyección aleatoria (como PatchCore)."""
    if len(f) <= n:
        return f
    rng = np.random.default_rng(semilla)
    P = rng.normal(size=(f.shape[1], 128)).astype(np.float32) / np.sqrt(128)
    z = f @ P
    elegidos = [int(rng.integers(len(z)))]
    d = np.linalg.norm(z - z[elegidos[0]], axis=1)
    for _ in range(n - 1):
        i = int(d.argmax())
        elegidos.append(i)
        d = np.minimum(d, np.linalg.norm(z - z[i], axis=1))
    return f[elegidos]


def distancia_minima(f: np.ndarray, banco: np.ndarray, bloque: int = 4096) -> np.ndarray:
    b = banco.astype(np.float32)
    b2 = (b * b).sum(1)
    out = np.empty(len(f), np.float32)
    for i in range(0, len(f), bloque):
        x = f[i:i + bloque]
        d2 = (x * x).sum(1)[:, None] + b2[None] - 2 * x @ b.T
        out[i:i + bloque] = np.sqrt(np.maximum(d2.min(1), 0))
    return out


def mapa_anomalia(rgb_trabajo: np.ndarray, banco: np.ndarray) -> np.ndarray:
    """Mapa de anomalía del tamaño de la imagen de trabajo (suavizado gaussiano σ=4, como el artículo)."""
    f = caracteristicas(rgb_trabajo)
    h, w = f.shape[:2]
    s = distancia_minima(f.reshape(-1, f.shape[2]), banco).reshape(h, w)
    s = cv2.resize(s, (rgb_trabajo.shape[1], rgb_trabajo.shape[0]), interpolation=cv2.INTER_LINEAR)
    return cv2.GaussianBlur(s, (0, 0), 4)
