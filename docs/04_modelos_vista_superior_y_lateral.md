# PC08 Enderezado: modelos de vista superior y vista lateral

Grupo Maíz · Reto IMACASA · Entrega final

Esta versión sigue lo que prometimos en el **Checkpoint 1** (CP1, §3 y §4). Cada vista de cámara tiene su modelo, y se elige con `?vista=` en `/predict`.

| Punto de PC08 | Qué dice el CP1 | Qué hace el servicio | Vista |
|---|---|---|---|
| Golpes, huellas, poros, mal pulido | PatchCore: preentrenado, aprende solo con piezas buenas, mapa de anomalía | PatchCore (ResNet-18 ImageNet) + tipo sugerido por forma y brillo | `superior` |
| Hoja ampollada/quemada | Anomalías y segmentación por color | Segmentación por color (Lab) | `superior` |
| Torcido | Medición en mm en el contorno lateral, sin entrenamiento, límite 1 mm | Separación hoja-mesa en mm contra 1.0 mm | `lateral` |
| Ondulado del lomo | Medición del borde lateral contra una curva suave | Se mide, pero se reporta **no medible** con esta captura (ver §2) | `lateral` |
| Enconchado | Instrumento (galga), registro manual | `pendiente`, se registra en la UI | — |

La vista `rectitud` (flecha del lomo vista desde arriba, `docs/02`) se conserva como modelo anterior. Es la que usa hoy la pantalla *Inspeccionar* del dashboard.

## 1. Vista superior: PatchCore sobre el recorte de la hoja

**Entrada.** Un **recorte de solo la hoja**, en horizontal: el mismo formato que usa el dashboard (`service/samples/sup_mesa_0N.jpg`). Si llega una foto completa (proporción menor a 2.5:1), la API responde 422 y pide el recorte. Con la foto completa entran gente, papeles y otras hojas, y el modelo se confunde.

**Datos de entrenamiento.** Las fotos de `ENDEREZADO/Proceso` tienen pocas hojas vistas desde arriba y limpias. Se marcaron a mano **9 hojas en 6 fotos** ([`data/superior/cuadros.csv`](../data/superior/cuadros.csv)). [`scripts/13`](../scripts/13_recortar_hojas_superior.py) las endereza con una transformación de perspectiva y las deja en el formato del dashboard. Se descartaron las hojas tapadas, borrosas o muy en perspectiva. Todas se toman como **buenas**: no hay rechazos etiquetados.

**Modelo** ([`service/patchcore.py`](../service/patchcore.py), [`service/superficie.py`](../service/superficie.py)):

1. **Extractor preentrenado.** ResNet-18 de ImageNet, sin reentrenar. De `layer2` y `layer3` sale un descriptor por parche, con promedio 3×3 de contexto, como en el artículo de PatchCore. Se exporta una vez a ONNX ([`scripts/14`](../scripts/14_exportar_backbone.py), 11 MB), así Docker no necesita PyTorch.
2. **Banco de memoria.** Parches de las 9 hojas buenas y de su versión espejada, reducidos a 2 500 con muestreo *coreset* greedy ([`scripts/15`](../scripts/15_entrenar_patchcore.py)).
3. **Mapa de anomalía.** Distancia de cada parche a su vecino más cercano en el banco, con suavizado gaussiano. La imagen se trabaja a 320 px de alto, cerca de la resolución nativa del recorte: un poro mide pocos píxeles (CP1 §4, "sin reducir resolución").
4. **Decisión.** Hay defecto si el pico del mapa supera el umbral. La zona se extiende hasta el 80 % del umbral. Se ignora una franja del 10 % arriba y abajo, donde está el borde de la mesa.
5. **Tipo sugerido (fase 1).** Cada zona recibe un tipo por su física: amplia → *mal pulido*; sombra con brillo pegado → *golpe*; marca oscura alargada → *huella*; punto oscuro compacto → *poro*. Ponerle nombre con un detector entrenado (YOLO11n) es la **fase 2** del CP1, cuando haya rechazos confirmados por QA (`POST /feedback` ya los guarda).
6. **Quemada.** La red es poco sensible al color, así que la coloración por calor se busca aparte. Se marca lo que se aleja más de 18 unidades del tono típico del recorte (Lab a\*b\*), si cubre más del 2 % del recorte.

