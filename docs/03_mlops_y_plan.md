# PC08 Enderezado — MLOps, implementación en planta y plan a 6 meses

Grupo Maíz · Reto IMACASA · Entrega final

Cada sección dice qué está **implementado** en este repo y qué queda como **plan**.

## 1. CI/CD

**Implementado** — [`.github/workflows/ci.yml`](../.github/workflows/ci.yml), en cada push y pull request:

1. `ruff` (linter) sobre `service/`.
2. `pytest`: 12 pruebas del contrato (`/health` 200 sin auth; `/info` 401/200; `/predict` 401 sin auth, campos y tipos del contrato, caja dentro de la imagen, OK y DEFECTO con los ejemplos; archivo no imagen → 400; `/docs` apagado; `/feedback`).
3. `docker build` de `service/` con el hash del commit en la versión.
4. Prueba de humo del contenedor: se levanta y se corre `service/probar.sh` contra él (los mismos checks que hará el profesor).
5. En `main`: publica la imagen en GHCR con tag = hash del commit y `latest`.

**Despliegue sin tumbar el servicio (plan):** blue-green en el nodo edge. Se levanta el contenedor nuevo en otro puerto, se espera a que `/health` responda, se cambia el destino del túnel o del proxy y se apaga el viejo. **Rollback:** volver a levantar el tag anterior de GHCR (cada versión queda guardada).

## 2. Versionado y reproducibilidad

**Implementado:**

- `/info` y cada respuesta de `/predict` llevan `model_version`; `/info` trae además la versión de datos y el umbral.
- Cada predicción se escribe en `service/logs/predicciones.jsonl` con `request_id`, archivo, veredicto, flecha, confianza, versión de modelo y de datos. Dado un veredicto, se sabe con qué modelo y qué datos salió.
- La imagen Docker lleva el hash del commit en `VERSION`.

**Plan:**

- **Datos con DVC:** `data/raw/` y las etiquetas de QA versionadas con DVC (remoto en el servidor de planta o en un bucket). El hash de DVC pasa a ser el valor de `DATOS`.
- **Modelos con MLflow:** cada entrenamiento o recalibración del umbral se registra con métricas, parámetros, versión de datos y el artefacto. La API carga el modelo marcado como `Production` en el registro.

## 3. Política de reentrenamiento (estudio)

En este demo, "reentrenar" significa dos cosas: **recalibrar el umbral** de flecha y, cuando haya etiquetas, **ajustar el modelo de segmentación**.

| Tema | Propuesta |
|---|---|
| **Disparador** | Lo primero que ocurra: 200 nuevas piezas confirmadas por QA; cambio de modelo de machete o de lote de acero; o drift (flecha media o confianza media del turno fuera de ±3σ de la línea base durante 3 turnos, o desacuerdo QA–modelo > 10 % en una semana) |
| **Datos** | QA confirma o corrige cada veredicto en la interfaz (`POST /feedback`, ya implementado): humano en el bucle. Las piezas nuevas entran a entrenamiento por **ID de machete**: todas sus fotos van al mismo conjunto, así no hay fuga. El conjunto de prueba es fijo y nunca se usa para entrenar |
| **Compuerta** | Champion/challenger: el modelo nuevo corre en sombra junto al de producción; solo lo reemplaza si mejora el recall de piezas torcidas sin bajar la precisión más de 2 puntos en el conjunto de prueba fijo |
| **Rollback** | Volver al tag anterior del registro de modelos o de la imagen en GHCR; un solo comando |
| **Monitoreo** | Por pieza: flecha, confianza, veredicto, tiempo, versión. Por turno: tasa de defecto, % de piezas en zona gris (confianza < 0.6) enviadas a revisión manual, desacuerdo QA–modelo. Una tasa de defecto que se dispara o un desacuerdo que crece indican que el modelo se degradó o que cambió el proceso |

Los números son propuestas iniciales para ajustar con datos del piloto.

## 4. Implementación en planta

**Cabina fija junto a la mesa de mármol de calidad de PC08** (la mesa ya existe y el operador ya revisa ahí).

```
            ┌──────────── Cabina opaca ────────────┐
            │  Cámara cenital (global shutter)     │──imagen──► Nodo edge (Docker /predict)
            │  Luz difusa (domo)   Contraluz lateral│                    │
  QA ──pone─►  Cuna con tope + patrón de calibración│                    ▼
            │  Cámara lateral a ras (perfil)        │          Pantalla: OK / DEFECTO
            └───────────────────────────────────────┘          + zona a re-enderezar
                                                                        │
                                                    QA confirma o corrige (1 toque)
                                                                        ▼
                                                    Servidor de planta: log + etiquetas
```

