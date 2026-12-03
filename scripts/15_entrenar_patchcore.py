"""Entrena y valida el modelo de vista superior (PatchCore) con recortes de hojas buenas.

1. Validación dejando fuera UNA FOTO a la vez (varias hojas de la misma foto nunca quedan
   repartidas entre banco y prueba, como pide el CP1 §4):
     - hojas buenas: puntaje máximo de anomalía -> fija el umbral (máximo de las buenas + 3 %);
     - defectos sintéticos inyectados en la hoja que quedó fuera: ¿se marcan? ¿con qué tipo?
2. Banco final con todas las hojas buenas (más su versión espejada) -> service/models/.

Uso:
  python scripts/15_entrenar_patchcore.py data/superior/recortes
Escribe service/models/patchcore_banco.npy y service/models/superficie_v2.json.
"""
from __future__ import annotations

import json
import sys
from collections import defaultdict
from datetime import date
from pathlib import Path

import numpy as np
from PIL import Image

RAIZ = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ / "service"))
sys.path.insert(0, str(RAIZ / "scripts"))
import defectos_sinteticos as DS
import patchcore as PC
import superficie as SF

N_MUESTRA, N_BANCO = 30000, 2500


def foto(p: Path) -> str:
    return p.stem.split("_h")[0]


def armar_banco(feats: list[np.ndarray], semilla: int = 0) -> np.ndarray:
    f = np.concatenate(feats)
    f = f[np.random.default_rng(semilla).choice(len(f), min(len(f), N_MUESTRA), replace=False)]
    return PC.coreset(f, N_BANCO, semilla)


def main() -> None:
    carpeta = Path(sys.argv[1])
    recortes = sorted(carpeta.glob("DSC*.jpg"))
    trabajo = {p: PC.a_trabajo(np.array(Image.open(p).convert("RGB"))) for p in recortes}
    feats = {p: [PC.caracteristicas(a).reshape(-1, 384), PC.caracteristicas(a[::-1].copy()).reshape(-1, 384)]
             for p, a in trabajo.items()}
    fotos = sorted({foto(p) for p in recortes})
    print(f"{len(recortes)} hojas buenas de {len(fotos)} fotos")

    # --- 1a. hojas buenas fuera del banco
    normales, veredictos, bancos = {}, {}, {}
    for f in fotos:
        bancos[f] = armar_banco([x for p in recortes if foto(p) != f for x in feats[p]])
        SF._banco = bancos[f]
        for p in recortes:
            if foto(p) == f:
                r = SF.predecir(Image.fromarray(trabajo[p]))
                normales[p.name] = r.anomalia_max
                print(f"  {p.name}: anomalía máx {normales[p.name]:.2f}")
    umbral = round(max(normales.values()) * 1.03, 2)
    SF.U["anomalia"] = umbral
    print(f"umbral = máximo de las buenas x 1.03 = {umbral}")
    for f in fotos:  # veredicto completo (anomalía + color) de cada hoja buena, ya con el umbral
        SF._banco = bancos[f]
        for p in recortes:
            if foto(p) == f:
                veredictos[p.name] = SF.predecir(Image.fromarray(trabajo[p])).verdict

    # --- 1b. defectos sintéticos en la hoja que quedó fuera
    rng = np.random.default_rng(7)
    sint = defaultdict(lambda: {"casos": 0, "detectado": 0, "tipo_correcto": 0})
    for p in recortes:
        SF._banco = bancos[foto(p)]
        for nombre, fn in DS.DEFECTOS.items():
            r = SF.predecir(Image.fromarray(fn(trabajo[p], rng)))
            s = sint[nombre]
            s["casos"] += 1
            s["detectado"] += r.verdict == "DEFECTO"
            s["tipo_correcto"] += r.puntos[nombre]["estado"] == "defecto"
    for nombre, s in sint.items():
        print(f"  sintético {nombre:8s}: detectado {s['detectado']}/{s['casos']}, tipo correcto {s['tipo_correcto']}/{s['casos']}")
    buenas_ok = sum(v == "OK" for v in veredictos.values())
    print(f"  hojas buenas con veredicto OK: {buenas_ok}/{len(veredictos)}")

    # --- 2. banco final
    banco = armar_banco([x for p in recortes for x in feats[p]])
    np.save(SF.BANCO, banco.astype(np.float16))
    salida = {
        "version": SF.VERSION, "entrenado": date.today().isoformat(),
        "metodo": "PatchCore (ResNet-18 ImageNet, layer2+layer3, coreset greedy) sobre recortes de hojas buenas",
        "hojas_buenas": len(recortes), "fotos": len(fotos), "banco_parches": len(banco),
        "umbrales": {"anomalia": umbral},
        "validacion": {
            "esquema": "dejando fuera una foto a la vez",
            "buenas_ok": f"{buenas_ok}/{len(normales)}",
            "anomalia_max_buenas": {k: round(v, 3) for k, v in normales.items()},
            "sinteticos": dict(sint),
            "nota": "los defectos son sintéticos: no hay fotos reales de piezas con defecto de superficie",
        },
    }
    SF.MODELO.write_text(json.dumps(salida, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"Guardado {SF.BANCO.name} ({SF.BANCO.stat().st_size / 1e6:.1f} MB) y {SF.MODELO.name}")


if __name__ == "__main__":
    main()
