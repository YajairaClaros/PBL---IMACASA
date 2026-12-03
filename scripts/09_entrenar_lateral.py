"""Valida el modelo de vista lateral: medición en mm contra el límite del CP1 (sin entrenamiento).

El CP1 (§3.1 y §4) plantea el torcido como MEDICIÓN: separar la luz bajo la hoja, pasar píxeles a
milímetros y comparar contra 1.0 mm. No hay nada que ajustar, así que se valida en todas las fotos
etiquetadas y se reporta por machete (tanda de 10 fotos).

Uso:
  python scripts/09_entrenar_lateral.py
Lee data/lateral/recortes + data/lateral/etiquetas.csv y escribe:
  service/models/lateral_v2.json   escala, límites y resultado de la validación
  data/lateral/metricas.json       acierto, matriz, por tanda y sensibilidad a la escala
  data/lateral/rasgos.csv          medidas por foto (px y mm)
  data/lateral/errores.jpg         fotos mal clasificadas, dibujadas (si hay)
"""
from __future__ import annotations

import csv
import json
import sys
from datetime import date
from pathlib import Path

import cv2
import numpy as np

RAIZ = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ / "service"))
import lateral as LT

D = RAIZ / "data" / "lateral"
SALIDA = RAIZ / "service" / "models" / "lateral_v2.json"


def grupo(nombre: str) -> str:
    """Tandas de 10 fotos por machete; 499-501 son una tanda corta inicial."""
    n = int(nombre[3:8])
    return "t0499" if n < 502 else f"t{502 + (n - 502) // 10 * 10:04d}"


def main() -> None:
    cfg = LT.Config(meta={"version": "lateral-mm-v2"})
    etiquetas = {r["archivo"]: r["etiqueta"] for r in csv.DictReader((D / "etiquetas.csv").open(encoding="utf-8"))}
    filas, res = [], {}
    for f, lab in sorted(etiquetas.items()):
        r = LT.predecir(LT.leer(D / "recortes" / f), cfg, ya_recortada=True)
        res[f] = r
        filas.append({"archivo": f, "etiqueta": lab, "grupo": grupo(f), "valida": r.veredicto != "NO_MEDIBLE",
                      **dict(zip(LT.NOMBRES_RASGOS, np.round(r.medicion.rasgos, 3))),
                      "sube_mm": round(r.sube_mm, 3), "ondulado_mm": round(r.ondulado_mm, 3)})
    with (D / "rasgos.csv").open("w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=list(filas[0]))
        w.writeheader()
        w.writerows(filas)

    usar = [r for r in filas if r["etiqueta"] != "dudoso" and r["valida"]]
    y = np.array([r["etiqueta"] == "doblado" for r in usar])
    sube = np.array([r["sube_mm"] for r in usar])
    G = np.array([r["grupo"] for r in usar])
    pred = sube > cfg.limite_torcido_mm
    tp, fn = int((pred & y).sum()), int((~pred & y).sum())
    fp, tn = int((pred & ~y).sum()), int((~pred & ~y).sum())

    # sensibilidad: ¿qué pasa si la escala estimada está mal por ±10-20 %?
    sens = {f"{f:+.0%}": round(float(((sube * (1 + f) > cfg.limite_torcido_mm) == y).mean()), 3)
            for f in (-0.2, -0.1, 0.1, 0.2)}
    ond = {lab: round(float(np.median([r["ondulado_mm"] for r in usar if r["etiqueta"] == lab])), 2)
           for lab in ("recto", "doblado")}
    metricas = {
        "fecha": date.today().isoformat(),
        "metodo": f"levantamiento ({cfg.rasgo}) x {cfg.mm_por_px:.3f} mm/px > {cfg.limite_torcido_mm} mm; sin entrenamiento",
        "fotos": len(y), "dobladas": int(y.sum()), "rectas": int((~y).sum()), "tandas": len(set(G)),
        "accuracy": round(float((pred == y).mean()), 3),
        "recall_doblado": round(tp / max(1, tp + fn), 3),
        "precision_doblado": round(tp / max(1, tp + fp), 3),
        "matriz": {"doblado_ok": tp, "doblado_como_recto": fn, "recto_como_doblado": fp, "recto_ok": tn},
        "rango_mm": {"recto_max": round(float(sube[~y].max()), 2), "doblado_min": round(float(sube[y].min()), 2)},
        "por_tanda": {g: {"etiqueta": "doblado" if y[G == g][0] else "recto", "fotos": int((G == g).sum()),
                          "aciertos": int((pred[G == g] == y[G == g]).sum())} for g in dict.fromkeys(G)},
        "accuracy_si_la_escala_cambia": sens,
        "ondulado_mediana_mm": ond,
        "ondulado_nota": "el ruido del trazo en hojas rectas supera el límite de 0.5 mm: no medible con esta captura",
        "excluidas_dudoso": sum(r["etiqueta"] == "dudoso" for r in filas),
        "no_medibles": sum(not r["valida"] for r in filas),
        "advertencia": "la escala es estimada y el rasgo se eligió mirando estas mismas fotos; falta validar "
                       "con piezas medidas con galga (CP1 §4: 30 piezas, estudio R&R)",
    }
    (D / "metricas.json").write_text(json.dumps(metricas, indent=2, ensure_ascii=False), encoding="utf-8")
    cfg.meta.update({"validado": metricas["fecha"], "fotos": metricas["fotos"], "tandas": metricas["tandas"],
                     "accuracy": metricas["accuracy"], "rango_mm": metricas["rango_mm"],
                     "escala": "estimada: hoja visible ~1140 px = 22 in (559 mm)"})
    cfg.guardar(SALIDA)

    errs = [r["archivo"] for r, p_, t in zip(usar, pred, y) if p_ != t]
    if errs:
        tiras = [LT.dibujar(res[f])[:240] for f in errs]
        h = min(t.shape[0] for t in tiras)
        cv2.imencode(".jpg", np.vstack([t[:h] for t in tiras]))[1].tofile(str(D / "errores.jpg"))

    print(f"Torcido > {cfg.limite_torcido_mm} mm: accuracy {metricas['accuracy']:.3f}  matriz {metricas['matriz']}")
    print(f"  rectas hasta {metricas['rango_mm']['recto_max']} mm, dobladas desde {metricas['rango_mm']['doblado_min']} mm")
    print(f"  si la escala cambia: {sens}")
    print(f"  ondulado (mediana): {ond}  -> no medible con esta captura")
    for g, v in metricas["por_tanda"].items():
        print(f"  {g} {v['etiqueta']:8s} {v['aciertos']}/{v['fotos']}")
    print(f"Guardado {SALIDA.relative_to(RAIZ)}")


if __name__ == "__main__":
    main()
