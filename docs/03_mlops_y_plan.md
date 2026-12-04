# PC08 Enderezado — MLOps, implementación en planta y plan a 6 meses

Grupo Maíz · Reto IMACASA · Entrega final

Cada sección dice qué está **implementado** en este repo y qué queda como **plan**. El reporte técnico ([`Reporte_tecnico_PC08.pdf`](Reporte_tecnico_PC08.pdf)) desarrolla lo mismo con figuras.

## 1. CI/CD

**Implementado** — [`.github/workflows/ci.yml`](../.github/workflows/ci.yml), en cada push y pull request:

1. `ruff` (linter) sobre `service/`.
2. `pytest`: 26 pruebas (`/health` 200 sin auth; `/info` 401/200; `/predict` 401 sin auth; campos y tipos del contrato; caja dentro de la imagen; OK y DEFECTO de cada ejemplo de la vista superior y lateral; 422 con foto completa en la vista superior; 400 con archivo no imagen; `/feedback`; dashboard y assets protegidos; `/docs` apagado).
3. Compuerta del modelo lateral: [`scripts/17`](../scripts/17_compuerta_lateral.py) `--minimos` comprueba que el modelo en producción cumple accuracy y recall ≥ 0.95 en el conjunto de prueba fijo; si un cambio de calibración lo empeora, el CI falla.
4. `docker build` desde la raíz (compila el dashboard y la API) con el hash del commit en la versión.
5. Prueba de humo del contenedor: se levanta y se corre `service/probar.sh` contra él (los mismos checks que hará el profesor).
6. En `main`: publica la imagen en GHCR con tag = hash del commit y `latest`.

**Despliegue sin tumbar el servicio (plan):** blue-green en el nodo edge. Se levanta el contenedor nuevo en otro puerto, se espera a que `/health` responda, se cambia el destino del túnel o del proxy y se apaga el viejo. **Rollback:** volver a levantar el tag anterior de GHCR (cada versión queda guardada).

## 2. Versionado y reproducibilidad

**Implementado:**

- `/info` y cada respuesta de `/predict` llevan `model_version`; `/info` trae además la versión de datos y la validación de cada modelo.
- Cada predicción se escribe en `service/logs/predicciones.jsonl` con `request_id`, archivo, vista, veredicto, confianza, versión de modelo y de datos. Las confirmaciones de QA (`/feedback`) van a su propio log. Dado un veredicto, se sabe con qué modelo y qué datos salió.
- La imagen Docker lleva el hash del commit en `VERSION`.

**Plan:**

- **Datos con DVC:** fotos y etiquetas de QA versionadas con DVC (remoto en el servidor de planta). El hash de DVC pasa a ser el valor de `DATOS`.
- **Modelos con MLflow:** cada entrenamiento o recalibración se registra con métricas, parámetros, umbral, versión de datos y el artefacto. La API carga el modelo marcado como `Production`.

No se implementaron porque todavía no hay flujo de datos: las fotos de la visita son pocas y fijas.

## 3. Política de reentrenamiento (estudio)

Reentrenar es barato en este sistema:

- **Vista superior:** reconstruir el banco de PatchCore con hojas buenas nuevas ([`scripts/15`](../scripts/15_entrenar_patchcore.py)) y recalibrar el umbral. No se entrena la red.
- **Vista lateral:** recalibrar `mm_por_px` y el límite con bloques patrón ([`service/models/lateral_v2.json`](../service/models/lateral_v2.json)).
- **Fase 2:** el detector supervisado que nombra el defecto (YOLO11n) sí se entrena, con los rechazos confirmados por QA.

