"""Servicio de inferencia PC08 Enderezado (Grupo Maíz).

GET  /health          sin auth   -> {"status": "ok"}
GET  /info            con auth   -> equipo, estación, versión, modo, modelos, timestamp
POST /predict         con auth   -> veredicto JSON (contrato del curso)
        ?vista=superior (por defecto)  recorte de solo la hoja: defectos de superficie (modo c, PatchCore)
        ?vista=lateral                 foto a ras de la mesa: torcido en mm          (modo b)
        ?vista=rectitud                modelo anterior: flecha del lomo              (modo b)
        ?annotated=true                agrega la imagen dibujada en base64
POST /predict/image   con auth   -> JPEG con el resultado dibujado (misma `vista`)
POST /feedback        con auth   -> QA confirma o corrige un veredicto (humano en el bucle)
GET  /samples[/name]  con auth   -> imágenes de ejemplo del repo (para la interfaz)
GET  /                con auth   -> dashboard React (el navegador pide usuario y contraseña del .env)
GET  /assets/...      con auth   -> archivos del dashboard
GET  /simple          con auth   -> interfaz mínima de inspección

/docs, /redoc y /openapi.json siguen apagados.
"""
from __future__ import annotations

import base64
import io
import json
import os
import secrets
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal

import cv2
import numpy as np
from fastapi import Depends, FastAPI, File, HTTPException, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response
from fastapi.security import HTTPBasic, HTTPBasicCredentials
from PIL import Image, UnidentifiedImageError
from pydantic import BaseModel

import lateral as LT
import patchcore as PC
import straightness as S
import superficie as SF

BASE = Path(__file__).resolve().parent
EQUIPO = os.getenv("EQUIPO", "Grupo Maíz")
ESTACION = os.getenv("ESTACION", "PC08 Enderezado")
VERSION = os.getenv("VERSION", "0.3.0")
MODELO = os.getenv("MODELO", "rectitud-u2net-v0.1")
DATOS = os.getenv("DATOS", "superior-9hojas-recortadas-2026-12-03+lateral-136img-2026-12-03")
UMBRAL_PCT = float(os.getenv("UMBRAL_PCT", "1.0"))
API_USER = os.getenv("API_USER", "imacasa")
API_PASS = os.getenv("API_PASS", "cambiar-esta-clave")
CORS_ORIGINS = [o.strip() for o in os.getenv("CORS_ORIGINS", "").split(",") if o.strip()]
LOG_PRED = Path(os.getenv("LOG_PREDICCIONES", BASE / "logs" / "predicciones.jsonl"))
LOG_QA = Path(os.getenv("LOG_QA", BASE / "logs" / "qa_feedback.jsonl"))
SAMPLES = Path(os.getenv("SAMPLES_DIR", BASE / "samples"))
UI_FILE = BASE / "static" / "index.html"
DASHBOARD = Path(os.getenv("DASHBOARD_DIR", BASE / "dashboard"))
CFG_LATERAL = LT.Config.cargar(BASE / "models" / "lateral_v2.json")
MAX_BYTES = 15 * 1024 * 1024
Vista = Literal["superior", "lateral", "rectitud"]
VERSIONES = {"superior": SF.VERSION, "lateral": CFG_LATERAL.meta.get("version", "lateral-mm-v2"), "rectitud": MODELO}
PROPORCION_MIN = 2.5  # la vista superior espera un recorte de solo la hoja (más ancho que alto)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    if os.getenv("SKIP_WARMUP") != "1":
        S._session()  # carga los modelos una sola vez al arrancar
        PC._onnx()
        SF.banco()
    yield


app = FastAPI(title="IMACASA PC08", version=VERSION, docs_url=None, redoc_url=None, openapi_url=None,
              lifespan=lifespan)

if CORS_ORIGINS:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=CORS_ORIGINS,
        allow_methods=["GET", "POST"],
        allow_headers=["Authorization", "Content-Type", "ngrok-skip-browser-warning"],
    )

security = HTTPBasic(auto_error=False)


def verificar(credentials: HTTPBasicCredentials | None = Depends(security)) -> str:
    valido = credentials is not None and (
        secrets.compare_digest(credentials.username.encode(), API_USER.encode())
        & secrets.compare_digest(credentials.password.encode(), API_PASS.encode())
    )
    if not valido:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="No autorizado",
            headers={"WWW-Authenticate": 'Basic realm="imacasa-pc08"'},
        )
    return credentials.username


async def _leer_bytes(file: UploadFile) -> bytes:
    raw = await file.read()
    if not raw:
        raise HTTPException(400, "Archivo vacío")
    if len(raw) > MAX_BYTES:
        raise HTTPException(413, "Imagen mayor a 15 MB")
    return raw


