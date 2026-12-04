"""Matriz de confusión del tipo de defecto en la vista superior (sustento del modo c).

Dibuja cada defecto sintético (scripts/defectos_sinteticos.py) en los recortes buenos del dashboard,
con 6 posiciones distintas por recorte, y anota qué tipo devuelve el servicio:
  - "(no detectado)" si el veredicto es OK;
  - el tipo correcto si aparece entre las etiquetas de las cajas;
  - si no, la etiqueta más frecuente (confusión).
sup_mesa_04 queda fuera porque trae una cinta métrica (es el caso de falla de la demo).

Los defectos son sintéticos y las reglas del tipo se diseñaron conociendo cómo se ve cada marca:
el resultado es optimista y solo muestra que el mecanismo de clasificación funciona.

Uso:  python scripts/18_evaluar_tipos.py      -> data/superior/confusion_tipos.json
"""
from __future__ import annotations

import json
import sys
from collections import Counter
from pathlib import Path

import numpy as np
from PIL import Image

RAIZ = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ / "service"))
sys.path.insert(0, str(RAIZ / "scripts"))
import defectos_sinteticos as DS  # noqa: E402

import superficie as SF  # noqa: E402

RECORTES = [RAIZ / "service" / "samples" / f"sup_mesa_0{i}.jpg" for i in (1, 2, 3, 5)]
POSICIONES = 6


def main() -> None:
    bases = [np.array(Image.open(p).convert("RGB")) for p in RECORTES]
    tabla: dict[str, dict[str, int]] = {}
    for nombre, dibujar in DS.DEFECTOS.items():
        c: Counter = Counter()
        for b in bases:
            for s in range(POSICIONES):
                r = SF.predecir(Image.fromarray(dibujar(b, np.random.default_rng(s)))).to_api()
                if r["verdict"] == "OK":
                    c["(no detectado)"] += 1
                    continue
                etiquetas = [d["label"] for d in r["detections"]]
                c[nombre if nombre in etiquetas else Counter(etiquetas).most_common(1)[0][0]] += 1
        tabla[nombre] = dict(c)
        casos = len(bases) * POSICIONES
        det = casos - c["(no detectado)"]
        print(f"{nombre:<8} detectados {det:>2}/{casos}  tipo correcto {c[nombre]:>2}/{det}  {dict(c)}")

    det = sum(sum(v for k, v in t.items() if k != "(no detectado)") for t in tabla.values())
    ok = sum(t.get(n, 0) for n, t in tabla.items())
    resumen = {"casos_por_defecto": len(bases) * POSICIONES, "recortes": [p.name for p in RECORTES],
               "detectados": det, "tipo_correcto": ok, "matriz": tabla,
               "nota": "defectos sintéticos; resultado optimista, ilustra el mecanismo"}
    salida = RAIZ / "data" / "superior" / "confusion_tipos.json"
    salida.write_text(json.dumps(resumen, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"Tipo correcto en {ok} de {det} detecciones -> {salida.relative_to(RAIZ)}")


if __name__ == "__main__":
    main()