| Tema | Propuesta |
|---|---|
| **Disparador** | Lo primero que ocurra: 200 nuevas piezas confirmadas por QA; cambio de modelo de machete o de lote de acero; o drift (anomalía media, mm medios o confianza media del turno fuera de ±3σ de la línea base durante 3 turnos, o desacuerdo QA–modelo > 10 % en una semana) |
| **Datos** | QA confirma o corrige cada veredicto en la interfaz (`POST /feedback`, ya implementado): humano en el bucle. Las piezas nuevas entran a entrenamiento por **ID de machete**: todas sus fotos van al mismo conjunto, así no hay fuga. El conjunto de prueba es fijo y nunca se usa para entrenar |
| **Compuerta** | Champion/challenger: el modelo nuevo corre en sombra junto al de producción; solo lo reemplaza si en el conjunto fijo detecta igual o más defectos y la precisión no baja más de 2 puntos. Vista lateral, además: error vs. galga < 0.3 mm y %R&R < 10 % |
| **Rollback** | Volver al tag anterior del registro de modelos o de la imagen en GHCR; un solo comando |
| **Monitoreo** | Por pieza: anomalía, mm, confianza, veredicto, tiempo, versión. Por turno: tasa de defecto, % de piezas en zona gris (confianza < 0.6) enviadas a revisión manual, desacuerdo QA–modelo. Una tasa de defecto que se dispara o un desacuerdo que crece indican que el modelo se degradó o que cambió el proceso |

**Implementado (mínimo):**

- [`scripts/16_monitoreo.py`](../scripts/16_monitoreo.py) lee los logs del servicio y calcula por turno y vista: piezas, tasa de defecto, confianza media, % en zona gris, anomalía media, mm medios, latencia p95 y desacuerdo QA–modelo. Revisa los tres disparadores (drift ±3σ durante 3 turnos, desacuerdo > 10 %, 200 confirmaciones desde el último entrenamiento) y termina con código 2 si hay que reentrenar. En planta se programa con cron.
- [`scripts/17_compuerta_lateral.py`](../scripts/17_compuerta_lateral.py) compara champion y challenger del modelo lateral en el conjunto fijo (`data/lateral/rasgos.csv`, 86 fotos), acepta o rechaza con la regla de arriba, promueve guardando la versión anterior en `service/models/historial/` y hace rollback con `--rollback`. Ejemplo: una recalibración con la escala 10 % mayor baja la precisión a 0.935 y la compuerta la rechaza.
- [`scripts/18_evaluar_tipos.py`](../scripts/18_evaluar_tipos.py) mide el tipo de defecto de la vista superior (matriz de confusión).

Los números son propuestas iniciales para ajustar con datos del piloto.

## 4. Implementación en planta

**Mesa de cuatro puestos en PC08**, con la misma forma de la mesa actual (divisiones en cruz). Cada operario tiene su puesto con área de lote y área de captura, así nadie espera a que otro libere la cámara. Se descartó una cabina única de QA al final de la estación: revisa después de enderezar pero no antes, y sería un cuello de botella para cuatro operarios.

```
   Vista en planta (un puesto de los cuatro)          Elevación de un puesto

   Operario ── pedal                                  viga fija ── cámara superior
      │                                                         (difusor)
   ┌──▼──────────────────────────┐                     ╲        │        ╱  pantalla
   │ [contraluz] hoja [cám. lat] │ ← zona de captura    ╲       │       ╱   OK/DEFECTO
   │ ═══ lote del operario ═══   │                       ╲  luz rasante ╱
   │        [pantalla]           │                ──[cám. lat]══ hoja ══[contraluz]──
   └─────────────┬───────────────┘                         mesa     nodo edge
       mordaza   │  nodo edge (centro de la mesa)
```

El bosquejo con figura está en el reporte técnico (Fig. 6).

- **Quién:** el operario de enderezado. **Dónde:** en su puesto de la mesa.
- **Cámaras:** dos por puesto, fijas (8 en la mesa). Superior en una viga, con luz difusa y rasante, para las caras de la hoja (4 tomas por cara). Lateral a ras de la mesa con contraluz enfrente, para el torcido y el ondulado.
- **Cómo se captura:** el operario coloca la hoja y pisa un pedal (o botón).
- **Cómo se ve el veredicto:** pantalla a la altura de los ojos con OK/DEFECTO, la zona marcada y los mm (la interfaz de `/` del servicio es el prototipo).
- **Qué se hace con él:** torcida → mordaza, corrige el tramo marcado y vuelve a capturar (queda la inspección antes y después); OK → sigue; defecto de superficie que no se corrige enderezando → se aparta para calidad; zona gris → galga. El enconchado se mide con galga y se registra en la pantalla.
- **Ergonomía y entorno:** botones grandes aptos para guantes, cubierta mate no blanca, nivelado de la mesa, cableado ordenado, cámaras protegidas del polvo. Medidas finales con levantamiento en planta.
- **Registro:** cada captura lleva ID de pieza, puesto, operario, hora y versiones.

