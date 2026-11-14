# PC08 Enderezado — Diagnóstico de fotos y viabilidad por defecto

Grupo Maíz · Reto IMACASA · Checkpoint 1

## 1. Diagnóstico de las fotos de la visita

| Lote | Archivos | Cámara | Resolución | Contenido | ¿Sirve para entrenar defectos? |
|---|---|---|---|---|---|
| Carpeta `Entrenamiendo` | 64 (DSC00553–DSC00634) | Sony DSC-HX200V | 4896×3672 | Vista frontal del operario en la prensa de enderezado; el machete aparece pequeño, en la mano o en movimiento; primer plano dominado por la mesa | No |
| Fotos de mesa de calidad | 4 | — | — | Machetes completos sobre mármol, con calibrador y hoja de control | Parcial: buena referencia de la vista superior, sin luz ni escala controladas |

Hallazgos:

- En las 64 fotos el machete ocupa una franja pequeña del cuadro y casi siempre tiene desenfoque de movimiento. No se puede etiquetar ningún defecto de la lista.
- Sirven como evidencia del proceso (cómo endereza el operario, dónde quedaría la cámara) para la sección de arquitectura y captura.
- Aparece la cara del operario: no subirlas a un repo público ni a la UI sin consentimiento.
- El reloj de la cámara marca 2012: hay que ajustarlo antes de la siguiente visita para que la fecha sirva como metadato.
- Recorte de las pilas (`scripts/03_recortar_pilas.py`): 3 pilas × 64 fotos = 192 recortes, ninguno borroso. 87 son casi idénticos a otro recorte de la misma pila; quedan 105 distintos.
- Los 105 recortes distintos no son 105 machetes: son las mismas 3 pilas vistas desde posiciones parecidas, con la mano del operario en distintos lugares. De cada pila solo se ve la cara de la hoja de arriba; del resto se ve el filo de la punta.
- Uso realista: ilustrar el estado de las piezas en PC08 en el reporte y la UI, y como ejemplo de por qué la captura tiene que ser pieza por pieza. No alcanzan para etiquetar los 8 defectos.
- El enunciado del checkpoint dice que en esta etapa modelos y datos se sustentan con bibliografía; el entrenamiento real queda para cuando haya fotos con el protocolo de la sección 4.

## 2. Tabla de viabilidad (requisito 4)

| Defecto | Qué se ve | Viabilidad | Tarea | Nº de imágenes estimado |
|---|---|---|---|---|
| **Torcido** | La hoja no asienta plana: arco a lo largo o giro helicoidal. Aquí aplica la norma de curvatura máx. 1 mm | Captura especial: vista de perfil a ras de la mesa de mármol, con contraluz, más calibración px→mm | Medición con visión clásica (segmentar la rendija de luz bajo la hoja y medir su altura máxima). OK/NOK por umbral. No requiere red neuronal | No se entrena. Validación: 30 machetes medidos también con galgas o reloj comparador, 3 capturas c/u = 90 capturas (estudio de repetibilidad) |
| **Ondulado del lomo** | El lomo tiene ondas en vez de una línea suave | Captura especial: perfil del lomo con contraluz y escala | Medición: extraer el borde, ajustar una curva suave y medir el residuo pico a pico | No se entrena. Se valida con los mismos 30 machetes |
| **Enconchado** | La hoja se comba de lado a lado, como concha | Se queda con instrumento en la fase 1: desde el perfil lateral se confunde con torcido. Fase 2: línea láser transversal | Medición (fase 2) | — |
| **Golpes** | Abolladuras del martillo; cambian el relieve, no el color | Captura especial: iluminación rasante | Detección de anomalías + detección de objetos | Ver sección 3 |
| **Huellas** | Marcas del martillo o del yunque | Captura especial: iluminación rasante | Detección de objetos | Ver sección 3 |
| **Poros** | Huecos pequeños en la superficie | CV 2D con buena resolución y luz difusa | Detección de objetos pequeños | Ver sección 3 |
| **Mal pulido** | Zonas opacas, rayas, acabado irregular | CV 2D con luz difusa | Detección de anomalías / clasificación por parches de textura | Ver sección 3 |
| **Hoja ampollada / quemada** | Quemada: coloración por calor. Ampollada: burbujas en relieve | Quemada: CV 2D a color. Ampollada: iluminación rasante | Segmentación por color + detección | Ver sección 3 |

