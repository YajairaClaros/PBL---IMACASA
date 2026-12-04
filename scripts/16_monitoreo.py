"""Monitoreo del modelo a partir de los logs del servicio (MLOps, mínimo implementado).

Lee service/logs/predicciones.jsonl y service/logs/qa_feedback.jsonl y calcula, por turno y vista:
  piezas, tasa de defecto, confianza media, % en zona gris (confianza < 0.6, van a revisión manual),
  anomalía media (vista superior), mm medios de torcido (vista lateral), latencia p95 y
  desacuerdo QA-modelo (sobre las piezas que QA confirmó).

Alarmas (las de la política de reentrenamiento, docs/03 §3):
  - drift: tasa de defecto, confianza media, anomalía media o mm medios fuera de ±3σ de la línea base
    durante 3 turnos seguidos (la línea base son los primeros --base turnos con datos);
  - desacuerdo QA-modelo > 10 % en el turno (con al menos 10 piezas confirmadas);
  - 200 o más piezas confirmadas por QA desde --desde (fecha del último entrenamiento).
Si se dispara alguna, el script termina con código 2: sirve como disparador de reentrenamiento.

Uso:
  python scripts/16_monitoreo.py
  python scripts/16_monitoreo.py --desde 2026-12-03 --base 6 --salida service/logs/monitoreo.json
"""
from __future__ import annotations

import argparse
import json
import statistics as st
import sys
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
LOGS = RAIZ / "service" / "logs"
ZONA_GRIS = 0.6
HORA_LOCAL = timezone(timedelta(hours=-6))  # El Salvador


def leer(ruta: Path) -> list[dict]:
    if not ruta.exists():
        return []
    filas = []
    for linea in ruta.read_text(encoding="utf-8").splitlines():
        try:
            filas.append(json.loads(linea))
        except json.JSONDecodeError:
            continue
    return filas


def turno(ts: str) -> str:
    t = datetime.fromisoformat(ts).astimezone(HORA_LOCAL)
    if 6 <= t.hour < 14:
        return f"{t:%Y-%m-%d} A"
    if 14 <= t.hour < 22:
        return f"{t:%Y-%m-%d} B"
    dia = t if t.hour >= 22 else t - timedelta(days=1)
    return f"{dia:%Y-%m-%d} C"


def p95(xs: list[float]) -> float:
    xs = sorted(xs)
    return xs[min(len(xs) - 1, int(0.95 * len(xs)))] if xs else 0.0


def metricas(preds: list[dict], qa: dict[str, str]) -> dict:
    n = len(preds)
    conf = [p.get("confidence", 0.0) for p in preds]
    m = {
        "piezas": n,
        "tasa_defecto": round(sum(p["verdict"] == "DEFECTO" for p in preds) / n, 3),
        "confianza_media": round(st.mean(conf), 3),
        "zona_gris_pct": round(100 * sum(c < ZONA_GRIS for c in conf) / n, 1),
        "latencia_p95_ms": round(p95([p.get("inference_ms", 0.0) for p in preds]), 1),
        "modelos": sorted({p.get("model_version", p.get("modelo", "?")) for p in preds}),
    }
    anom = [p["anomalia_max"] for p in preds if "anomalia_max" in p]
    if anom:
        m["anomalia_media"] = round(st.mean(anom), 3)
    mm = [p["puntos"]["torcido"]["valor"] for p in preds
          if isinstance(p.get("puntos", {}).get("torcido", {}).get("valor"), (int, float))]
    if mm:
        m["torcido_mm_medio"] = round(st.mean(mm), 3)
    confirmadas = [p for p in preds if p.get("request_id") in qa]
    m["confirmadas_qa"] = len(confirmadas)
    if confirmadas:
        m["desacuerdo_qa_pct"] = round(100 * sum(qa[p["request_id"]] != p["verdict"] for p in confirmadas)
                                       / len(confirmadas), 1)
    return m


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--pred", type=Path, default=LOGS / "predicciones.jsonl")
    ap.add_argument("--qa", type=Path, default=LOGS / "qa_feedback.jsonl")
    ap.add_argument("--desde", default="1970-01-01", help="fecha del último entrenamiento (AAAA-MM-DD)")
    ap.add_argument("--base", type=int, default=6, help="turnos que forman la línea base")
    ap.add_argument("--salida", type=Path, default=LOGS / "monitoreo.json")
    a = ap.parse_args()

    preds, qa_filas = leer(a.pred), leer(a.qa)
    if not preds:
        print(f"Sin predicciones en {a.pred}")
        return 0
    qa = {f["request_id"]: f["qa_verdict"] for f in qa_filas if "request_id" in f}

    grupos: dict[tuple[str, str], list[dict]] = defaultdict(list)
    for p in preds:
        grupos[(p.get("vista", "superior"), turno(p["ts"]))].append(p)

    reporte: dict = {"generado": datetime.now(timezone.utc).isoformat(), "vistas": {}, "alarmas": []}
    for vista in sorted({v for v, _ in grupos}):
        turnos = sorted(t for v, t in grupos if v == vista)
        filas = {t: metricas(grupos[(vista, t)], qa) for t in turnos}
        reporte["vistas"][vista] = filas

        print(f"\nVista {vista}")
        print(f"  {'turno':<14}{'piezas':>7}{'defecto':>9}{'conf':>7}{'gris%':>7}{'desac%':>8}  modelo")
        for t, m in filas.items():
            print(f"  {t:<14}{m['piezas']:>7}{m['tasa_defecto']:>9.2f}{m['confianza_media']:>7.2f}"
                  f"{m['zona_gris_pct']:>7.1f}{m.get('desacuerdo_qa_pct', float('nan')):>8.1f}  {','.join(m['modelos'])}")

        # drift contra la línea base: fuera de ±3σ durante 3 turnos seguidos
        base = turnos[:a.base]
        for clave in ("tasa_defecto", "confianza_media", "anomalia_media", "torcido_mm_medio"):
            vals = [filas[t][clave] for t in base if clave in filas[t]]
            if len(vals) < 3:
                continue
            mu, sd = st.mean(vals), st.pstdev(vals) or 1e-6
            racha = 0
            for t in turnos[a.base:]:
                v = filas[t].get(clave)
                racha = racha + 1 if v is not None and abs(v - mu) > 3 * sd else 0
                if racha == 3:
                    reporte["alarmas"].append(f"drift {vista}: {clave} fuera de ±3σ durante 3 turnos (hasta {t})")
                    break
        for t, m in filas.items():
            if m["confirmadas_qa"] >= 10 and m.get("desacuerdo_qa_pct", 0) > 10:
                reporte["alarmas"].append(f"desacuerdo QA {vista} {t}: {m['desacuerdo_qa_pct']} % (> 10 %)")

    nuevas = sum(1 for f in qa_filas if f.get("ts", "") >= a.desde)
    reporte["confirmadas_desde_ultimo_entrenamiento"] = nuevas
    if nuevas >= 200:
        reporte["alarmas"].append(f"{nuevas} piezas confirmadas por QA desde {a.desde} (>= 200)")

    a.salida.parent.mkdir(parents=True, exist_ok=True)
    a.salida.write_text(json.dumps(reporte, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"\nConfirmadas por QA desde {a.desde}: {nuevas}")
    if reporte["alarmas"]:
        print("REENTRENAR:")
        for x in reporte["alarmas"]:
            print("  -", x)
        return 2
    print("Sin alarmas.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