def _abrir(raw: bytes, max_side: int) -> Image.Image:
    try:
        return S.load_image(io.BytesIO(raw), max_side=max_side)
    except (UnidentifiedImageError, OSError):
        raise HTTPException(400, "El archivo no es una imagen válida")


# --------------------------------------------------------------------------- vistas
def _inferir_rectitud(raw: bytes) -> tuple[dict, Image.Image]:
    im = _abrir(raw, 1280)
    try:
        res = S.predict(im, threshold_pct=UMBRAL_PCT)
    except ValueError as e:  # no se encontró la hoja
        raise HTTPException(422, str(e))
    body = res.to_api()
    body["puntos"] = {"torcido": {"nombre": "Torcido", "estado": "defecto" if res.verdict == "DEFECTO" else "ok",
                                  "valor": round(res.deviation_pct, 3), "unidad": "% del largo", "limite": UMBRAL_PCT}}
    return body, S.draw(im, res)


def _inferir_superior(raw: bytes) -> tuple[dict, Image.Image]:
    im = _abrir(raw, 6000)  # se respeta la resolución del recorte: los poros miden pocos píxeles
    w, h = im.size
    if w / h < PROPORCION_MIN:
        raise HTTPException(422, "La vista superior espera un recorte de solo la hoja, en horizontal "
                                 f"(al menos {PROPORCION_MIN}:1). Esta imagen es {w}x{h}.")
    res = SF.predecir(im)
    return res.to_api(), SF.dibujar(im, res)


def _inferir_lateral(raw: bytes) -> tuple[dict, Image.Image]:
    im = _abrir(raw, 2448)
    bgr = cv2.cvtColor(np.array(im), cv2.COLOR_RGB2BGR)
    h, w = bgr.shape[:2]
    ya_recortada = w / h > 3  # una franja hoja-mesa ya recortada (así van los ejemplos públicos)
    t0 = datetime.now()
    res = LT.predecir(bgr, CFG_LATERAL, ya_recortada=ya_recortada)
    ms = (datetime.now() - t0).total_seconds() * 1000
    if res.veredicto == "NO_MEDIBLE":
        raise HTTPException(422, "No se encontró el borde de la hoja sobre la mesa")
    lim = CFG_LATERAL.limite_torcido_mm
    doblado = res.veredicto == "DOBLADO"
    score = float(1 / (1 + np.exp(-3 * (res.sube_mm - lim))))  # qué tan lejos del límite está la medida
    detecciones = []
    if doblado:
        xs = LT.tramo_levantado(res, CFG_LATERAL)
        if len(xs) == 0:
            xs = res.medicion.xs[int(0.7 * len(res.medicion.xs)):]
        k = w / LT.W
        x0, x1 = int(xs.min() * k), int(min(w, (xs.max() + LT.STEP) * k))
        y0, y1 = res.franja_y
        detecciones.append({"bbox": [x0, int(y0), max(1, x1 - x0), int(y1 - y0)], "score": round(score, 3)})
    body = {
        "verdict": "DEFECTO" if doblado else "OK",
        "confidence": round(max(score, 1 - score), 3),
        "mode": "b",
        "detections": detecciones,
        "image_size": [w, h],
        "inference_ms": round(ms, 1),
        "puntos": {
            "torcido": {"nombre": "Torcido", "estado": "defecto" if doblado else "ok", "valor": round(res.sube_mm, 2),
                        "unidad": "mm", "limite": lim, "metodo": "separación hoja-mesa en la vista lateral",
                        "nota": "escala estimada (sin patrón de calibración en estas fotos)"},
            "ondulado": {"nombre": "Ondulado del lomo", "estado": "no_medible", "valor": round(res.ondulado_mm, 2),
                         "unidad": "mm", "limite": CFG_LATERAL.limite_ondulado_mm,
                         "nota": "con esta captura (0.49 mm/px, sin contraluz) el ruido del borde supera el límite"},
        },
    }
    anot = Image.fromarray(cv2.cvtColor(LT.dibujar(res), cv2.COLOR_BGR2RGB))
    return body, anot


INFERIR = {"superior": _inferir_superior, "lateral": _inferir_lateral, "rectitud": _inferir_rectitud}


def _registrar(ruta: Path, fila: dict) -> None:
    """Una línea JSON por evento: trazabilidad y monitoreo (MLOps)."""
    try:
        ruta.parent.mkdir(parents=True, exist_ok=True)
        with ruta.open("a", encoding="utf-8") as f:
            f.write(json.dumps({"ts": datetime.now(timezone.utc).isoformat(), "datos": DATOS, **fila},
                               ensure_ascii=False) + "\n")
    except OSError:
        pass


