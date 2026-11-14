# UI · IMACASA Inspección visual

React 18 + Vite + Tailwind CSS 4 + Recharts.

## Usar sin instalar nada

Abrir `dist/index.html` con doble clic. Es un solo archivo con todo adentro (código, estilos, imágenes y fuente).

| Usuario | Contraseña | Ve |
|---|---|---|
| `supervisor` | `maiz2026` | Resumen, En vivo (3 estaciones), Modo operador, Historial, Servicio y API |
| `operador.pc08` | `pc08demo` | En vivo y Modo operador de PC08 |

## Desarrollo

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # genera dist/index.html (un solo archivo)
```

Para que la pantalla **Servicio y API** traiga la URL del túnel ya escrita:

```bash
VITE_API_URL=https://<dominio>.ngrok-free.dev npm run build
```

## Estructura

```
src/
  lib/catalogo.js     estaciones y catálogo único de defectos (un defecto puede estar en varias estaciones)
  lib/simulador.js    genera inspecciones con el mismo JSON que enviará el edge
  lib/util.js         formato, sesión, usuarios demo (hash SHA-256)
  components/         layout, gráficas, vista superior/lateral del machete
  pages/              Login, Resumen, EnVivo, Operador, Historial, Servicio
```

Para conectar datos reales, reemplazar `useInspecciones()` en `lib/simulador.js` por una suscripción al WebSocket de la API; el resto de la UI no cambia.

En la consola del navegador, `imacasaDemo.forzar("PC08", "torcido")` inyecta una pieza con ese defecto (útil para demostrar en clase).
