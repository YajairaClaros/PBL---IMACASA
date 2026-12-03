"""Recorta de cada foto lateral solo la franja entre la hoja y la mesa (modelo de vista lateral).

Idea del modelo: si la hoja está recta, apoya sobre la mesa y casi no se ve sombra entre ambas;
si está doblada, se levanta y aparece una franja oscura. Para que el modelo mire solo eso, se
descartan la pila de machetes del fondo, el operador y la estructura de abajo.

Cómo se ubica la franja en cada foto (la cámara se movió un poco entre fotos):
  - se busca el borde horizontal más fuerte "claro arriba → oscuro abajo" entre el 55 % y el 75 %
    de la altura: es el borde inferior de la hoja contra el riel de la mesa (ancla);
  - se recorta desde ANCLA - ARRIBA hasta ANCLA + ABAJO (fracciones de la altura), todo el ancho.

Uso:
  python scripts/07_recortar_franja_mesa.py "<carpeta ENDEREZADO/Entrenamiendo>" data/lateral/recortes
Genera los recortes, recortes.csv (ancla y caja por foto) y hoja_contacto.jpg para revisarlos.
"""
from __future__ import annotations

import argparse
import csv
from pathlib import Path

import cv2
import numpy as np

ARRIBA = 0.065   # fracción de la altura por encima del ancla
ABAJO = 0.065    # fracción de la altura por debajo del ancla
BUSCAR = (0.55, 0.75)
EXT = {".jpg", ".jpeg", ".png"}


def leer(path: Path) -> np.ndarray:
    # cv2.imread no abre rutas con tildes en Windows
    return cv2.imdecode(np.fromfile(str(path), dtype=np.uint8), cv2.IMREAD_COLOR)


def encontrar_ancla(img: np.ndarray) -> tuple[float, float]:
    """Devuelve (y del ancla como fracción de la altura, fuerza del borde)."""
    h, w = img.shape[:2]
    escala = 1224 / w
    g = cv2.cvtColor(cv2.resize(img, (1224, round(h * escala))), cv2.COLOR_BGR2GRAY).astype(np.float32)
    g = cv2.GaussianBlur(g, (5, 5), 0)
    sy = cv2.Sobel(g, cv2.CV_32F, 0, 1, ksize=3)
    perfil = np.median(sy[:, 60:-60], axis=1)  # negativo = claro arriba, oscuro abajo
    H = g.shape[0]
    lo, hi = int(BUSCAR[0] * H), int(BUSCAR[1] * H)
    y = lo + int(np.argmin(perfil[lo:hi]))
    return y / H, float(-perfil[y])


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("src", type=Path)
    ap.add_argument("out", type=Path)
    ap.add_argument("--ancho", type=int, default=2448, help="ancho de salida en px (0 = original)")
    a = ap.parse_args()

    fotos = sorted(p for p in a.src.iterdir() if p.suffix.lower() in EXT)
    a.out.mkdir(parents=True, exist_ok=True)
    filas, recortes = [], []
    for p in fotos:
        img = leer(p)
        h, w = img.shape[:2]
        ancla, fuerza = encontrar_ancla(img)
        y0 = max(0, round((ancla - ARRIBA) * h))
        y1 = min(h, round((ancla + ABAJO) * h))
        rec = img[y0:y1]
        if a.ancho and rec.shape[1] > a.ancho:
            rec = cv2.resize(rec, (a.ancho, round(rec.shape[0] * a.ancho / rec.shape[1])), interpolation=cv2.INTER_AREA)
        destino = a.out / (p.stem + ".jpg")
        cv2.imencode(".jpg", rec, [cv2.IMWRITE_JPEG_QUALITY, 92])[1].tofile(str(destino))
        filas.append({"archivo": p.name, "ancla_y": round(ancla, 4), "fuerza_borde": round(fuerza, 1),
                      "y0": y0, "y1": y1, "ancho": w, "alto": h})
        recortes.append(rec)
        print(f"{p.name}: ancla {ancla:.3f}  fuerza {fuerza:.0f}")

    with (a.out / "recortes.csv").open("w", newline="", encoding="utf-8") as f:
        wr = csv.DictWriter(f, fieldnames=list(filas[0]))
        wr.writeheader()
        wr.writerows(filas)

    # hoja de contacto: 3 columnas, nombre encima de cada recorte
    tw = 800
    th = [cv2.resize(r, (tw, round(r.shape[0] * tw / r.shape[1]))) for r in recortes]
    for t, fila in zip(th, filas):
        cv2.putText(t, fila["archivo"][3:8], (6, 22), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 255, 255), 2)
    alto = max(t.shape[0] for t in th)
    th = [cv2.copyMakeBorder(t, 0, alto - t.shape[0] + 4, 0, 4, cv2.BORDER_CONSTANT) for t in th]
    cols = 3
    while len(th) % cols:
        th.append(np.zeros_like(th[0]))
    hoja = np.vstack([np.hstack(th[i:i + cols]) for i in range(0, len(th), cols)])
    cv2.imencode(".jpg", hoja, [cv2.IMWRITE_JPEG_QUALITY, 80])[1].tofile(str(a.out / "hoja_contacto.jpg"))

    anclas = np.array([f["ancla_y"] for f in filas])
    print(f"\n{len(filas)} recortes en {a.out}. Ancla: media {anclas.mean():.3f}, min {anclas.min():.3f}, max {anclas.max():.3f}")


if __name__ == "__main__":
    main()
