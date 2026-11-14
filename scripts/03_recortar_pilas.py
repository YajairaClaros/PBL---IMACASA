"""Recorta las pilas de machetes de las fotos de la estación de enderezado.

Cajas en píxeles de la foto original (4896x3672). Amplias a propósito: la cámara
se movió entre tandas y las pilas cambian de lugar unos ~250 px.

Uso:
    python scripts/03_recortar_pilas.py --src data/raw/visita_2026-11 --out data/recortes
"""
import argparse
import csv
import os
from pathlib import Path

import cv2
import numpy as np

CAJAS = {
    "prensa": (1300, 1150, 2000, 1650),
    "centro": (2350, 1250, 2900, 1700),
    "derecha": (3250, 1100, 4050, 1800),
}
EXTS = {".jpg", ".jpeg", ".png"}


def nitidez(img):
    gris = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    return float(cv2.Laplacian(gris, cv2.CV_64F).var())


def huella(img, lado=16):
    gris = cv2.cvtColor(cv2.resize(img, (lado, lado), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY)
    return (gris > gris.mean()).flatten()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", default="data/raw")
    ap.add_argument("--out", default="data/recortes")
    ap.add_argument("--umbral-nitidez", type=float, default=60.0)
    ap.add_argument("--umbral-duplicado", type=int, default=12, help="bits distintos máx. para considerar duplicado")
    args = ap.parse_args()

    src, out = Path(args.src), Path(args.out)
    rutas = sorted(Path(d) / f for d, _, fs in os.walk(src, followlinks=True)
                   for f in fs if Path(f).suffix.lower() in EXTS)
    if not rutas:
        raise SystemExit(f"No hay imágenes en {src}")

    filas, vistos = [], {k: [] for k in CAJAS}
    for ruta in rutas:
        img = cv2.imread(str(ruta))
        if img is None:
            continue
        for nombre, (x1, y1, x2, y2) in CAJAS.items():
            rec = img[y1:y2, x1:x2]
            destino = out / nombre / f"{ruta.stem}_{nombre}.jpg"
            destino.parent.mkdir(parents=True, exist_ok=True)
            cv2.imwrite(str(destino), rec, [cv2.IMWRITE_JPEG_QUALITY, 95])

            h = huella(rec)
            dup_de = next((n for n, hv in vistos[nombre] if int(np.sum(h != hv)) <= args.umbral_duplicado), "")
            if not dup_de:
                vistos[nombre].append((destino.name, h))
            n = nitidez(rec)
            filas.append({
                "recorte": f"{nombre}/{destino.name}",
                "foto": ruta.name,
                "pila": nombre,
                "nitidez": round(n, 1),
                "borrosa": int(n < args.umbral_nitidez),
                "duplicado_de": dup_de,
                "usar": int(n >= args.umbral_nitidez and not dup_de),
            })

    with (out / "recortes.csv").open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(filas[0]))
        w.writeheader()
        w.writerows(filas)

    total = len(filas)
    utiles = sum(r["usar"] for r in filas)
    print(f"{total} recortes en {out} | borrosos: {sum(r['borrosa'] for r in filas)} | "
          f"duplicados: {sum(1 for r in filas if r['duplicado_de'])} | útiles: {utiles}")


if __name__ == "__main__":
    main()