**Por qué ResNet-18 y no WideResNet-50 (la del CP1).** Las dos funcionan igual en PatchCore. La WRN-50 pesa más de 250 MB y obliga a meter PyTorch en la imagen. La ResNet-18 pesa 11 MB, corre con el `onnxruntime` que ya estaba y tarda unos 0.3 s por recorte en CPU. El CP1 ya preveía cambiar a un modelo más liviano si el ciclo de la estación lo pedía.

**Validación** (dejando fuera **una foto completa** a la vez: hojas de la misma foto nunca quedan repartidas entre banco y prueba). Detalle en [`service/models/superficie_v2.json`](../service/models/superficie_v2.json).

| | Resultado |
|---|---|
| Hojas buenas con veredicto OK | **9/9** (el umbral, 3.31, es el máximo de las buenas + 3 %) |
| Poros sintéticos detectados (tipo correcto) | 9/9 (9/9) |
| Golpes sintéticos | 9/9 (9/9) |
| Huellas sintéticas | 8/9 (8/9) |
| Quemada sintética | 9/9 (9/9) |
| Mal pulido sintético | 8/9 (8/9) |

**Con los 5 recortes del dashboard** (no se usaron para entrenar, pero salen de las mismas fotos de Proceso):

- 4 de 5 dan OK.
- `sup_mesa_04` da DEFECTO: el modelo marca la **cinta métrica** que se cuela en el recorte. Es correcto que la marque, porque nunca vio una en las hojas buenas. Por eso el recorte debe traer solo la hoja.
- Al inyectar defectos sintéticos en los 4 recortes buenos (6 posiciones cada uno, 24 casos por defecto; [`scripts/18`](../scripts/18_evaluar_tipos.py) → [`data/superior/confusion_tipos.json`](../data/superior/confusion_tipos.json)):

| Defecto dibujado | Detectados | Tipo correcto | Confusiones |
|---|---|---|---|
| Poros | 22/24 | 21/22 | 1 como huella |
| Golpes | 24/24 | 23/24 | 1 como poro |
| Huellas | **6/24** | 4/6 | 1 como golpe, 1 como poro |
| Quemada | 15/24 | 15/15 | — |
| Mal pulido | 20/24 | 20/20 | — |

  El tipo sale bien en **83 de 87** detecciones (95 %). Las confusiones quedan entre golpe, poro y huella, las tres "marcas oscuras" (clase ambigua). Las **huellas** son el punto más débil: una línea oscura y recta se parece al borde de la hoja, y el CP1 ya pedía luz rasante para huellas. El resultado es optimista: las reglas del tipo y los defectos sintéticos los diseñó el mismo equipo.

**Lo que esto NO prueba.**
- Los defectos son **sintéticos**: no hay fotos reales de piezas con golpes, poros, etc.
- 9 hojas buenas son pocas; el CP1 pide 160 machetes.
- El umbral se fija con esas mismas 9 hojas.
- Los ejemplos `sup_*_sintetico.jpg` de la demo son casos que el modelo marca: la tasa real es la de la tabla.

## 2. Vista lateral: torcido en mm

**Idea (CP1 §3.1).** Con la cámara a ras de la mesa, una hoja recta apoya en todo su largo. Si está torcida, aparece luz entre la hoja y la mesa. Se mide esa separación, se pasa a milímetros y se compara contra el límite. **No hay entrenamiento.**

**Pipeline** ([`service/lateral.py`](../service/lateral.py)):

1. Recorte de la franja hoja-mesa: el borde horizontal más fuerte entre el 55 % y el 75 % de la altura, ±6.5 %. Quedan fuera la pila del fondo y el operador.
2. Por columnas, se traza el borde inferior de la hoja y el borde del riel. Al riel se le ajusta una recta robusta (RANSAC).
3. **Levantamiento** = percentil 95 de la separación hoja-riel, menos la separación típica de la base de la hoja. Con el p95 entra también una hoja que se levanta **en el medio**.
4. **mm.** La foto no trae patrón de calibración, así que la escala es **estimada**: la hoja visible (~1140 px a 1224 de ancho) se toma como 22 in (559 mm), unos 0.49 mm/px. En planta se calibra con bloques patrón de 0.5, 1.0 y 1.5 mm (CP1 §4.1); basta con cambiar `mm_por_px` en [`lateral_v2.json`](../service/models/lateral_v2.json).
5. **Torcido** si el levantamiento es mayor a **1.0 mm**.