# --------------------------------------------------------------------------- endpoints
@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/info")
def info(_: str = Depends(verificar)):
    return {
        "equipo": EQUIPO,
        "estacion": ESTACION,
        "version": VERSION,
        "modo": "c",
        "modelo": {"nombre": VERSIONES["superior"], "vista": "superior",
                   "pipeline": "PatchCore (ResNet-18 preentrenada) sobre el recorte de la hoja + color para quemada",
                   "datos": DATOS},
        "modelos": {
            "superior": {"version": VERSIONES["superior"], "modo": "c", "por_defecto": True,
                         "entrada": "recorte de solo la hoja, en horizontal",
                         "detecta": [SF.CATALOGO[k] for k in SF.SUPERFICIE],
                         "pipeline": "PatchCore: banco de parches de hojas buenas + distancia al vecino más cercano; "
                                     "tipo sugerido por forma y brillo (fase 1); quemada por color",
                         "validacion": SF.META.get("validacion", {})},
            "lateral": {"version": VERSIONES["lateral"], "modo": "b", "entrada": "foto a ras de la mesa o franja hoja-mesa",
                        "detecta": ["Torcido (mm)", "Ondulado del lomo (no medible con esta captura)"],
                        "pipeline": "franja hoja-mesa + separación hoja-riel (RANSAC) en mm contra 1.0 mm",
                        "validacion": CFG_LATERAL.meta},
            "rectitud": {"version": VERSIONES["rectitud"], "modo": "b", "umbral_pct": UMBRAL_PCT,
                         "pipeline": "segmentación (U2-Net) + flecha del lomo"},
        },
        "datos": DATOS,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@app.post("/predict")
async def predict(file: UploadFile = File(...), vista: Vista = "superior", annotated: bool = False,
                  _: str = Depends(verificar)):
    """Contrato del curso. `vista` elige el modelo; `annotated=true` agrega la imagen dibujada en base64."""
    raw = await _leer_bytes(file)
    body, anot = INFERIR[vista](raw)
    body["vista"] = vista
    body["request_id"] = uuid.uuid4().hex[:12]
    body["model_version"] = VERSIONES[vista]
    _registrar(LOG_PRED, {"archivo": file.filename or "", "modelo": VERSIONES[vista], **body})
    if annotated:
        buf = io.BytesIO()
        anot.save(buf, format="JPEG", quality=85)
        body["annotated_jpeg_b64"] = base64.b64encode(buf.getvalue()).decode()
    return body


@app.post("/predict/image")
async def predict_image(file: UploadFile = File(...), vista: Vista = "superior", _: str = Depends(verificar)):
    raw = await _leer_bytes(file)
    body, anot = INFERIR[vista](raw)
    buf = io.BytesIO()
    anot.save(buf, format="JPEG", quality=88)
    defectos = ",".join(sorted({d.get("label", "torcido") for d in body["detections"]}))
    return Response(buf.getvalue(), media_type="image/jpeg",
                    headers={"X-Verdict": body["verdict"], "X-Defectos": defectos, "X-Vista": vista})


class Feedback(BaseModel):
    request_id: str
    qa_verdict: Literal["OK", "DEFECTO"]
    defectos: list[str] = []
    note: str = ""


@app.post("/feedback")
def feedback(fb: Feedback, usuario: str = Depends(verificar)):
    """QA confirma o corrige un veredicto: es la etiqueta que alimenta el reentrenamiento."""
    _registrar(LOG_QA, {"usuario": usuario, **fb.model_dump()})
    return {"saved": True}


@app.get("/", include_in_schema=False)
def dashboard(_: str = Depends(verificar)):
    """Dashboard React compilado en la imagen. Sin él (pruebas, desarrollo) cae a la interfaz mínima."""
    index = DASHBOARD / "index.html"
    return FileResponse(index if index.is_file() else UI_FILE, headers={"Cache-Control": "no-cache"})


@app.get("/assets/{ruta:path}", include_in_schema=False)
def dashboard_assets(ruta: str, _: str = Depends(verificar)):
    base = (DASHBOARD / "assets").resolve()
    path = (base / ruta).resolve()
    if base not in path.parents or not path.is_file():
        raise HTTPException(404, "No existe")
    return FileResponse(path, headers={"Cache-Control": "private, max-age=31536000, immutable"})


@app.get("/simple", include_in_schema=False)
def ui_simple(_: str = Depends(verificar)):
    return FileResponse(UI_FILE)


@app.get("/samples", include_in_schema=False)
def listar_samples(_: str = Depends(verificar)):
    if not SAMPLES.is_dir():
        return []
    return sorted(p.name for p in SAMPLES.iterdir() if p.suffix.lower() in (".jpg", ".jpeg", ".png"))


@app.get("/samples/{name}", include_in_schema=False)
def leer_sample(name: str, _: str = Depends(verificar)):
    path = (SAMPLES / name).resolve()
    if path.parent != SAMPLES.resolve() or not path.is_file():
        raise HTTPException(404, "No existe")
    return FileResponse(path)

