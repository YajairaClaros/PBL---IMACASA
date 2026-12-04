# UI · IMACASA Inspección visual

React 18 + Vite + Tailwind CSS 4 + Recharts. La imagen Docker de la API compila esta carpeta y sirve el resultado en `/`.

## Abrir el dashboard

```powershell
powershell -ExecutionPolicy Bypass -File .\service\iniciar.ps1
```

Se abre en la URL del túnel (o en http://localhost:8000). El navegador pide el usuario y la contraseña del `.env` (`API_USER` / `API_PASS`); sin ellos no se ve nada.

## Pantallas

- **Inspeccionar**: subir una foto, arrastrarla o encender la cámara. La imagen va a `POST /predict` y el modelo de la vista elegida devuelve OK o DEFECTO: en la vista superior, las zonas marcadas con su tipo (golpes, huellas, poros, mal pulido, quemada); en la vista lateral, los mm que se levanta la hoja contra 1.0 mm. Muestra la imagen marcada, el estado de los ocho puntos y permite confirmar o corregir el resultado (`POST /feedback`). La cámara funciona por el enlace https del túnel o en localhost.
- **Estación en vivo, Resumen, Defectos, Historial**: simulación de las tres estaciones con el mismo formato de datos.
- **Servicio y API**: prueba `/health` e `/info` con y sin credenciales.

## Desarrollo (opcional, requiere Node 20 y la API corriendo en el puerto 8000)

```bash
npm install
npm run dev        # http://localhost:3000, reenvía /info, /predict, /feedback y /samples a localhost:8000
```

## Estructura

```
src/
  lib/api.js           llamadas a la API (mismo origen, reutiliza las credenciales del navegador)
  lib/catalogo.js      estaciones, los 8 puntos de PC08 y zonas del machete
  lib/simulador.js     datos simulados para las vistas de estación
  components/          diagramas del machete, gráficas, layout
  pages/               Inspeccionar, Estacion, Resumen, Defectos, Historial, Servicio, Login
```
