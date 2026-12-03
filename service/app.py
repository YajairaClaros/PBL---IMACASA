"""Servicio de inferencia PC08 Enderezado (Grupo Maíz).

GET  /health          sin auth   -> {"status": "ok"}
GET  /info            con auth   -> equipo, estación, versión, modo, modelo, timestamp
POST /predict         con auth   -> veredicto JSON (contrato del curso, modo b)
POST /predict/image   con auth   -> JPEG con contorno, lomo y caja dibujados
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

from fastapi import Depends, FastAPI, File, HTTPException, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response
from fastapi.security import HTTPBasic, HTTPBasicCredentials
from PIL import Image, UnidentifiedImageError
from pydantic import BaseModel

import straightness as S

BASE = Path(__file__).resolve().parent
EQUIPO = os.getenv("EQUIPO", "Grupo Maíz")
ESTACION = os.getenv("ESTACION", "PC08 Enderezado")
VERSION = os.getenv("VERSION", "0.2.0")
MODELO = os.getenv("MODELO", "rectitud-u2net-v0.1")
DATOS = os.getenv("DATOS", "proceso-64img-2026-12-02")
UMBRAL_PCT = float(os.getenv("UMBRAL_PCT", "1.0"))
API_USER = os.getenv("API_USER", "imacasa")
API_PASS = os.getenv("API_PASS", "cambiar-esta-clave")
CORS_ORIGINS = [o.strip() for o in os.getenv("CORS_ORIGINS", "").split(",") if o.strip()]
LOG_PRED = Path(os.getenv("LOG_PREDICCIONES", BASE / "logs" / "predicciones.jsonl"))
LOG_QA = Path(os.getenv("LOG_QA", BASE / "logs" / "qa_feedback.jsonl"))
SAMPLES = Path(os.getenv("SAMPLES_DIR", BASE / "samples"))
UI_FILE = BASE / "static" / "index.html"
DASHBOARD = Path(os.getenv("DASHBOARD_DIR", BASE / "dashboard"))
MAX_BYTES = 15 * 1024 * 1024


@asynccontextmanager
async def lifespan(_app: FastAPI):
    if os.getenv("SKIP_WARMUP") != "1":
        S._session()  # carga el modelo de segmentación una sola vez al arrancar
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


async def _leer_imagen(file: UploadFile) -> Image.Image:
    raw = await file.read()
    if not raw:
        raise HTTPException(400, "Archivo vacío")
    if len(raw) > MAX_BYTES:
        raise HTTPException(413, "Imagen mayor a 15 MB")
    try:
        return S.load_image(io.BytesIO(raw))
    except (UnidentifiedImageError, OSError):
        raise HTTPException(400, "El archivo no es una imagen válida")


def _inferir(im: Image.Image) -> S.Result:
    try:
        return S.predict(im, threshold_pct=UMBRAL_PCT)
    except ValueError as e:  # no se encontró la hoja
        raise HTTPException(422, str(e))


def _registrar(ruta: Path, fila: dict) -> None:
    """Una línea JSON por evento: trazabilidad y monitoreo (MLOps)."""
    try:
        ruta.parent.mkdir(parents=True, exist_ok=True)
        with ruta.open("a", encoding="utf-8") as f:
            f.write(json.dumps({"ts": datetime.now(timezone.utc).isoformat(), "modelo": MODELO, "datos": DATOS, **fila},
                               ensure_ascii=False) + "\n")
    except OSError:
        pass


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/info")
def info(_: str = Depends(verificar)):
    return {
        "equipo": EQUIPO,
        "estacion": ESTACION,
        "version": VERSION,
        "modo": "b",
        "modelo": {
            "nombre": MODELO,
            "pipeline": "segmentación de la hoja (U2-Net preentrenada) + medición geométrica de la rectitud del lomo",
            "umbral_pct": UMBRAL_PCT,
            "datos": DATOS,
        },
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@app.post("/predict")
async def predict(file: UploadFile = File(...), annotated: bool = False, _: str = Depends(verificar)):
    """Contrato del curso. Con `?annotated=true` agrega la imagen dibujada en base64 (la usa la interfaz)."""
    im = await _leer_imagen(file)
    res = _inferir(im)
    body = res.to_api()
    body["request_id"] = uuid.uuid4().hex[:12]
    body["model_version"] = MODELO
    _registrar(LOG_PRED, {"archivo": file.filename or "", **body})
    if annotated:
        buf = io.BytesIO()
        S.draw(im, res).save(buf, format="JPEG", quality=85)
        body["annotated_jpeg_b64"] = base64.b64encode(buf.getvalue()).decode()
    return body


@app.post("/predict/image")
async def predict_image(file: UploadFile = File(...), _: str = Depends(verificar)):
    im = await _leer_imagen(file)
    res = _inferir(im)
    buf = io.BytesIO()
    S.draw(im, res).save(buf, format="JPEG", quality=88)
    return Response(buf.getvalue(), media_type="image/jpeg",
                    headers={"X-Verdict": res.verdict, "X-Deviation-Pct": f"{res.deviation_pct:.3f}"})


class Feedback(BaseModel):
    request_id: str
    qa_verdict: Literal["OK", "DEFECTO"]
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