**Validación** con las 86 fotos etiquetadas a mano (43 rectas, 43 torcidas, 10 machetes; [`data/lateral/metricas.json`](../data/lateral/metricas.json)). Hay 50 fotos más marcadas como dudosas que no entran.

| | |
|---|---|
| Acierto | **86/86** |
| Rectas | se levantan como máximo 0.92 mm |
| Torcidas | se levantan desde 1.41 mm |
| Si la escala real es 10 % / 20 % mayor | 96.5 % / 90.7 % |

La versión anterior (regresión logística en píxeles) daba 86 % y fallaba con el machete que se dobla en el medio (tanda 592). Ahora ese machete sale bien.

**Advertencias honestas:**
- La escala es supuesta.
- El rasgo (p95) se eligió mirando estas mismas fotos.
- Las etiquetas son visuales, no medidas con galga.
- Antes de usarlo en planta falta el estudio del CP1 §4: 30 piezas medidas con galga, 2 operarios, %R&R < 10 %.

**Ondulado del lomo.** Se calcula: residuo del borde contra una curva suave, de p5 a p95. Pero en hojas **rectas** el trazo ya tiene ruido de 0.6 a 6.7 mm, muy por encima del límite de 0.5 mm. A 0.49 mm/px y sin contraluz no se puede medir de forma confiable, así que la API lo devuelve como `no_medible`, con el valor como referencia. Con la captura del CP1 (contraluz, 0.19 mm/px) sí entra.

**Reproducir:**

```bash
python scripts/07_recortar_franja_mesa.py "<ENDEREZADO/Entrenamiendo>" data/lateral/recortes
python scripts/08_etiquetar_lateral.py      # herramienta local de etiquetado (R / D / X)
python scripts/09_entrenar_lateral.py       # valida la regla en mm -> lateral_v2.json + metricas.json
python scripts/10_predecir_lateral.py <foto o carpeta>
```

## 3. Contrato de la API

```bash
# vista superior (por defecto): recorte de solo la hoja, modo c
curl -u imacasa:<clave> -F "file=@service/samples/sup_golpes_sintetico.jpg" https://<dominio>/predict
# vista lateral: foto a ras o franja ya recortada, modo b
curl -u imacasa:<clave> -F "file=@service/samples/lateral_doblado.jpg" "https://<dominio>/predict?vista=lateral"
```

Vista superior (resumida):

```json
{"verdict":"DEFECTO","confidence":0.93,"mode":"c",
 "detections":[{"bbox":[1000,81,36,34],"score":0.93,"label":"golpes"}],
 "image_size":[2020,200],"inference_ms":310.2,"anomalia_max":3.70,"umbral_anomalia":3.31,
 "puntos":{"golpes":{"nombre":"Golpes","estado":"defecto","valor":1,"unidad":"zonas","metodo":"PatchCore (anomalía) + tipo sugerido"},
           "torcido":{"nombre":"Torcido","estado":"pendiente","nota":"se mide en la vista lateral (?vista=lateral), en mm"},
           "enconchado":{"nombre":"Enconchado","estado":"pendiente","nota":"se mide con galga y se registra en la UI"}, "...": "..."},
 "vista":"superior","request_id":"…","model_version":"superficie-patchcore-v0.2"}
```

Vista lateral (resumida):

```json
{"verdict":"DEFECTO","confidence":1.0,"mode":"b","detections":[{"bbox":[1290,0,1110,254],"score":1.0}],
 "puntos":{"torcido":{"estado":"defecto","valor":5.36,"unidad":"mm","limite":1.0},
           "ondulado":{"estado":"no_medible","valor":5.1,"unidad":"mm","limite":0.5}},
 "vista":"lateral","model_version":"lateral-mm-v2"}
```

`puntos` usa los mismos ids que el catálogo del dashboard (`ui/src/lib/catalogo.js`). Para la ficha completa de una pieza, el dashboard junta la respuesta de la vista superior (superficie) con la de la vista lateral (torcido y ondulado), y agrega el enconchado que registra el operario.

**Reproducir la vista superior:**

```bash
python scripts/13_recortar_hojas_superior.py "<ENDEREZADO/Proceso>" data/superior/recortes
python scripts/14_exportar_backbone.py          # solo si cambia el extractor (requiere torch)
python scripts/15_entrenar_patchcore.py data/superior/recortes
python scripts/12_generar_samples_superficie.py "<carpeta con mesa_01..05>"
```
