FROM python:3.11-slim

ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 U2NET_HOME=/models
WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# El modelo de segmentación (U2-Net, ~176 MB) queda dentro de la imagen: arranca sin internet
RUN python -c "from rembg import new_session; new_session('u2net')"

COPY app.py straightness.py lateral.py superficie.py patchcore.py ./
COPY models/ models/
COPY static/ static/
COPY samples/ samples/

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
