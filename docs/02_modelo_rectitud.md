# PC08 Enderezado — Modelo de rectitud del demo

Grupo Maíz · Reto IMACASA · Entrega final

## 1. Alcance: modo (b), detección + localización

El servicio responde OK/DEFECTO y, si hay defecto, una caja sobre el tramo de la hoja que se aleja de la recta.

- **No (a):** con el método elegido la caja sale casi gratis, y le dice al operador **dónde** volver a enderezar.
- **No (c):** nombrar el tipo de defecto exige cajas etiquetadas por clase, y no tenemos fotos de piezas defectuosas (ver `01_diagnostico_y_viabilidad_PC08.md`).

El demo cubre un solo punto de PC08: la **rectitud del lomo vista en la foto**. El diagnóstico ya concluyó que la curvatura es un problema de medición, no de clasificación; el demo lleva esa idea a código.

## 2. Pipeline

```
foto ──► preproceso ──► segmentación de la hoja ──► medición del lomo ──► veredicto + caja ──► JSON
```

1. **Preproceso:** orientación EXIF, reducción a 1 280 px de lado mayor.
2. **Segmentación (la parte aprendida):** U2-Net preentrenada (paquete `rembg`) separa la hoja del fondo sin entrenar con nuestras fotos. Se conserva el componente conectado más grande.
3. **Medición (geometría):**
   - PCA de la máscara → eje largo de la hoja.
   - Se toman por tramos los dos bordes largos.
   - Se descarta el 10 % del lado de la espiga y el 25 % del lado de la punta, porque la punta es curva **por diseño** (se reconoce como el extremo más ancho).
   - A cada borde se le ajusta una recta; el **lomo** es el borde más recto.
   - **Flecha relativa = desviación máxima del lomo / largo de la hoja (%)**.
4. **Postproceso:** flecha > `UMBRAL_PCT` (1 % provisional) → DEFECTO. La caja encierra el tramo donde la desviación supera la mitad del máximo. La confianza es una sigmoide de la distancia al umbral.

Código: [`service/straightness.py`](../service/straightness.py). Tiempo: ~200–300 ms por foto en CPU.

**Por qué funciona aunque la foto esté en ángulo:** una proyección en perspectiva lleva rectas a rectas. Si el lomo es recto en la realidad, también lo es en la foto. Lo que no se obtiene sin una regla de escala en la foto es la flecha en **milímetros** (la norma de 1 mm).

## 3. Por qué este modelo y no otro

| Opción | Por qué la descartamos |
|---|---|
| Clasificador CNN recto/torcido | Necesita cientos de fotos etiquetadas; con ~15 útiles aprendería el fondo, no la curvatura |
| Detección de anomalías (PatchCore) | Compara parches locales; cada parche de una hoja doblada se ve normal: el defecto es de forma global |
| YOLO con clases (modo c) | Requiere cajas etiquetadas por clase; casi no hay fotos con defecto |
| Visión clásica pura (umbral) | El granito tiene textura fuerte: un umbral no separa la hoja del fondo. Por eso la segmentación es aprendida |

## 4. Resultados (honestos)

Datos: 64 fotos del proceso de Enderezado; solo ~15 muestran la hoja completa y **ninguna está etiquetada** como recta o torcida. Para probar el mecanismo se doblaron digitalmente 6 hojas reales con flecha conocida (1.5 % y 3 % del largo). Los casos DEFECTO del demo son **sintéticos**.

| | Fotos | Aciertos |
|---|---|---|
| Hoja real (esperado OK) | 6 | 4 |
| Curva sintética 1.5 % | 6 | 4 |
| Curva sintética 3 % | 6 | 6 |
| **Total** | 18 | **14** |

**Fallas y por qué:**

- **Hoja cortada por el borde (`caso_falla_encuadre.jpg`):** el eje largo sale mal y la flecha medida (~11 %) no tiene sentido. Causa: encuadre. Solución: cabina con tope que garantice la hoja completa.
- **Caso límite (DSC00458):** flecha ~1.07 %, justo sobre el umbral. Puede ser una hoja levemente torcida o un error de segmentación cerca del guante; sin etiqueta real no se sabe. Por eso QA confirma cada veredicto.
- **Curvas leves en fotos borrosas (DSC00463, 464):** el desenfoque ensancha el contorno y tapa una curva de 1.5 %. Causa: luz y enfoque no controlados.
- **Mesa con objetos:** la segmentación toma papeles, celulares o la mesa entera. Causa: la hoja no es el objeto principal → protocolo de captura con fondo uniforme.

**Límite importante:** el ruido de la medición en estas fotos es ~0.5–0.8 % del largo (≈ 3–4 mm en una hoja de 50 cm), muy por encima de la norma de 1 mm. Con estas fotos el demo **ilustra el mecanismo**; la precisión de 1 mm requiere la captura de la sección 4 del diagnóstico (perfil con contraluz y calibración px→mm).

## 5. Siguientes pasos del modelo

1. Capturar con el protocolo: cámara cenital fija, fondo uniforme, hoja completa, patrón de calibración → flecha en mm.
2. Fijar el umbral con la tolerancia real de IMACASA (1 mm) en vez de un porcentaje.
3. Si la segmentación sin entrenar falla en la cabina real: ajustar un modelo de segmentación ligero con ~50 contornos etiquetados.
4. Agregar la vista de perfil (rendija de luz bajo la hoja) para el torcido fuera del plano, como propone el diagnóstico.
5. Validar contra galgas: 30 machetes × 3 capturas (estudio de repetibilidad).

## 6. Reproducir

```bash
python scripts/06_reducir_fotos_proceso.py "<carpeta ENDEREZADO/Proceso>" data/raw/proceso
python scripts/04_linea_base_rectitud.py data/raw/proceso outputs DSC00457.jpg DSC00458.jpg DSC00459.jpg DSC00461.jpg DSC00463.jpg DSC00464.jpg
python scripts/05_generar_samples.py      # regenera service/samples/
jupyter notebook notebooks/01_modelo_base_rectitud.ipynb
```
