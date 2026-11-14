import os
import secrets
from datetime import datetime, timezone

from fastapi import Depends, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPBasic, HTTPBasicCredentials

EQUIPO = os.getenv("EQUIPO", "Grupo Maíz")
ESTACION = os.getenv("ESTACION", "PC08 Enderezado")
VERSION = os.getenv("VERSION", "0.1.0")
API_USER = os.getenv("API_USER", "imacasa")
API_PASS = os.getenv("API_PASS", "cambiar-esta-clave")
CORS_ORIGINS = [o.strip() for o in os.getenv("CORS_ORIGINS", "").split(",") if o.strip()]

# Solo dos endpoints: se apagan /docs, /redoc y /openapi.json que FastAPI publica por defecto
app = FastAPI(title="IMACASA PC08", version=VERSION, docs_url=None, redoc_url=None, openapi_url=None)

if CORS_ORIGINS:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=CORS_ORIGINS,
        allow_methods=["GET"],
        allow_headers=["Authorization", "ngrok-skip-browser-warning"],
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


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/info")
def info(_: str = Depends(verificar)):
    return {
        "equipo": EQUIPO,
        "estacion": ESTACION,
        "version": VERSION,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