Conclusión: la curvatura, que es el dolor principal, es un problema de **medición**, no de clasificación. Ningún dataset público lo resuelve; se resuelve con una buena captura de perfil y calibración.

## 3. Cantidad de imágenes para los defectos de superficie

Estrategia en dos niveles:

1. **Detección de anomalías** (entrena solo con machetes buenos): marca "algo raro aquí" aunque haya pocos ejemplos de defectos.
2. **Detector de tipo de defecto**, ajustado sobre un modelo preentrenado en defectos metálicos (NEU-DET, GC10-DET), para nombrar el defecto en la UI.

| Grupo | Objetivo | Cómo se llega |
|---|---|---|
| Machetes OK | ~300 recortes por cara | La hoja se fotografía en 4 recortes por cara × 2 caras = 8 imágenes por machete → ~40 machetes buenos por modelo de machete |
| Cada clase de defecto (5 clases) | ~150 instancias etiquetadas | Pedir a IMACASA las piezas de rechazo de PC08. ~30 piezas por clase × 5 imágenes (2 caras, recortes, 2 ángulos de luz) |
| Aumentación | ×3 efectivo | Volteo horizontal, rotación ±5°, brillo/contraste, ruido leve. Sin cambios de color en "quemada" |
| División | 70 / 15 / 15 | Por **machete**, no por foto: todas las fotos de una pieza van al mismo conjunto para no inflar métricas |

Total aproximado por modelo de machete: 40 machetes OK (320 recortes) + 150 piezas de rechazo (750 imágenes) ≈ 1 070 imágenes antes de aumentar. El desbalance real (pocos defectos) se cubre con el banco de rechazos y con el nivel de anomalías.

## 4. Protocolo de captura (borrador)

- **Fondo:** mesa de mármol de calidad (ya existe en planta) o lámina mate negra para la vista superior.
- **Vista superior:** cámara perpendicular, luz difusa (domo o dos paneles con difusor). Escala impresa (patrón de calibración) en el borde de la mesa en cada foto.
- **Iluminación rasante:** barra LED a ~10–15° de la superficie, una toma desde cada lado.
- **Vista de perfil (torcido y lomo):** machete apoyado en el mármol, cámara a la altura de la mesa mirando a lo largo de la hoja, panel de luz detrás. La rendija de luz bajo la hoja es la curvatura.
- **Identificación:** cada machete con un ID (cinta o etiqueta) que se anota en `etiquetas.csv` (`machete_id`).
- **Metadatos:** ajustar el reloj de la cámara; anotar modelo de machete, cara (A/B) y tipo de toma.

## 5. Datasets públicos para transferencia

| Dataset | Contenido | Para qué lo usamos | Límite |
|---|---|---|---|
| NEU-DET (Kaggle `kaustubhdikshit/neu-surface-defect-database`) | 1 800 imágenes 200×200, 6 clases de defectos en acero laminado, con cajas | Preentrenar el detector de golpes, huellas, poros, rayas | Acero plano en escala de grises, no acero pulido |
| GC10-DET (Kaggle `alex000kim/gc10det`) | ~2 300 imágenes, 10 clases de defectos metálicos reales, con cajas | Igual que NEU, más variedad (picaduras, manchas, pliegues) | Superficies de lámina, otro brillo |
| MVTec AD (mvtec.com) | 5 354 imágenes, 15 categorías, buenas vs. con anomalía | Referencia y comparación de métodos de anomalías | Licencia no comercial; no tiene machetes |

Ninguno contiene machetes ni curvatura. Sirven para que el modelo arranque sabiendo qué es un defecto metálico; el ajuste final necesita fotos propias.
