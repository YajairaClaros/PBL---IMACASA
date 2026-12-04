# PBL — IMACASA · PC08 Enderezado (Grupo Maíz)

Inspección visual asistida por IA en la estación de enderezado de IMACASA. Foco: la curvatura de la hoja no puede pasar de **1 mm**. Un servicio en Docker recibe la foto de un machete y responde OK o DEFECTO, con la zona marcada.

Integrantes: Yajaira Claros, Edwin Hernández, German Dueñas y Leandro Amaya.

| | |
|---|---|
| **Servicio (túnel)** | **https://vocalist-ambiguous-carnival.ngrok-free.dev** |
| **Credenciales** | usuario `imacasa` · contraseña `maiz-pc08` |
| **Interfaz** | La misma URL en el navegador (ngrok muestra un aviso la primera vez: *Visit Site*) |
| **Plan de desarrollo (PDF, IEEE)** | [`docs/Reporte_tecnico_PC08.pdf`](docs/Reporte_tecnico_PC08.pdf) |
| **Reporte ejecutivo para IMACASA** | [`docs/Reporte_ejecutivo_IMACASA.pdf`](docs/Reporte_ejecutivo_IMACASA.pdf) |
| **Dockerfile y CI** | [`service/Dockerfile`](service/Dockerfile) · [`service/docker-compose.yml`](service/docker-compose.yml) (API + túnel) · [`.github/workflows/ci.yml`](.github/workflows/ci.yml) |
| **Alcance declarado** | **(c)** en la vista superior (caja + tipo de defecto) · **(b)** en la vista lateral (caja + mm de torcido) |

## Prueba en vivo

Desde la raíz del repo:

```bash
URL=https://vocalist-ambiguous-carnival.ngrok-free.dev
curl -i $URL/health                                     # 200 {"status":"ok"}
curl -i $URL/info                                       # 401
curl -i -u imacasa:maiz-pc08 $URL/info                  # 200 + JSON (equipo, estación, versión, modo, modelo, timestamp)

# vista superior (por defecto): recorte de solo la hoja, modo c
curl -i -u imacasa:maiz-pc08 -F "file=@service/samples/sup_mesa_03.jpg" $URL/predict              # OK
curl -i -u imacasa:maiz-pc08 -F "file=@service/samples/sup_golpes_sintetico.jpg" $URL/predict     # DEFECTO, label golpes

# vista lateral: torcido en mm, modo b
curl -i -u imacasa:maiz-pc08 -F "file=@service/samples/lateral_recto.jpg" "$URL/predict?vista=lateral"     # OK, 0.52 mm
curl -i -u imacasa:maiz-pc08 -F "file=@service/samples/lateral_doblado.jpg" "$URL/predict?vista=lateral"   # DEFECTO, 5.33 mm
```

En Windows, usar `curl.exe` en lugar de `curl`. Todas las pruebas de una vez, contra cualquier URL:

```bash
bash service/probar.sh https://vocalist-ambiguous-carnival.ngrok-free.dev imacasa maiz-pc08      # macOS / Linux
.\service\probar.ps1 https://vocalist-ambiguous-carnival.ngrok-free.dev imacasa maiz-pc08        # Windows
```

### Imágenes para probar (`service/samples/`)

| Archivo | Vista | Resultado esperado | Origen |
|---|---|---|---|
| `sup_mesa_01.jpg`, `02`, `03`, `05` | superior | OK | Recortes reales de fotos de la visita |
| `sup_mesa_04.jpg` | superior | DEFECTO (`poros`): **caso de falla** | Real. Es una hoja buena, pero el recorte trae una cinta métrica; el modelo la marca y le pone el tipo equivocado |
| `sup_golpes_sintetico.jpg` | superior | DEFECTO, `golpes` | Sintético: golpe dibujado sobre `sup_mesa_03` |
| `sup_huellas_sintetico.jpg` | superior | DEFECTO, `huellas` | Sintético |
| `sup_poros_sintetico.jpg` | superior | DEFECTO, `poros` | Sintético |
| `sup_pulido_sintetico.jpg` | superior | DEFECTO, `pulido` | Sintético |
| `sup_quemada_sintetico.jpg` | superior | DEFECTO, `quemada` | Sintético |
| `lateral_recto.jpg` | lateral (`?vista=lateral`) | OK, 0.52 mm | Real |
| `lateral_doblado.jpg` | lateral (`?vista=lateral`) | DEFECTO, 5.33 mm | Real |
| `machete_ok.jpg`, `machete_ok_2.jpg`, `machete_defecto_sintetico.jpg`, `caso_falla_encuadre.jpg` | `?vista=rectitud` | Modelo anterior (CP1). La vista superior rechaza la foto completa con **422** | Foto completa |

