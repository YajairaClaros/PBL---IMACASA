# Se construye desde la raíz del repo:  docker build -f service/Dockerfile .

# ---------- Etapa 1: dashboard React ----------
FROM node:20-alpine AS dashboard
WORKDIR /ui
COPY ui/package.json ui/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY ui/ .
RUN npm run build

# ---------- Etapa 2: API de inferencia ----------
FROM python:3.11-slim

ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 U2NET_HOME=/models
WORKDIR /app

COPY service/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# El modelo de segmentación (U2-Net, ~176 MB) queda dentro de la imagen: arranca sin internet
RUN python -c "from rembg import new_session; new_session('u2net')"

COPY service/app.py service/straightness.py service/lateral.py service/superficie.py service/patchcore.py ./
COPY service/models/ models/
COPY service/static/ static/
COPY service/samples/ samples/
COPY --from=dashboard /ui/dist dashboard/

ARG GIT_SHA=dev
ENV EQUIPO="Grupo Maíz" ESTACION="PC08 Enderezado" VERSION="0.3.0+${GIT_SHA}" \
    MODELO="rectitud-u2net-v0.1" UMBRAL_PCT="1.0"

RUN useradd --create-home appuser && mkdir -p /app/logs && chown -R appuser /app /models
USER appuser

EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s CMD python \
  -c "import urllib.request as u; u.urlopen('http://127.0.0.1:8000/health')"
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", \
     "--port", "8000", "--no-server-header"]
