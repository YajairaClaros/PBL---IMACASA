# PBL — IMACASA · PC08 Enderezado (Grupo Maíz)

Inspección visual asistida por IA en la estación de enderezado. Foco: curvatura máxima de 1 mm.

**Alcance declarado: modo (b), detección + localización.** El servicio recibe la foto de una hoja y responde OK/DEFECTO con una caja sobre el tramo donde la hoja se tuerce.

| | |
|---|---|
| Servicio | `service/` — FastAPI en Docker, `/health`, `/info`, `/predict` (+ interfaz en `/`) |
| Túnel | ngrok con dominio fijo (`service/iniciar.ps1`, ver [`docs/GUIA_TUNEL.md`](docs/GUIA_TUNEL.md)) |
| Imágenes para la prueba en vivo | [`service/samples/`](service/samples) |
| Modelo y resultados | [`docs/02_modelo_rectitud.md`](docs/02_modelo_rectitud.md) · notebook [`notebooks/01_modelo_base_rectitud.ipynb`](notebooks/01_modelo_base_rectitud.ipynb) |
| MLOps y plan (lo implementado y lo que queda como plan) | [Cobertura de la rúbrica](#cobertura-de-la-rúbrica) · [`docs/03_mlops_y_plan.md`](docs/03_mlops_y_plan.md) |

## Prueba en vivo

```bash
curl -i https://<dominio-ngrok>/health                                                    # 200
curl -i https://<dominio-ngrok>/info                                                      # 401
curl -i -u imacasa:<clave> https://<dominio-ngrok>/info                                   # 200 + JSON
curl -i -u imacasa:<clave> -F "file=@service/samples/machete_ok.jpg" https://<dominio-ngrok>/predict
curl -i -u imacasa:<clave> -F "file=@service/samples/machete_defecto_sintetico.jpg" https://<dominio-ngrok>/predict
```

Respuesta de `/predict` (machete con defecto):

```json
{"verdict":"DEFECTO","confidence":0.817,"mode":"b",
 "detections":[{"bbox":[393,237,599,547],"score":0.817}],
 "image_size":[1280,960],"inference_ms":205.8,
 "deviation_pct":1.523,"request_id":"468d8e3191c8","model_version":"rectitud-u2net-v0.1"}
```

`service/probar.ps1` / `probar.sh` corren todas estas pruebas (incluido `/predict`) contra cualquier URL.

| OK | DEFECTO (curva sintética de 3 %) | Falla (hoja cortada por el borde) |
|---|---|---|
| ![ok](docs/img/ejemplo_ok.jpg) | ![defecto](docs/img/ejemplo_defecto.jpg) | ![falla](docs/img/ejemplo_falla.jpg) |

## Cobertura de la rúbrica

| Componente (pts) | Implementado en el repo | Documentado como plan |
|---|---|---|
| Servicio en Docker (20) | `service/`: `/health`, `/info` y `/predict` con el contrato, auth Basic, túnel ngrok, 12 pruebas del contrato | — |
| Demo del modelo (15) | Pipeline preproceso → segmentación → medición → respuesta; modo (b) justificado; ejemplos OK, DEFECTO y falla | Siguientes pasos del modelo en `docs/02` |
| MLOps (20) | CI en GitHub Actions (linter, pruebas, imagen Docker, prueba de humo del contenedor, publicación en GHCR); versión de modelo y datos en `/info` y en cada respuesta; log por pieza; confirmación de QA (`/feedback`) | DVC + MLflow, política de reentrenamiento, compuerta champion/challenger, rollback y monitoreo en `docs/03` |
| Plan a 6 meses (15) | — | Fases, hardware con costos, qué aporta IMACASA, riesgos en `docs/03` |
| Esquema en planta (10) | Interfaz de inspección (`/`) que usaría QA en la cabina | Bosquejo de la cabina en `docs/03` |
| Datos para producción (10) | — | Tabla por defecto en `docs/01` §3 + conversión a machetes en `docs/03` |
| Integración PC08/PC10/PC12 (5) | Dashboard `ui/` servido por la API: inspección real con foto o cámara y las 3 estaciones (datos simulados) | Arquitectura en `docs/03` |

## Estructura

```
data/
  raw/              fotos originales (no se suben a git)
  externos/         datasets de Kaggle (no se suben a git)
  inventario/       etiquetas.csv + hojas de contacto
docs/               análisis y decisiones del reporte
docs/GUIA_TUNEL.md  paso a paso del servicio + túnel para la clase
notebooks/          modelo base de rectitud, paso a paso
ui/                 dashboard en React (la API lo compila y lo sirve en / con usuario y contraseña)
service/            servicio de inferencia (FastAPI + Docker), modelo, pruebas y túnel ngrok
scripts/            utilidades de datos y del modelo
.github/workflows/  CI
```

## Servicio sin Docker (desarrollo)

```bash
cd service
pip install -r requirements-dev.txt
pytest -q                                              # pruebas del contrato
API_USER=imacasa API_PASS=<clave> uvicorn app:app --port 8000
```

Abrir http://localhost:8000 para la interfaz de inspección (subir foto o probar con los ejemplos).

## Preparar el entorno

```bash
python -m venv .venv
# Windows: .venv\Scripts\activate    macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
```

## UI

Se levanta junto con la API y el túnel con `service/iniciar.ps1`. Se abre en la URL del túnel o en **http://localhost:8000**; el navegador pide el usuario y la contraseña del `.env` (`API_USER` / `API_PASS`). La pantalla **Inspeccionar** sube una foto o usa la cámara y la manda a `/predict`. Detalle en [`ui/README.md`](ui/README.md).

## Fotos de planta

Copiar las fotos a `data/raw/<lote>/` y correr:

```bash
python scripts/01_inventario_fotos.py --src data/raw --out data/inventario
```

Genera `etiquetas.csv` (conserva lo ya etiquetado) y hojas de contacto para revisar rápido.

Recortar las pilas de machetes (prensa, centro, derecha) y marcar borrosos y duplicados:

```bash
python scripts/03_recortar_pilas.py --src data/raw/visita_2026-11 --out data/recortes
```

Las cajas de recorte están en `CAJAS` dentro del script. `data/recortes/recortes.csv` trae nitidez, `duplicado_de` y la columna `usar`.

## Datasets de Kaggle

1. kaggle.com → Settings → API → Create New Token
2. Guardar `kaggle.json` en `~/.kaggle/` (Windows: `C:\Users\<usuario>\.kaggle\`)
3. Descargar:

```bash
python scripts/02_descargar_kaggle.py
```

## Servicio + túnel (para la clase)

Paso a paso completo en [`docs/GUIA_TUNEL.md`](docs/GUIA_TUNEL.md). Versión corta:

```powershell
cd service
powershell -ExecutionPolicy Bypass -File .\iniciar.ps1   # Windows
./iniciar.sh                                              # macOS / Linux
```

### Solo la API (sin túnel)

```bash
cd service
docker build -t imacasa-pc08 .
docker run -d -p 8000:8000 -e API_USER=imacasa -e API_PASS=<clave> --name pc08 imacasa-pc08

curl -i http://localhost:8000/health                       # 200
curl -i http://localhost:8000/info                         # 401
curl -i -u imacasa:<clave> http://localhost:8000/info      # 200 + JSON
curl -i -u imacasa:<clave> -F "file=@samples/machete_ok.jpg" http://localhost:8000/predict
```