No había fotos reales de golpes, poros, etc.; por eso esos ejemplos son sintéticos y llevan `sintetico` en el nombre.

### Respuesta de `/predict`

Contrato del enunciado (`verdict`, `confidence`, `mode`, `detections`, `image_size`, `inference_ms`) más el estado de los 8 puntos de PC08 (`puntos`), `vista`, `request_id` y `model_version`:

```json
{"verdict":"DEFECTO","confidence":0.927,"mode":"c",
 "detections":[{"bbox":[1000,81,36,34],"score":0.927,"label":"golpes"}],
 "image_size":[2020,200],"inference_ms":738.6,"anomalia_max":3.697,"umbral_anomalia":3.31,
 "puntos":{"golpes":{"estado":"defecto","valor":1,"unidad":"zonas"},"torcido":{"estado":"pendiente","nota":"se mide en la vista lateral"}, "...":"..."},
 "vista":"superior","request_id":"dcf422c84790","model_version":"superficie-patchcore-v0.2"}
```

Errores: 401 sin credenciales, 400 si no es imagen, 413 si pasa de 15 MB, 422 si la vista superior recibe una foto completa en lugar del recorte.

## Alcance: por qué (c) y (b)

| Punto de PC08 | Método | Vista | Modo |
|---|---|---|---|
| Golpes, huellas, poros, mal pulido | PatchCore (ResNet-18 preentrenada) marca la zona; una regla por forma y brillo pone el tipo | superior | c |
| Hoja ampollada/quemada | Color en Lab (quemada); la ampolla necesita luz rasante | superior | c |
| Torcido | Separación hoja-mesa en mm contra 1.0 mm | lateral | b |
| Ondulado del lomo | Se calcula, pero se reporta `no_medible` con esta captura | lateral | — |
| Enconchado | Galga, se registra en la interfaz | — | — |

- **Superficie → (c).** Cada defecto pide algo distinto: un golpe o una huella se corrigen en la estación; un poro o una quemadura mandan la pieza a calidad. Por eso el servicio devuelve la clase de cada caja. El tipo correcto sale en **83 de 87** detecciones sobre defectos sintéticos ([`scripts/18`](scripts/18_evaluar_tipos.py), [`data/superior/confusion_tipos.json`](data/superior/confusion_tipos.json)); las confusiones son entre golpe, poro y huella. El CI comprueba la clase de cada ejemplo.
- **Torcido → (b).** Es una sola clase y se resuelve midiendo: basta la caja del tramo levantado y el valor en mm. 86/86 en fotos reales etiquetadas, con escala estimada.
- **Lo que no prueba:** los defectos de superficie son sintéticos y la clase sale de reglas, no de un detector entrenado. El detector supervisado (YOLO11n) es la fase 2, con los rechazos que QA confirme en `/feedback`. La caja siempre es real, así que el modo (b) se cumple aunque la clase falle.

Detalle de modelos, validación y fallas en [`docs/04_modelos_vista_superior_y_lateral.md`](docs/04_modelos_vista_superior_y_lateral.md) y en el reporte técnico (secciones II y IV).

## Demo del modelo de visión

![Pipeline](docs/img/pipeline.svg)

**Vista superior (modo c):** recorte de solo la hoja → se escala a 320 px de alto → ResNet-18 preentrenada (ONNX) describe cada parche → PatchCore lo compara con 2 500 parches de hojas buenas → mapa de anomalía; si el pico pasa 3.31 hay DEFECTO, cada zona recibe una caja y una regla por forma y brillo le pone el tipo (golpes, huellas, poros, pulido); la quemada se busca por color → JSON.

**Vista lateral (modo b):** foto a ras de la mesa → franja hoja-mesa → borde de la hoja y del riel por columna, recta con RANSAC → percentil 95 de la separación × 0.49 mm/px → si pasa 1.0 mm hay DEFECTO y la caja marca el tramo levantado → JSON. No se entrena: es una medición.