- **Quién:** el inspector de QA de PC08. **Dónde:** al final de la estación, antes de pasar la pieza a la siguiente.
- **Cómo se captura:** coloca la hoja en la cuna con tope; la cámara dispara al detectar la pieza o con un pedal.
- **Cómo se ve el veredicto:** pantalla a la altura de los ojos con el veredicto en grande y la zona a corregir (la interfaz de `/` del servicio es el prototipo).
- **Qué se hace con él:** OK → sigue; DEFECTO → vuelve a la prensa con la zona marcada; zona gris → revisión con galga.
- **Ergonomía:** entrada frontal sin tapa que levantar, cuna a la altura de la mesa, botones grandes aptos para guantes.

## 5. Integración de PC08, PC10 y PC12

Cada estación corre el **mismo servicio** (mismo contrato, misma imagen base, mismo CI) en su nodo edge, con su propio modelo. Todas envían su log de predicciones y confirmaciones a un **servidor de planta** que guarda imágenes y etiquetas (DVC), el registro de modelos (MLflow) y alimenta el dashboard de `ui/` (ya muestra las tres estaciones con datos simulados). Con un ID por pieza se sigue el mismo machete por las tres estaciones y se ve dónde apareció el defecto. La inferencia en edge permite que una estación siga funcionando si se cae la red.

## 6. Plan a 6 meses

| Mes | Fase | Entregable | Compuerta para pasar |
|---|---|---|---|
| 1 | Cabina y captura | Cabina instalada en PC08, protocolo de foto, 30 machetes medidos con galga | Fotos repetibles: mismo encuadre y luz |
| 2 | Modelo v1 | Medición en mm con calibración; umbral = tolerancia de IMACASA | Error vs. galga < 0.3 mm en 30 machetes × 3 capturas |
| 3 | Piloto en sombra | El sistema opina, QA decide; se registra el desacuerdo | Desacuerdo < 10 % durante 2 semanas |
| 4 | Piloto asistido | El sistema decide piezas claras; zona gris va a QA | Ninguna pieza torcida escapa en la auditoría |
| 5 | PC10 y PC12 | Mismo servicio con el modelo de cada estación | Cada estación pasa la compuerta del mes 2 |
| 6 | Producción y traspaso | Dashboard en vivo, reentrenamiento con compuerta, manual, capacitación | Firma de QA e IT de IMACASA |

### Hardware propuesto (por estación, rangos de referencia a cotizar)

| Componente | Propuesta | USD |
|---|---|---|
| Cámara cenital | Industrial global shutter 5–12 MP + lente 12–16 mm | 400–1 200 |
| Cámara lateral (perfil) | Igual o una de menor resolución | 300–900 |
| Iluminación | Domo o panel difuso + contraluz + barra rasante | 150–600 |
| Cómputo edge | Mini PC o NVIDIA Jetson Orin Nano | 500–1 500 |
| Cabina, cuna y patrón de calibración | Perfil de aluminio, paneles opacos | 200–500 |
| Pantalla para QA | Monitor o tablet industrial | 150–400 |
| **Total por estación** | | **≈ 1 700–5 100** |
| Servidor de planta (una vez) | PC con disco para imágenes y logs | 800–1 500 |

### Qué necesita aportar IMACASA

- Acceso a PC08 y un inspector de QA para el piloto.
- 30 machetes medidos con galga y las piezas de rechazo de PC08 (≈ 30 por tipo de defecto).
- La tolerancia de rectitud por escrito, por modelo de machete.
- Un punto de red, energía en la estación y un responsable de IT.

### Riesgos y mitigaciones

| Riesgo | Mitigación |
|---|---|
| Reflejos del acero pulido y del mármol | Luz difusa en domo, polarizador, fondo mate |
| Precisión de 1 mm difícil con cámara | Calibración px→mm, cámara lateral de perfil, estudio de repetibilidad antes del piloto |
| Pocas piezas torcidas reales para validar | Guardar y fotografiar todo el rechazo; curvas sintéticas solo para pruebas |
| Varios modelos de machete | Parámetros por modelo; el operador lo selecciona |
| Rechazo del operador | Piloto en sombra; QA decide al inicio; la pantalla muestra dónde corregir |

## 7. Datos para producción

La tabla por defecto, con OK, con defecto y split 70/15/15 por machete, está en [`01_diagnostico_y_viabilidad_PC08.md` §3](01_diagnostico_y_viabilidad_PC08.md). Para el punto que cubre este demo:

| Punto | Necesita | En machetes físicos | Split |
|---|---|---|---|
| Rectitud del lomo / torcido | No se entrena un clasificador. Validación: 30 machetes × 3 capturas = 90 capturas. Si hace falta ajustar la segmentación: ~50 contornos etiquetados | 30 medidos con galga (incluyendo piezas torcidas del rechazo) + ~15 para contornos | Por machete; la prueba fija no se toca |
