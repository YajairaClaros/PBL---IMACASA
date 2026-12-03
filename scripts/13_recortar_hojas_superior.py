"""Recorta cada hoja de las fotos de proceso (vista superior) al formato que usa el dashboard.

El dashboard y el modelo de vista superior trabajan con recortes de "solo el machete": la hoja en
horizontal, espiga a la izquierda y punta a la derecha, con un borde mínimo de mesa. Las fotos de
proceso tienen gente, papeles y otras hojas, así que cada hoja útil se marcó a mano como un
cuadrilátero en data/superior/cuadros.csv (coordenadas sobre la foto reducida a 1224 px de ancho):

  espiga_a -> punta_a   un borde de la hoja
  punta_b  -> espiga_b  el borde opuesto

Se endereza con una transformación de perspectiva, que además corrige la inclinación de la foto.

Uso:
  python scripts/13_recortar_hojas_superior.py "<ENDEREZADO/Proceso>" data/superior/recortes
"""
from __future__ import annotations

import csv
import sys
from pathlib import Path

import cv2
import numpy as np

RAIZ = Path(__file__).resolve().parents[1]
CUADROS = RAIZ / "data" / "superior" / "cuadros.csv"
ANCHO_REF = 1224  # ancho de la foto sobre la que se marcaron los cuadros


def recortar(img: np.ndarray, q: np.ndarray) -> np.ndarray:
    """q: 4 puntos (espiga_a, punta_a, punta_b, espiga_b) en px de la foto original."""
    largo = (np.linalg.norm(q[1] - q[0]) + np.linalg.norm(q[2] - q[3])) / 2
    alto = (np.linalg.norm(q[3] - q[0]) + np.linalg.norm(q[2] - q[1])) / 2
    L, H = round(largo), round(alto)
    destino = np.float32([[0, 0], [L, 0], [L, H], [0, H]])
    M = cv2.getPerspectiveTransform(q.astype(np.float32), destino)
    return cv2.warpPerspective(img, M, (L, H), flags=cv2.INTER_AREA)


def main() -> None:
    src, out = Path(sys.argv[1]), Path(sys.argv[2])
    out.mkdir(parents=True, exist_ok=True)
    filas = list(csv.DictReader(CUADROS.open(encoding="utf-8")))
    hechos = []
    for f in filas:
        img = cv2.imdecode(np.fromfile(src / f["foto"], np.uint8), cv2.IMREAD_COLOR)
        k = img.shape[1] / ANCHO_REF
        q = np.array([[float(f[f"{p}_x"]), float(f[f"{p}_y"])]
                      for p in ("espiga_a", "punta_a", "punta_b", "espiga_b")]) * k
        rec = recortar(img, q)
        nombre = f"{Path(f['foto']).stem}_h{f['hoja']}.jpg"
        cv2.imencode(".jpg", rec, [cv2.IMWRITE_JPEG_QUALITY, 92])[1].tofile(str(out / nombre))
        hechos.append(rec)
        print(nombre, rec.shape[1], "x", rec.shape[0])
    # hoja de contacto para revisar
    W = 1600
    filas_img = [cv2.resize(r, (W, max(1, int(r.shape[0] * W / r.shape[1])))) for r in hechos]
    sep = np.full((8, W, 3), 255, np.uint8)
    hoja = np.vstack([x for r in filas_img for x in (r, sep)])
    cv2.imencode(".jpg", hoja, [cv2.IMWRITE_JPEG_QUALITY, 85])[1].tofile(str(out / "hoja_contacto.jpg"))
    print(f"{len(hechos)} recortes en {out}")


if __name__ == "__main__":
    main()
