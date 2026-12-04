"""Compuerta champion/challenger del modelo lateral, con promoción y rollback (MLOps, mínimo implementado).

El modelo lateral es una regla: levantamiento (px) × mm_por_px > límite (mm). "Reentrenar" es
recalibrar esos dos valores (p. ej. con bloques patrón). Antes de que una calibración nueva
(challenger) reemplace a la de producción (champion), se evalúan las dos sobre el MISMO conjunto
de prueba fijo: data/lateral/rasgos.csv (86 fotos válidas, 43 rectas y 43 torcidas, 10 machetes).

Regla de aceptación (docs/03 §3):
  - recall de torcidas del challenger >= el del champion (no deja pasar más piezas torcidas), y
  - precisión del challenger >= la del champion - 0.02 (no baja más de 2 puntos).

Uso:
  python scripts/17_compuerta_lateral.py --challenger nuevo.json             # solo evalúa
  python scripts/17_compuerta_lateral.py --challenger nuevo.json --promover  # evalúa y, si pasa, promueve
  python scripts/17_compuerta_lateral.py --rollback                          # vuelve a la versión anterior
  python scripts/17_compuerta_lateral.py --minimos                           # CI: el champion cumple mínimos

Al promover, la versión anterior se guarda en service/models/historial/ y queda registrada en
service/models/historial/compuertas.jsonl (quién reemplazó a quién, con qué métricas).
"""
from __future__ import annotations

import argparse
import csv
import json
import shutil
import sys
from datetime import datetime, timezone
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
PRUEBA = RAIZ / "data" / "lateral" / "rasgos.csv"
CHAMPION = RAIZ / "service" / "models" / "lateral_v2.json"
HISTORIAL = RAIZ / "service" / "models" / "historial"
MINIMOS = {"accuracy": 0.95, "recall_torcido": 0.95}


def conjunto_fijo() -> list[tuple[float, bool]]:
    with PRUEBA.open(encoding="utf-8") as f:
        return [(float(r["sube_p95"]), r["etiqueta"] == "doblado")
                for r in csv.DictReader(f) if r["valida"] == "True" and r["etiqueta"] != "dudoso"]


def evaluar(cfg: dict, datos: list[tuple[float, bool]]) -> dict:
    tp = fp = fn = tn = 0
    for px, torcido in datos:
        pred = px * cfg["mm_por_px"] > cfg["limite_torcido_mm"]
        tp += pred and torcido
        fp += pred and not torcido
        fn += (not pred) and torcido
        tn += (not pred) and not torcido
    n = tp + fp + fn + tn
    return {"n": n, "accuracy": round((tp + tn) / n, 4),
            "recall_torcido": round(tp / max(1, tp + fn), 4),
            "precision_torcido": round(tp / max(1, tp + fp), 4),
            "matriz": {"tp": tp, "fp": fp, "fn": fn, "tn": tn}}


def version(cfg: dict) -> str:
    return cfg.get("meta", {}).get("version", "sin-version")


def registrar(evento: dict) -> None:
    HISTORIAL.mkdir(parents=True, exist_ok=True)
    with (HISTORIAL / "compuertas.jsonl").open("a", encoding="utf-8") as f:
        f.write(json.dumps({"ts": datetime.now(timezone.utc).isoformat(), **evento}, ensure_ascii=False) + "\n")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--challenger", type=Path)
    ap.add_argument("--promover", action="store_true")
    ap.add_argument("--rollback", action="store_true")
    ap.add_argument("--minimos", action="store_true")
    a = ap.parse_args()
    datos = conjunto_fijo()
    champ = json.loads(CHAMPION.read_text(encoding="utf-8"))
    m_ch = evaluar(champ, datos)

    if a.rollback:
        previos = sorted(HISTORIAL.glob("lateral_*.json"))
        if not previos:
            print("No hay versiones anteriores en el historial.")
            return 1
        shutil.copy(previos[-1], CHAMPION)
        registrar({"accion": "rollback", "restaurado": previos[-1].name, "reemplazado": version(champ)})
        print(f"Rollback: restaurado {previos[-1].name}")
        return 0

    print(f"Conjunto fijo: {len(datos)} fotos de {PRUEBA.relative_to(RAIZ)}")
    print(f"Champion  {version(champ):<22} acc {m_ch['accuracy']:.3f}  recall {m_ch['recall_torcido']:.3f}"
          f"  precisión {m_ch['precision_torcido']:.3f}")

    if a.minimos:
        ok = all(m_ch[k] >= v for k, v in MINIMOS.items())
        print("Mínimos", "OK" if ok else "NO CUMPLE", MINIMOS)
        return 0 if ok else 1

    if not a.challenger:
        ap.error("falta --challenger (o use --rollback / --minimos)")
    chal = json.loads(a.challenger.read_text(encoding="utf-8"))
    m_new = evaluar(chal, datos)
    print(f"Challenger {version(chal):<21} acc {m_new['accuracy']:.3f}  recall {m_new['recall_torcido']:.3f}"
          f"  precisión {m_new['precision_torcido']:.3f}")

    pasa = (m_new["recall_torcido"] >= m_ch["recall_torcido"]
            and m_new["precision_torcido"] >= m_ch["precision_torcido"] - 0.02)
    print("Decisión:", "ACEPTADO" if pasa else "RECHAZADO (se queda el champion)")
    evento = {"accion": "evaluacion", "champion": version(champ), "challenger": version(chal),
              "metricas_champion": m_ch, "metricas_challenger": m_new, "aceptado": pasa}

    if pasa and a.promover:
        HISTORIAL.mkdir(parents=True, exist_ok=True)
        respaldo = HISTORIAL / f"lateral_{datetime.now():%Y%m%d-%H%M%S}_{version(champ)}.json"
        shutil.copy(CHAMPION, respaldo)
        shutil.copy(a.challenger, CHAMPION)
        evento["accion"] = "promocion"
        evento["respaldo"] = respaldo.name
        print(f"Promovido. La versión anterior quedó en {respaldo.relative_to(RAIZ)} (rollback: --rollback)")
    registrar(evento)
    return 0 if pasa else 2


if __name__ == "__main__":
    sys.exit(main())
