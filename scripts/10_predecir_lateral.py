"""Corre el modelo de vista lateral sobre fotos completas (sin recortar).

Uso:
  python scripts/10_predecir_lateral.py <foto.jpg | carpeta> [--salida outputs/lateral]
Por cada foto imprime RECTO / DOBLADO con cuánto se levanta la hoja en mm, guarda la franja dibujada
(rojo = tramo donde la hoja se separa del riel, celeste = riel) y un predicciones.csv.
"""
from __future__ import annotations

import argparse
import csv
import sys
import time
from pathlib import Path

import cv2

RAIZ = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ / "service"))
import lateral as LT

EXT = {".jpg", ".jpeg", ".png"}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("entrada", type=Path)
    ap.add_argument("--salida", type=Path, default=RAIZ / "outputs" / "lateral")
    ap.add_argument("--modelo", type=Path, default=RAIZ / "service" / "models" / "lateral_v2.json")
    a = ap.parse_args()

    cfg = LT.Config.cargar(a.modelo)
    fotos = [a.entrada] if a.entrada.is_file() else sorted(p for p in a.entrada.iterdir() if p.suffix.lower() in EXT)
    a.salida.mkdir(parents=True, exist_ok=True)
    filas = []
    for p in fotos:
        t = time.perf_counter()
        res = LT.predecir(LT.leer(p), cfg)
        ms = (time.perf_counter() - t) * 1000
        cv2.imencode(".jpg", LT.dibujar(res))[1].tofile(str(a.salida / f"{p.stem}_lateral.jpg"))
        d = res.to_dict()
        filas.append({"archivo": p.name, "veredicto": d["verdict"], "sube_mm": d["sube_mm"],
                      "ondulado_mm": d["ondulado_mm"], "ms": round(ms)})
        print(f"{p.name}: {d['verdict']:10s} se levanta {d['sube_mm']:.2f} mm (límite {cfg.limite_torcido_mm} mm)  {ms:.0f} ms")
    with (a.salida / "predicciones.csv").open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(filas[0]))
        w.writeheader()
        w.writerows(filas)
    n_d = sum(f["veredicto"] == "DOBLADO" for f in filas)
    print(f"\n{len(filas)} fotos: {n_d} DOBLADO, {len(filas) - n_d} RECTO/NO_MEDIBLE. Resultados en {a.salida}")


if __name__ == "__main__":
    main()
