# PBL — IMACASA · PC08 Enderezado (Grupo Maíz)

Inspección visual asistida por IA en la estación de enderezado. Foco: curvatura máxima de 1 mm.

**Alcance declarado: modo (c), tipo de defecto + ubicación**, con dos vistas de cámara, como en el Checkpoint 1:

- **Vista superior** (`?vista=superior`, por defecto). Recibe un **recorte de solo la hoja** (el formato del dashboard). **PatchCore** (red preentrenada que aprende solo con hojas buenas) marca dónde la hoja se sale de lo normal y sugiere el tipo: golpes, huellas, poros o mal pulido. La quemada se detecta por color. Modo (c).
- **Vista lateral** (`?vista=lateral`). Foto a ras de la mesa: mide en **mm** cuánto se levanta la hoja y la compara contra **1.0 mm** (torcido). Modo (b). En 86 fotos etiquetadas de 10 machetes: 86/86, con escala estimada (ver `docs/04`).
- Enconchado: con galga, se registra en la UI. Ondulado: no medible con la captura actual (lo explica `docs/04`).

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
# vista superior (recorte de solo la hoja)
curl -i -u imacasa:<clave> -F "file=@service/samples/sup_mesa_03.jpg" https://<dominio-ngrok>/predict
curl -i -u imacasa:<clave> -F "file=@service/samples/sup_golpes_sintetico.jpg" https://<dominio-ngrok>/predict
# vista lateral (torcido en mm)
curl -i -u imacasa:<clave> -F "file=@service/samples/lateral_recto.jpg" "https://<dominio-ngrok>/predict?vista=lateral"
curl -i -u imacasa:<clave> -F "file=@service/samples/lateral_doblado.jpg" "https://<dominio-ngrok>/predict?vista=lateral"
```

Respuesta de la vista superior (resumida; `puntos` trae los 8 con su estado):

```json
{"verdict":"DEFECTO","confidence":0.93,"mode":"c",
 "detections":[{"bbox":[1000,81,36,34],"score":0.93,"label":"golpes"}],
 "image_size":[2020,200],"inference_ms":310.2,"anomalia_max":3.70,"umbral_anomalia":3.31,
 "puntos":{"golpes":{"nombre":"Golpes","estado":"defecto","valor":1,"unidad":"zonas"},
           "torcido":{"nombre":"Torcido","estado":"pendiente","nota":"se mide en la vista lateral (?vista=lateral), en mm"}, "...": "..."},
 "vista":"superior","request_id":"…","model_version":"superficie-patchcore-v0.2"}
```

`service/probar.ps1` / `probar.sh` corren todas estas pruebas contra cualquier URL y revisan que cada ejemplo dé el veredicto esperado.

### Ejemplos en `service/samples/`

| Archivo | Vista | Esperado | Origen |
|---|---|---|---|
| `sup_mesa_01…05.jpg` | superior | OK, menos `sup_mesa_04` | Recortes reales del dashboard. `sup_mesa_04` sale DEFECTO porque trae una cinta métrica dentro del recorte |
| `sup_poros_sintetico.jpg`, `sup_golpes_…`, `sup_huellas_…`, `sup_pulido_…`, `sup_quemada_…` | superior | DEFECTO en ese punto | **Sintético**: defecto dibujado sobre `sup_mesa_03` ([`scripts/12`](scripts/12_generar_samples_superficie.py)) |
| `lateral_recto.jpg` | lateral | OK | Foto real (franja hoja-mesa) |
| `lateral_doblado.jpg` | lateral | DEFECTO | Foto real (franja hoja-mesa) |
| `machete_ok.jpg`, `machete_defecto_sintetico.jpg` | rectitud | OK / DEFECTO | Foto completa (modelo anterior; la vista superior la rechaza con 422) |

No había fotos reales de golpes, poros, etc., así que esos ejemplos son sintéticos y así se declaran. Detalle y limitaciones en `docs/04`.

## Cobertura de la rúbrica

| Componente (pts) | Implementado en el repo | Documentado como plan |
|---|---|---|
| Servicio en Docker (20) | `service/`: `/health`, `/info` y `/predict` con el contrato, auth Basic, túnel ngrok, 26 pruebas del contrato | — |
| Demo del modelo (15) | Lo del CP1: PatchCore preentrenado sobre recortes de hojas buenas (modo c, validado dejando fuera una foto) y torcido medido en mm en la vista lateral (86/86 fotos); ejemplos OK y DEFECTO por punto | YOLO11n para nombrar el defecto (fase 2) y calibración en mm con bloques patrón, en `docs/04` |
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

## Modelos de vista lateral y superior (scripts 07–15)

```bash
# lateral: recortar la franja hoja-mesa, etiquetar, validar la regla en mm, predecir
python scripts/07_recortar_franja_mesa.py "<ENDEREZADO/Entrenamiendo>" data/lateral/recortes
python scripts/08_etiquetar_lateral.py            # http://localhost:8765, teclas R / D / X
python scripts/09_entrenar_lateral.py             # -> service/models/lateral_v2.json + data/lateral/metricas.json
python scripts/10_predecir_lateral.py <foto o carpeta>

# superior: recortar hojas buenas, exportar el extractor, entrenar PatchCore, generar ejemplos
python scripts/13_recortar_hojas_superior.py "<ENDEREZADO/Proceso>" data/superior/recortes
python scripts/14_exportar_backbone.py            # solo si cambia el extractor (requiere torch)
python scripts/15_entrenar_patchcore.py data/superior/recortes   # -> patchcore_banco.npy + superficie_v2.json
python scripts/12_generar_samples_superficie.py "<carpeta con mesa_01..05>"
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
curl -i -u imacasa:<clave> -F "file=@samples/sup_mesa_03.jpg" http://localhost:8000/predict
```
