# PC08 Enderezado: modelos de vista superior y vista lateral

Grupo Maíz · Reto IMACASA · Entrega final

El servicio tiene dos modelos, uno por cada vista de la cámara, y un tercero anterior que se conserva. Se elige con `?vista=` en `/predict`.

| Vista | Qué detecta | Modo | Cómo se validó |
|---|---|---|---|
| `superior` (por defecto) | Los 8 puntos de PC08: torcido, ondulado del lomo, enconchado, golpes, huellas, poros, mal pulido, hoja ampollada/quemada | (c) tipo + ubicación | Hojas normales del proceso salen OK; cada defecto se probó con un ejemplo **sintético** |
| `lateral` | Hoja levantada sobre la mesa (torcido visto a ras) | (b) veredicto + ubicación | 136 fotos etiquetadas, validación dejando fuera un machete completo: **86 %** |
| `rectitud` | Flecha del lomo vista desde arriba (modelo anterior) | (b) | Ver `02_modelo_rectitud.md` |

## 1. Vista lateral: ¿la hoja asienta sobre la mesa?

**Idea.** Con la cámara a ras de la mesa, una hoja recta apoya en todo su largo y su borde inferior corre pegado al riel de la mesa. Si está doblada, se separa del riel y aparece una franja oscura, casi siempre hacia la punta.

**Pipeline** ([`service/lateral.py`](../service/lateral.py)):

1. **Recorte de la franja hoja-mesa.** Se busca el borde horizontal más fuerte entre el 55 % y el 75 % de la altura (el borde de la hoja contra el riel) y se recorta ±6.5 % de la altura alrededor. Así quedan fuera la pila de machetes del fondo, el operador y la estructura.
2. **Trazado.** Por columnas, se ubica el borde inferior de la hoja (zona brillante y sin color) y el borde superior del riel.
3. **Medición.** Se ajusta una recta robusta (RANSAC) al riel y se mide la separación hoja-riel a lo largo de la hoja.
4. **Rasgos.** Cuánto sube la separación en la punta respecto a la base de la hoja (3 rasgos).
5. **Clasificador.** Regresión logística, guardada como JSON ([`service/models/lateral_v1.json`](../service/models/lateral_v1.json)). Para inferir no hace falta scikit-learn.

**Datos.** 136 fotos de `ENDEREZADO/Entrenamiendo`, etiquetadas a mano con [`scripts/08_etiquetar_lateral.py`](../scripts/08_etiquetar_lateral.py): 43 rectas, 43 dobladas y 50 dudosas (las dudosas no se usan). Las fotos vienen en tandas de 10 tomas del mismo machete, lo que da 10 machetes con etiqueta.

**Validación honesta.** Leave-One-Group-Out: en cada vuelta se deja fuera **un machete completo**, así el modelo nunca ve el machete con el que se le evalúa. Detalle en [`data/lateral/metricas.json`](../data/lateral/metricas.json).

| | |
|---|---|
| Acierto | **86 %** (74/86) |
| Rectas marcadas como dobladas | 0 de 43 |
| Dobladas detectadas | 31 de 43 (72 %) |

**Por qué este enfoque.** Un clasificador directo sobre la imagen (perfiles de intensidad + regresión logística o random forest) quedó **cerca del 50 %** (azar) con la misma validación: aprendía el machete, no la curva. Medir la separación hoja-riel es lo que generaliza.

**Falla conocida.** El machete de las fotos 592–601 se levanta **en el medio**, no en la punta: son unos 2 px, lo mismo que el ruido de una hoja recta. Ni medir al doble de resolución ni un rasgo de "joroba central" lo resolvieron con 10 machetes. Hacen falta más hojas dobladas de ese tipo.

**Reproducir:**

```bash
python scripts/07_recortar_franja_mesa.py "<ENDEREZADO/Entrenamiendo>" data/lateral/recortes
python scripts/08_etiquetar_lateral.py          # herramienta local de etiquetado (R / D / X)
python scripts/09_entrenar_lateral.py           # validación + modelo final
python scripts/10_predecir_lateral.py <foto o carpeta>
```

## 2. Vista superior: los 8 puntos

No hay fotos etiquetadas por tipo de defecto, así que no se puede entrenar un clasificador por defecto. El modelo combina tres piezas:

