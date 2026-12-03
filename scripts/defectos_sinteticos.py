"""Defectos SINTÉTICOS dibujados sobre un recorte real de hoja buena (alto de trabajo: 224 px).

No hay fotos reales de piezas con golpes, poros, etc. Sirven para dos cosas, y así se declaran:
  - comprobar en la validación que el modelo marca algo que nunca vio (scripts/15),
  - los ejemplos sup_*_sintetico.jpg de la demo (scripts/12).
Las coordenadas son relativas al largo (x) y al alto (y) del recorte.
"""
from __future__ import annotations

import cv2
import numpy as np


def _pt(a, fx, fy):
    h, w = a.shape[:2]
    return int(fx * w), int(fy * h)


def poros(a, rng):
    a = a.copy()
    h = a.shape[0]
    for fx in rng.uniform(0.25, 0.85, 4):
        cv2.circle(a, _pt(a, fx, rng.uniform(0.4, 0.6)), max(3, h // 45), (10, 10, 12), -1)
    return a


def golpes(a, rng):
    a = a.copy()
    h = a.shape[0]
    c = _pt(a, rng.uniform(0.3, 0.7), 0.5)
    ej = (max(6, h // 14), max(5, h // 18))
    cv2.ellipse(a, c, ej, 30, 180, 360, (10, 10, 10), -1)     # lado en sombra
    cv2.ellipse(a, c, ej, 30, 0, 180, (250, 250, 250), -1)    # lado iluminado
    return a


def huellas(a, rng):
    a = a.copy()
    h, w = a.shape[:2]
    x, y = _pt(a, rng.uniform(0.3, 0.7), 0.4)
    L = int(0.07 * w)
    cv2.line(a, (x, y), (x + L, y + h // 6), (30, 30, 30), max(4, h // 40))
    return a


def quemada(a, rng):
    h, w = a.shape[:2]
    capa = np.zeros((h, w), np.float32)
    cv2.ellipse(capa, _pt(a, rng.uniform(0.3, 0.7), 0.5), (int(0.07 * w), int(0.18 * h)), 0, 0, 360, 1.0, -1)
    capa = cv2.GaussianBlur(capa, (0, 0), h / 18)[..., None]
    tinte = np.array([150, 95, 60], np.float32)               # tono café/azulado de sobrecalentamiento
    return np.clip(a * (1 - 0.6 * capa) + tinte * 0.6 * capa, 0, 255).astype(np.uint8)


def pulido(a, rng):
    h, w = a.shape[:2]
    x0 = int(rng.uniform(0.3, 0.55) * w)
    zona = np.zeros((h, w), np.float32)
    zona[int(0.25 * h):int(0.75 * h), x0:x0 + int(0.25 * w)] = 1
    ruido = rng.normal(0, 1, (h, w)).astype(np.float32)
    rayas = cv2.GaussianBlur(ruido, (0, 0), sigmaX=0.8, sigmaY=4) * 420 + cv2.GaussianBlur(ruido, (0, 0), 1.0) * 160
    return np.clip(a + (rayas * zona)[..., None], 0, 255).astype(np.uint8)


DEFECTOS = {"poros": poros, "golpes": golpes, "huellas": huellas, "quemada": quemada, "pulido": pulido}
