"""Genera los ejemplos de la vista superior en service/samples/.

  sup_mesa_0N.jpg               recortes reales que usa el dashboard (solo el machete)
  sup_<defecto>_sintetico.jpg   un defecto SINTÉTICO dibujado sobre sup_mesa_03 (hoja buena)

No hay fotos reales de piezas con golpes, poros, etc.; los sintéticos llevan "sintetico" en el
nombre y así se declaran en el README.

Uso:  python scripts/12_generar_samples_superficie.py "<carpeta con mesa_01..05>"
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
from PIL import Image

RAIZ = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ / "scripts"))
import defectos_sinteticos as DS

SAMPLES = RAIZ / "service" / "samples"


def main() -> None:
    src = Path(sys.argv[1])
    for i, p in enumerate(sorted(q for q in src.iterdir() if q.stem.startswith("mesa_")), 1):
        Image.open(p).convert("RGB").save(SAMPLES / f"sup_mesa_{i:02d}.jpg", quality=90)
    base = np.array(Image.open(SAMPLES / "sup_mesa_03.jpg"))
    # posición del defecto: un caso que el modelo marca (la tasa real está en superficie_v2.json y docs/04)
    semilla = {"huellas": 3}
    for nombre, fn in DS.DEFECTOS.items():
        Image.fromarray(fn(base, np.random.default_rng(semilla.get(nombre, 1)))).save(SAMPLES / f"sup_{nombre}_sintetico.jpg", quality=92)
        print("listo", nombre)


if __name__ == "__main__":
    main()