1. **Segmentación aprendida de la hoja.** U2-Net preentrenada, la misma del modelo de rectitud.
2. **Medición del contorno:**
   - *Torcido:* flecha del lomo respecto a una recta, en % del largo.
   - *Ondulado del lomo:* ondas cortas del lomo, es decir, el residuo menos una curva suave.
3. **Detección de anomalías de superficie, sin etiquetas.** Se normaliza la iluminación dentro de la hoja y se buscan zonas que se salen de lo normal. Cada zona se clasifica por su física:

| Punto | Regla |
|---|---|
| Poros | Puntos pequeños y redondos, mucho más oscuros que el acero que los rodea |
| Golpes | Sombra y brillo pegados: una abolladura vista con luz de lado |
| Huellas | Marcas oscuras alargadas |
| Mal pulido | Zonas amplias con textura más áspera que la de una hoja bien pulida |
| Quemada | Zonas con color fuera del acero (tono café, amarillo o azul) |
| Enconchado | Se mide con galga o en la vista lateral; aquí queda `pendiente` |

**Calibración ("entrenamiento" de la normalidad).** [`scripts/11_calibrar_superficie.py`](../scripts/11_calibrar_superficie.py) pasa por las fotos de `ENDEREZADO/Proceso` y usa solo aquellas donde la hoja se segmentó con forma de hoja (5 de 64). Ahí aprende cómo se ve una hoja normal: oscuridad, aspereza, color y ondulación típicos. Cada umbral queda como la mediana de las hojas normales por un margen, y se guarda en [`service/models/superficie_v1.json`](../service/models/superficie_v1.json).

**Resultados:**

- Hojas reales del proceso (`machete_ok`, `machete_ok_2`, DSC00457, 459, 463, 464): salen **OK**.
- Cada defecto sintético (`service/samples/sup_*_sintetico.jpg`) dispara **su** detector. La única excepción es el ondulado, que además marca torcido, porque la onda sintética también desvía el lomo. Los genera [`scripts/12_generar_samples_superficie.py`](../scripts/12_generar_samples_superficie.py) sobre una hoja real.
- **No hay validación con defectos reales.** Los ejemplos de defecto son **sintéticos**, y así se declaran. Los umbrales son provisionales.

**Limitaciones:**

- La U2-Net falla con recortes muy alargados (más de 2.5:1), porque toma todo el cuadro como objeto. El modelo espera la **foto completa** de la hoja. Para recortes alargados usa una banda central como respaldo, que es menos confiable.
- Las fotos del proceso tienen reflejos, guantes y hojas encimadas: solo 5 de 64 sirvieron para la normalidad.
- No hay escala px→mm. Los valores están en % del largo, % de la hoja o número de marcas.

**Siguiente paso.** Con la cabina (luz controlada) y las confirmaciones de QA que ya se registran en `POST /feedback` (ahora acepta la lista de `defectos`), se reemplaza la detección de anomalías por un detector entrenado por tipo: YOLO o un modelo de segmentación con cajas etiquetadas.

## 3. Contrato de la API

```bash
# vista superior (por defecto): 8 puntos, modo c
curl -u imacasa:<clave> -F "file=@service/samples/sup_golpes_sintetico.jpg" https://<dominio>/predict
# vista lateral: foto a ras o franja ya recortada, modo b
curl -u imacasa:<clave> -F "file=@service/samples/lateral_doblado.jpg" "https://<dominio>/predict?vista=lateral"
```

Respuesta de la vista superior (resumida):

```json
{"verdict":"DEFECTO","confidence":0.95,"mode":"c",
 "detections":[{"bbox":[940,238,28,26],"score":0.95,"label":"golpes"}],
 "image_size":[1280,960],"inference_ms":315.4,
 "puntos":{"torcido":{"nombre":"Torcido","estado":"ok","valor":0.607,"unidad":"% del largo"},
           "golpes":{"nombre":"Golpes","estado":"defecto","valor":2,"unidad":"marcas"},
           "enconchado":{"nombre":"Enconchado","estado":"pendiente"}, "...": "..."},
 "vista":"superior","request_id":"…","model_version":"superficie-v0.1"}
```

`puntos` usa los mismos ids que el catálogo del dashboard (`ui/src/lib/catalogo.js`), así que el dashboard puede reemplazar el simulador por esta respuesta.