| Caso | Imagen | Resultado |
|---|---|---|
| OK (real) | `sup_mesa_03.jpg` | `OK`, confianza 0.98 |
| DEFECTO (golpe sintético) | `sup_golpes_sintetico.jpg` | `DEFECTO`, caja `[1000,81,36,34]`, `label: golpes`, 0.93 |
| DEFECTO (real) | `lateral_doblado.jpg` | `DEFECTO`, se levanta 5.33 mm (límite 1.0) |
| OK (real) | `lateral_recto.jpg` | `OK`, se levanta 0.52 mm |
| **Falla (real)** | `sup_mesa_04.jpg` | `DEFECTO` con `label: poros` en una hoja buena: el recorte trae una cinta métrica |

![Vista superior: OK, golpe y acercamientos](docs/img/demo_superior.jpg)

![Vista lateral: recta y doblada](docs/img/demo_lateral.jpg)

![Caso de falla: cinta métrica marcada como poros](docs/img/demo_falla.jpg)

**Por qué falla y qué no prueba el demo:** la cinta métrica nunca apareció entre las hojas buenas, así que PatchCore la marca (bien) y la regla del tipo la confunde con un poro (mal); en planta lo evita la cuna, que deja solo la hoja frente a la cámara. Las huellas sintéticas solo se encuentran en 6 de 24 casos (se parecen al borde de la hoja). El ondulado sale `no_medible` con estas fotos. La escala en mm es estimada (sin regla de referencia), los defectos de superficie son sintéticos y el banco tiene solo 9 hojas buenas. El demo muestra el mecanismo, no la precisión final. Detalle en [`docs/04`](docs/04_modelos_vista_superior_y_lateral.md) y en el reporte técnico (sección IV).

## Cobertura de la rúbrica