## 5. Integración de PC08, PC10 y PC12

Cada estación corre el **mismo servicio** (mismo contrato, misma imagen base, mismo CI) en su nodo edge, con su propio modelo. Todas envían su log de predicciones y confirmaciones a un **servidor de planta** que guarda inspecciones (PostgreSQL), imágenes y etiquetas (almacén de objetos + DVC), el registro de modelos (MLflow) y sirve el dashboard de `ui/` (ya muestra las tres estaciones con datos simulados). Con un ID por pieza se sigue el mismo machete por las tres estaciones. La inferencia en edge permite que una estación siga funcionando si se cae la red.

## 6. Plan a 6 meses

| Mes | Fase | Entregable | Compuerta para pasar |
|---|---|---|---|
| 1 | Diseño y validación con Arducam | Levantamiento de PC08, diseño de la mesa, tolerancias por escrito, 30 machetes medidos con galga; puesto de prueba con 2 cámaras Arducam en la Jetson para validar el modelo | Diseño revisado con operarios; el modelo funciona con fotos del puesto |
| 2 | Cámaras definitivas y modelo v1 | Cámaras Basler instaladas, fotos reales de OK y rechazo, calibración en mm con bloques patrón, banco de PatchCore del puesto | Error vs. galga < 0.3 mm; %R&R < 10 % |
| 3 | Piloto en sombra | El sistema opina, QA decide; se registra el desacuerdo | Desacuerdo < 10 % durante 2 semanas |
| 4 | Mesa completa, asistida | Cuatro puestos; el sistema decide piezas claras, zona gris va a QA | Ninguna pieza torcida escapa en la auditoría |
| 5 | PC10, PC12 y servidor | Mismo servicio con el modelo de cada estación; DVC, MLflow y dashboard en vivo; primer reentrenamiento con compuerta | Cada estación pasa la compuerta del mes 2 |
| 6 | Producción y traspaso | Manual, capacitación, documentación | Firma de QA e IT de IMACASA |

### Hardware propuesto (USD)

**Validación primero con Arducam** (sugerencia del docente): dos Arducam de 12 MP conectadas directo a la Jetson permiten validar el modelo con fotos reales del puesto por menos de USD 400 con la Jetson. La hoja está quieta al tomar la foto, así que el obturador no global no afecta. Después se pasa a Basler para la línea: cable de red largo (la Arducam usa un cable plano de ~30 cm), carcasa contra polvo, disparo por pedal y garantía industrial. El modelo no depende de la cámara; el cambio pide recalibrar los mm y rehacer el banco de hojas buenas.

**Una sola cámara para las dos vistas:** Basler ace 2 de 5 MP, con obturador global. Su software (pylon) corre en Linux ARM, el sistema de la Jetson; se compra con garantía a distribuidores Basler; y con el mismo modelo en las dos vistas basta un solo repuesto. Con unos 2 450 px sobre 60 cm de hoja, 1 px ≈ 0.25 mm y el límite de 1 mm son ~4 px; con luz de fondo y detección de borde subpíxel alcanza, y se comprueba contra la galga en el mes 2. **Plan B:** si no pasa, la cámara lateral se cambia por una Basler de 12 MP (USD 2 130 de lista; 1 451 más por puesto).

Precios de lista en USD, sin flete ni impuestos de importación, consultados el 3 de diciembre de 2026.

