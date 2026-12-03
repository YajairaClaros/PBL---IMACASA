# PBL — IMACASA · PC08 Enderezado (Grupo Maíz)

Inspección visual asistida por IA en la estación de enderezado. Foco: curvatura máxima de 1 mm.

**Alcance declarado: modo (c), tipo de defecto + ubicación**, con dos vistas de cámara:

- **Vista superior** (`?vista=superior`, por defecto). Revisa los 8 puntos de PC08 (torcido, ondulado del lomo, enconchado, golpes, huellas, poros, mal pulido, hoja quemada) y devuelve una caja por cada marca encontrada.
- **Vista lateral** (`?vista=lateral`). Decide si la hoja asienta sobre la mesa o se levanta (torcido) y marca el tramo levantado. Modo (b). Validada en 136 fotos reales: **86 %** dejando fuera un machete completo.

| | |
|---|---|
| Servicio | `service/`: FastAPI en Docker, `/health`, `/info`, `/predict` (+ interfaz en `/`) |
| Túnel | ngrok con dominio fijo (`service/iniciar.ps1`, ver [`docs/GUIA_TUNEL.md`](docs/GUIA_TUNEL.md)) |
| Imágenes para la prueba en vivo | [`service/samples/`](service/samples) |
| Modelos y resultados | [`docs/04_modelos_vista_superior_y_lateral.md`](docs/04_modelos_vista_superior_y_lateral.md) · modelo anterior: [`docs/02_modelo_rectitud.md`](docs/02_modelo_rectitud.md) |
| MLOps y plan (lo implementado y lo que queda como plan) | [Cobertura de la rúbrica](#cobertura-de-la-rúbrica) · [`docs/03_mlops_y_plan.md`](docs/03_mlops_y_plan.md) |

## Prueba en vivo

```bash
curl -i https://<dominio-ngrok>/health                                                    # 200
curl -i https://<dominio-ngrok>/info                                                      # 401
curl -i -u imacasa:<clave> https://<dominio-ngrok>/info                                   # 200 + JSON
# vista superior (8 puntos)
curl -i -u imacasa:<clave> -F "file=@service/samples/machete_ok.jpg" https://<dominio-ngrok>/predict
curl -i -u imacasa:<clave> -F "file=@service/samples/sup_golpes_sintetico.jpg" https://<dominio-ngrok>/predict
# vista lateral (¿asienta sobre la mesa?)
curl -i -u imacasa:<clave> -F "file=@service/samples/lateral_recto.jpg" "https://<dominio-ngrok>/predict?vista=lateral"
curl -i -u imacasa:<clave> -F "file=@service/samples/lateral_doblado.jpg" "https://<dominio-ngrok>/predict?vista=lateral"
```

Respuesta de la vista superior (resumida; `puntos` trae los 8 con su estado):

```json
{"verdict":"DEFECTO","confidence":0.95,"mode":"c",
 "detections":[{"bbox":[940,238,28,26],"score":0.95,"label":"golpes"}],
 "image_size":[1280,960],"inference_ms":315.4,
 "puntos":{"golpes":{"nombre":"Golpes","estado":"defecto","valor":2,"unidad":"marcas"}, "...": "..."},
 "vista":"superior","request_id":"…","model_version":"superficie-v0.1"}
```

`service/probar.ps1` / `probar.sh` corren todas estas pruebas contra cualquier URL y revisan que cada ejemplo dé el veredicto esperado.

### Ejemplos en `service/samples/`

| Archivo | Vista | Esperado | Origen |
|---|---|---|---|
| `machete_ok.jpg`, `machete_ok_2.jpg` | superior | OK | Foto real del proceso |
| `sup_poros_sintetico.jpg`, `sup_golpes_…`, `sup_huellas_…`, `sup_pulido_…`, `sup_quemada_…`, `sup_ondulado_…` | superior | DEFECTO en ese punto | **Sintético**: defecto dibujado sobre una hoja real ([`scripts/12`](scripts/12_generar_samples_superficie.py)) |
| `lateral_recto.jpg` | lateral | OK | Foto real (franja hoja-mesa) |
| `lateral_doblado.jpg` | lateral | DEFECTO | Foto real (franja hoja-mesa) |
| `machete_defecto_sintetico.jpg` | rectitud | DEFECTO | Curva sintética (modelo anterior) |

No había fotos reales de golpes, poros, etc., así que esos ejemplos son sintéticos y así se declaran. Detalle y limitaciones en `docs/04`.

## Cobertura de la rúbrica

| Componente (pts) | Implementado en el repo | Documentado como plan |
|---|---|---|
| Servicio en Docker (20) | `service/`: `/health`, `/info` y `/predict` con el contrato, auth Basic, túnel ngrok, 21 pruebas del contrato | — |
| Demo del modelo (15) | Dos modelos: vista superior con los 8 puntos (modo c) y vista lateral validada dejando fuera un machete (86 %, modo b); ejemplos OK y DEFECTO por punto | Detector entrenado por tipo de defecto con datos de cabina en `docs/04` |
| MLOps (20) | CI en GitHub Actions (linter, pruebas, imagen Docker, prueba de humo del contenedor, publicación en GHCR); versión de modelo y datos en `/info` y en cada respuesta; log por pieza; confirmación de QA (`/feedback`) | DVC + MLflow, política de reentrenamiento, compuerta champion/challenger, rollback y monitoreo en `docs/03` |
| Plan a 6 meses (15) | — | Fases, hardware con costos, qué aporta IMACASA, riesgos en `docs/03` |
| Esquema en planta (10) | Interfaz de inspección (`/`) que usaría QA en la cabina | Bosquejo de la cabina en `docs/03` |
| Datos para producción (10) | — | Tabla por defecto en `docs/01` §3 + conversión a machetes en `docs/03` |
| Integración PC08/PC10/PC12 (5) | Dashboard `ui/` con las 3 estaciones (datos simulados) | Arquitectura en `docs/03` |

## Estructura

```
data/
  raw/              fotos originales (no se suben a git)
  externos/         datasets de Kaggle (no se suben a git)
  inventario/       etiquetas.csv + hojas de contacto
docs/               análisis y decisiones del reporte
docs/GUIA_TUNEL.md  paso a paso del servicio + túnel para la clase
notebooks/          modelo base de rectitud, paso a paso
ui/                 dashboard en React (se sirve con Docker en http://localhost:3000)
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

Se levanta junto con la API y el túnel con `service/iniciar.ps1` y se abre en **http://localhost:3000** (usuario `supervisor`, contraseña `maiz2026`). Detalle en [`ui/README.md`](ui/README.md).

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

## Modelos de vista lateral y superior (scripts 07–12)

```bash
# lateral: recortar la franja hoja-mesa, etiquetar, entrenar, predecir
python scripts/07_recortar_franja_mesa.py "<ENDEREZADO/Entrenamiendo>" data/lateral/recortes
python scripts/08_etiquetar_lateral.py            # http://localhost:8765, teclas R / D / X
python scripts/09_entrenar_lateral.py             # -> service/models/lateral_v1.json + data/lateral/metricas.json
python scripts/10_predecir_lateral.py <foto o carpeta>

# superior: calibrar la normalidad y regenerar los ejemplos sintéticos
python scripts/11_calibrar_superficie.py "<ENDEREZADO/Proceso>"   # -> service/models/superficie_v1.json
python scripts/12_generar_samples_superficie.py
```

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
