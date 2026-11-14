# UI · IMACASA Inspección visual

React 18 + Vite + Tailwind CSS 4 + Recharts. Se sirve con nginx dentro de Docker.

## Abrir el dashboard

Se levanta junto con la API y el túnel:

```powershell
powershell -ExecutionPolicy Bypass -File .\service\iniciar.ps1
```

Luego abrir **http://localhost:3000** (el script lo abre solo).

| Usuario | Contraseña | Ve |
|---|---|---|
| `supervisor` | `maiz2026` | Estación en vivo (PC08, PC10, PC12), Resumen, Defectos, Historial, Servicio y API |
| `operador.pc08` | `pc08demo` | Estación en vivo de PC08 |

El dashboard corre solo en la computadora (puerto 3000). El túnel público sigue exponiendo únicamente `/health` e `/info`.

## Pantallas

- **Estación en vivo**: qué hacer con la pieza (aprobar, volver a enderezar, apartar), el machete visto desde arriba con cada defecto marcado, el machete visto de lado con la zona a corregir, los 8 puntos de PC08 con su método de revisión, registro del enconchado con galga y comparación antes/después cuando una pieza vuelve a enderezarse.
- **Resumen**: indicadores del turno y tarjeta por estación.
- **Defectos**: Pareto de los 8 defectos, dónde aparecen en el machete, distribución de la curvatura y efecto del re-enderezado.
- **Historial**: filtros por estación, fecha, defecto y resultado; detalle de cada pieza; exportar CSV.
- **Servicio y API**: prueba /health e /info contra el túnel desde el navegador.

## Desarrollo (opcional, requiere Node 20)

```bash
npm install
npm run dev        # http://localhost:3000
```

## Estructura

```
src/
  lib/catalogo.js      estaciones, los 8 puntos de PC08 (método, límite, acción) y zonas del machete
  lib/simulador.js     genera inspecciones con el mismo JSON que enviará el edge
  lib/util.js          formato, sesión, usuarios demo (hash SHA-256)
  components/          diagramas del machete, gráficas, layout
  pages/               Login, Estacion, Resumen, Defectos, Historial, Servicio
```

Los datos son simulados. Para conectar datos reales se reemplaza `useInspecciones()` en `lib/simulador.js` por una suscripción al WebSocket de la API; el resto de la UI no cambia.

Para demostraciones, en la consola del navegador: `imacasaDemo.forzar("PC08", "torcido")` (también `golpes`, `huellas`, `poros`, `pulido`, `quemada`, `ondulado`). `imacasaDemo.reintentar()` trae de vuelta la última pieza enviada a re-enderezar.