| Componente | Modelo de referencia | USD |
|---|---|---|
| 2 cámaras de validación (meses 1–2, un puesto) | Arducam de 12 MP para Jetson | 2 × 69.99 |
| 2 cámaras definitivas por puesto | Basler ace 2 de 5 MP | 2 × 679 |
| 2 lentes por puesto | Lente Basler de 8 o 12 mm | 2 × 136 |
| Luces, pantalla, pedal, montaje | Estimación a cotizar localmente | 530–1 680 |
| Computadora local (una por mesa) | NVIDIA Jetson Orin Nano Super | 249 |
| Switch PoE + cableado / mesa nueva | Estimación por mesa | 100–300 / 600–1 500 |
| **Un puesto** | | **2 160–3 280** |
| **Piloto (1 puesto + computadora + red)** | | **2 500–3 800** |
| **PC08 completa (4 puestos + mesa)** | | **9 600–15 200** |
| Servidor de planta (una vez) | PC con disco para imágenes y logs | 800–1 500 |

### Qué necesita aportar IMACASA

- Acceso a PC08 y levantamiento de medidas (mes 1).
- Tolerancias de aceptación por escrito, por modelo de machete (mes 1).
- Un responsable de calidad para etiquetar y validar (meses 1–4).
- Todo el rechazo de PC08 (≈ 175 piezas por modelo) y 40 machetes buenos por modelo (meses 1–2).
- 30 machetes medidos con galga y bloques patrón de 0.5, 1.0 y 1.5 mm (mes 1).
- Compra del hardware y fabricación de la mesa (meses 1–4).
- Punto de red, energía y un responsable de IT (mes 2 en adelante).
- Tiempo de operarios y QA para capacitación (meses 4–6).

### Riesgos y mitigaciones

| Riesgo | Mitigación |
|---|---|
| La cámara no llega a 1 mm | Calibración con bloques patrón y %R&R en el mes 2, antes de invertir en la mesa completa |
| Pocos defectos reales | Detección de anomalías (solo necesita piezas buenas); guardar y fotografiar todo el rechazo |
| Reflejos del acero pulido | Luz difusa en domo, polarizador, cubierta mate |
| Varios modelos de machete | Banco de piezas buenas por modelo; el operario elige el modelo |
| Criterio distinto entre inspectores | Tolerancias por escrito y fotos de referencia acordadas con QA |
| El modelo se degrada | Monitoreo por turno y reentrenamiento con compuerta |
| Rechazo del operario | Piloto en sombra; la pantalla muestra dónde corregir; QA decide al inicio |
| Falla de red | Inferencia local en el nodo; el log se sube cuando vuelve la red |

## 7. Datos para producción

Por modelo de machete. Split 70/15/15 **por machete físico**, no por foto.

| Defecto | Tarea | OK | Con defecto | Machetes físicos | Argumento |
|---|---|---|---|---|---|
| Golpes | Anomalía + tipo | 320* | 150 | 30 de rechazo | Cambian el relieve; se ven con luz rasante |
| Huellas | Anomalía + tipo | 320* | 250 | 50 de rechazo | Peor caso del demo (3/24): se confunde con el borde |
| Poros | Anomalía + tipo | 320* | 250 | 40 de rechazo | Pocos píxeles; no reducir resolución |
| Mal pulido | Anomalía de textura | 320* | 150 | 30 de rechazo | Zona amplia, criterio subjetivo: dos inspectores etiquetan |
| Ampollada / quemada | Color + relieve | 320* | 100 | 25 de rechazo | Quemada por color; ampolla con luz rasante; poco frecuente |
| Torcido | Medición | — | — | 30 medidos con galga | No se entrena; 30 × 3 capturas × 2 operarios = 180 capturas para %R&R |
| Ondulado | Medición | — | — | los mismos 30 | Requiere contraluz y ~0.2 mm/px |
| Enconchado | Instrumento | — | — | — | Galga |

\* Banco compartido: 40 machetes buenos × 8 fotos (2 caras × 4 tomas). Referencia: MVTec AD usa 60–391 imágenes buenas por categoría.

**Total por modelo de machete:** ≈ 215 piezas (40 OK + ≈ 175 de rechazo) y ≈ 1 700 imágenes. Con los dos modelos que más pasan por PC08: ≈ 430 piezas y 3 400 imágenes. Para la fase 2 supervisada, Ultralytics recomienda del orden de 1 500 imágenes y 10 000 instancias por clase; se arranca con 100–250 por clase, aumentación y sintéticos, y se crece con las confirmaciones de QA.