| Componente (pts) | Implementado en el repo | Documentado como plan |
|---|---|---|
| Servicio en Docker (20) | [`service/`](service): `/health`, `/info`, `/predict` con el contrato, auth Basic, túnel ngrok con dominio fijo ([`docker-compose.yml`](service/docker-compose.yml), [`iniciar.ps1`](service/iniciar.ps1)), 26 pruebas del contrato, [`probar.ps1`](service/probar.ps1) / [`probar.sh`](service/probar.sh) | — |
| Demo del modelo (15) | Vista superior (PatchCore, modo c) y lateral (mm, modo b); [pipeline, ejemplos OK, DEFECTO y falla con imágenes](#demo-del-modelo-de-visión) y `service/samples/`; validación en `docs/04` | Detector supervisado (fase 2) y calibración con bloques patrón |
| MLOps (20) | CI en GitHub Actions ([`.github/workflows/ci.yml`](.github/workflows/ci.yml): ruff, pytest, compuerta del modelo lateral, build Docker, prueba de humo, publicación en GHCR); versión de modelo y datos en `/info` y en cada respuesta; log por pieza; confirmación de QA (`/feedback`); monitoreo con alarmas ([`scripts/16`](scripts/16_monitoreo.py)); compuerta champion/challenger con promoción y rollback ([`scripts/17`](scripts/17_compuerta_lateral.py)) | DVC, MLflow, despliegue blue-green: [abajo](#lo-que-queda-como-plan) y [`docs/03`](docs/03_mlops_y_plan.md) |
| Plan a 6 meses (15) | — | Fases con compuerta (validación con Arducam → Basler), hardware con precios, [qué aporta IMACASA](#qué-necesita-aportar-imacasa), [riesgos](#riesgos-y-mitigación): [plan](#plan-a-6-meses), `docs/03` §6, reporte técnico §IX |
| Esquema en planta (10) | Interfaz de inspección en `/` (foto o cámara) | Mesa de cuatro puestos con dos cámaras por puesto: [esquema](#esquema-en-planta), reporte técnico Fig. 6, `docs/03` §4 |
| Datos para producción (10) | — | Tabla por defecto con OK, defecto, machetes físicos y split: [datos](#datos-para-producción), `docs/03` §7, reporte técnico §VIII |
| Integración PC08/PC10/PC12 (5) | Dashboard [`ui/`](ui) servido por la API: inspección real y las 3 estaciones (datos simulados) | Arquitectura: reporte técnico Fig. 7, `docs/03` §5 |

## Estructura

```
service/            servicio de inferencia (lo que corre en Docker)
  app.py              API FastAPI: endpoints, auth, logs
  superficie.py       vista superior: PatchCore + tipo por regla + quemada por color
  patchcore.py        extractor ResNet-18 (ONNX) y banco de memoria
  lateral.py          vista lateral: torcido en mm
  straightness.py     vista rectitud (modelo anterior del CP1)
  models/             modelos y configuración versionados (ONNX, banco, umbrales)
  samples/            imágenes para la prueba en vivo
  tests/              pruebas del contrato (pytest)
  Dockerfile          imagen de dos etapas: compila ui/ y corre la API
  docker-compose.yml  API + túnel ngrok
  iniciar.ps1/.sh     levanta todo; probar.ps1/.sh prueban cualquier URL
ui/                 dashboard en React (la API lo compila y lo sirve en /)
scripts/            datos, entrenamiento, evaluación y MLOps (01–18)
data/               etiquetas y métricas (las fotos originales no se suben)
docs/               reportes PDF, análisis, modelos, MLOps y guía del túnel
notebooks/          modelo base de rectitud, paso a paso
.github/workflows/  CI
```

## Cómo correrlo

### Servicio + túnel (lo que se usa en la presentación)

1. Copiar `service/.env.example` a `service/.env` y llenar `API_USER`, `API_PASS`, `NGROK_AUTHTOKEN` y `NGROK_URL` (el `.env` no se sube).
2. Desde la raíz del repo:

```powershell
powershell -ExecutionPolicy Bypass -File .\service\iniciar.ps1   # Windows
./service/iniciar.sh                                              # macOS / Linux
```

El script construye la imagen, levanta la API y el túnel, corre `probar` contra la URL pública y abre el dashboard. Paso a paso en [`docs/GUIA_TUNEL.md`](docs/GUIA_TUNEL.md).

### Solo la API (sin túnel)

La imagen se construye desde la **raíz**, porque también compila el dashboard:

```bash
docker build -f service/Dockerfile -t pc08-api .
docker run -d -p 8000:8000 -e API_USER=imacasa -e API_PASS=<clave> --name pc08 pc08-api
bash service/probar.sh http://localhost:8000 imacasa <clave>
```

### Sin Docker (desarrollo)

```bash
cd service
pip install -r requirements-dev.txt
ruff check . && pytest -q
API_USER=imacasa API_PASS=<clave> uvicorn app:app --port 8000
```

### MLOps desde la terminal

```bash
python scripts/16_monitoreo.py                                     # métricas por turno y alarmas (código 2 = reentrenar)
python scripts/17_compuerta_lateral.py --challenger nuevo.json     # champion vs. challenger en el conjunto fijo
python scripts/17_compuerta_lateral.py --challenger nuevo.json --promover
python scripts/17_compuerta_lateral.py --rollback
python scripts/18_evaluar_tipos.py                                 # matriz de confusión del tipo (modo c)
```

## Lo que queda como plan

Lo que no se pudo implementar queda definido aquí. Detalle en [`docs/03_mlops_y_plan.md`](docs/03_mlops_y_plan.md) y en el [reporte técnico](docs/Reporte_tecnico_PC08.pdf).

### Esquema en planta

Mesa de PC08 con cuatro puestos (las mismas divisiones en cruz de la mesa actual). Cada operario tiene su puesto de foto con una cámara superior (superficie) y una lateral a ras de la mesa (torcido en mm), luces, pantalla y pedal; una Jetson bajo la mesa analiza las fotos. El operario coloca la hoja, pisa el pedal y la pantalla le dice OK o DEFECTO, dónde y cuántos mm; si está torcida la corrige en la mordaza y repite la foto (queda la revisión antes y después de enderezar); si el sistema duda, calidad decide con galga.

![Un puesto visto de lado](docs/img/bosquejo_puesto.svg)

![Mesa de cuatro puestos](docs/img/bosquejo_mesa.svg)

### Despliegue sin tumbar el servicio

El CI ya construye la imagen, la prueba y la publica en GHCR con el hash del commit. Falta el despliegue automático al nodo de planta. Propuesta **blue-green**: levantar el contenedor nuevo en otro puerto, esperar a que `/health` responda, cambiar el destino del proxy o del túnel y apagar el viejo. **Rollback:** volver a levantar el tag anterior de GHCR.

### Versionado de datos y modelos

Hoy cada veredicto lleva `model_version` y la versión de datos, y queda en `service/logs/predicciones.jsonl` con su `request_id`; los modelos y umbrales viven versionados en `service/models/`. Falta:

- **DVC** para las fotos y las etiquetas de QA, con remoto en el servidor de planta. El hash de DVC pasa a ser la versión de datos.
- **MLflow** para registrar cada entrenamiento o recalibración (métricas, umbral, versión de datos, artefacto). La API carga el modelo marcado como `Production`.

No los implementamos porque todavía no hay un flujo de datos real: las fotos de la visita son pocas y fijas, y no llegan piezas nuevas.

### Reentrenamiento

Reentrenar aquí es barato. En la vista superior es reconstruir el banco de PatchCore con hojas buenas nuevas y recalibrar el umbral, sin entrenar la red. En la vista lateral es recalibrar la escala en mm con bloques patrón. El monitoreo y la compuerta ya corren como scripts (`16` y `17`); en planta se programan con cron en el servidor.

| | Propuesta |
|---|---|
| **Disparador** | Lo primero que ocurra: 200 piezas nuevas confirmadas por QA; modelo de machete nuevo o cambio de lote de acero; o drift (tasa de defecto, anomalía media, mm medios o confianza del turno fuera de ±3σ durante 3 turnos, o desacuerdo QA–modelo > 10 %). `scripts/16` revisa las tres |
| **Datos** | QA confirma o corrige en el dashboard (`POST /feedback`, implementado). Las piezas entran por ID de machete, todas sus fotos al mismo conjunto. El conjunto de prueba es fijo y no se toca |
| **Compuerta** | Champion/challenger: el modelo nuevo solo reemplaza al actual si detecta igual o más defectos en el conjunto fijo y la precisión no baja más de 2 puntos (`scripts/17` para la vista lateral). Vista lateral, además: error contra galga < 0.3 mm y %R&R < 10 % |
| **Rollback** | `scripts/17 --rollback`, o el tag anterior de la imagen en GHCR |
| **Monitoreo** | Por pieza: anomalía, mm, confianza, veredicto, tiempo, versión. Por turno: tasa de defecto, % en zona gris (confianza < 0.6) enviado a revisión manual, desacuerdo QA–modelo |

### Plan a 6 meses

| Mes | Fase | Compuerta |
|---|---|---|
| 1 | Diseño de la mesa, tolerancias por escrito, 30 machetes medidos con galga. **Validación con cámaras Arducam** (bajo costo) en un puesto de prueba con la Jetson | El modelo funciona con fotos del puesto |
| 2 | **Cámaras definitivas Basler**, fotos reales, calibración en mm, banco de PatchCore del puesto | Error vs. galga < 0.3 mm, %R&R < 10 % |
| 3 | Piloto en sombra: el sistema opina, QA decide | Desacuerdo < 10 % durante 2 semanas |
| 4 | Mesa completa de PC08 (4 puestos), modo asistido | Ninguna pieza torcida escapa en la auditoría |
| 5 | PC10 y PC12 con el mismo servicio; servidor de planta con DVC y MLflow | Cada estación pasa la compuerta del mes 2 |
| 6 | Producción, manual y capacitación | Firma de QA e IT |

**Hardware (USD, precios de lista):**

| Para qué | Equipo | Precio |
|---|---|---|
| Validar el modelo (meses 1–2) | 2 × Arducam de 12 MP para Jetson. La hoja está quieta, así que el obturador no global no afecta | 2 × 69.99 |
| Cámaras definitivas (por puesto) | 2 × Basler ace 2 de 5 MP, obturador global (la misma en las dos vistas) | 2 × 679 |
| Lentes (por puesto) | 2 × lente Basler de 8 o 12 mm | 2 × 136 |
| Computadora (una por mesa) | NVIDIA Jetson Orin Nano Super | 249 |
| **Puesto piloto** | cámaras, lentes, luces, pantalla, pedal, montaje, computadora y red | **2 500–3 800** |
| **PC08 completa** | cuatro puestos, computadora, red y mesa nueva | **9 600–15 200** |
| Servidor de planta (una vez) | PC con disco para fotos y registros | 800–1 500 |

Se valida con Arducam porque es barata y se conecta directo a la Jetson; se pasa a Basler para la línea porque da cable de red largo (la Arducam usa un cable plano de ~30 cm), carcasa contra polvo, disparo por pedal y garantía industrial. El modelo no depende de la cámara: el cambio solo pide recalibrar los mm y rehacer el banco de hojas buenas. Plan B si la medición no pasa en el mes 2: cámara lateral Basler de 12 MP (USD 2 130). Fuentes en el reporte técnico, Tabla X.

### Qué necesita aportar IMACASA

| Recurso | Cuándo |
|---|---|
| Acceso a PC08 y medir el puesto; tolerancias por escrito por modelo de machete | Mes 1 |
| 30 machetes medidos con galga y bloques patrón de 0.5, 1.0 y 1.5 mm | Mes 1 |
| Todo el rechazo de PC08 (≈ 175 piezas por modelo) y 40 machetes buenos por modelo | Meses 1–2 |
| Una persona de calidad (criterios, etiquetas, validación) | Meses 1–4 |
| Compra del equipo y fabricación de la mesa | Meses 1–4 |
| Punto de red, energía y una persona de sistemas | Mes 2 en adelante |
| Tiempo de operarios y calidad para capacitación | Meses 4–6 |

### Riesgos y mitigación

| Riesgo | Mitigación |
|---|---|
| La cámara no llega a medir 1 mm | Validar con Arducam y calibrar con bloques patrón en el mes 2, antes de comprar la mesa completa; plan B: lateral de 12 MP |
| Pocos defectos reales | PatchCore solo necesita piezas buenas; guardar y fotografiar todo el rechazo |
| Reflejos del acero | Luz difusa, polarizador, cubierta mate |
| Varios modelos de machete | Banco de piezas buenas por modelo; el operario elige el modelo |
| El modelo se degrada | Monitoreo por turno (`scripts/16`) y reentrenamiento con compuerta (`scripts/17`) |
| Los operarios no lo adoptan | Piloto en paralelo; calidad decide al inicio |
| Se cae la red | El análisis se hace en la Jetson de la estación |

### Datos para producción

Por modelo de machete: **40 machetes buenos** (8 fotos cada uno, unas 320 imágenes, banco compartido por los defectos de superficie) y **≈ 175 piezas de rechazo**: golpes 30, huellas 50, poros 40, mal pulido 30, ampollada/quemada 25. Torcido y ondulado no se entrenan: se validan con **30 machetes medidos con galga** × 3 capturas × 2 operarios. Enconchado, con galga. Split 70/15/15 **por machete**, no por foto. Tabla completa en el reporte técnico, Tabla VIII.

### Integración de PC08, PC10 y PC12

Cada estación corre el mismo servicio (misma imagen, mismo contrato, mismo CI) en su nodo edge, con su propio modelo. Un servidor de planta guarda inspecciones, imágenes, DVC y MLflow, y sirve el dashboard, que ya muestra las tres estaciones con datos simulados.

![Arquitectura de las tres estaciones](docs/img/arquitectura.svg)

## Reproducir los modelos

```bash
pip install -r requirements.txt

# vista lateral: recortar la franja hoja-mesa, etiquetar, validar la regla en mm, predecir
python scripts/07_recortar_franja_mesa.py "<ENDEREZADO/Entrenamiendo>" data/lateral/recortes
python scripts/08_etiquetar_lateral.py            # http://localhost:8765, teclas R / D / X
python scripts/09_entrenar_lateral.py             # -> service/models/lateral_v2.json + data/lateral/metricas.json
python scripts/10_predecir_lateral.py <foto o carpeta>

# vista superior: recortar hojas buenas, exportar el extractor, entrenar PatchCore, generar ejemplos
python scripts/13_recortar_hojas_superior.py "<ENDEREZADO/Proceso>" data/superior/recortes
python scripts/14_exportar_backbone.py            # solo si cambia el extractor (requiere torch)
python scripts/15_entrenar_patchcore.py data/superior/recortes   # -> patchcore_banco.npy + superficie_v2.json
python scripts/12_generar_samples_superficie.py "<carpeta con mesa_01..05>"
```

Las fotos originales de la visita no se suben (tienen la cara de los operarios). Inventario y recorte de pilas: `scripts/01` y `scripts/03`. Datasets públicos de defectos metálicos (NEU-DET, GC10-DET): `scripts/02`, con `kaggle.json` en `~/.kaggle/`.
