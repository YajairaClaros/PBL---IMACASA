# PBL — IMACASA · PC08 Enderezado (Grupo Maíz)

Inspección visual asistida por IA en la estación de enderezado. Foco: curvatura máxima de 1 mm.

## Estructura

```
data/
  raw/              fotos originales (no se suben a git)
  externos/         datasets de Kaggle (no se suben a git)
  inventario/       etiquetas.csv + hojas de contacto
docs/               análisis y decisiones del reporte
docs/GUIA_TUNEL.md  paso a paso del servicio + túnel para la clase
ui/                 dashboard en React (se sirve con Docker en http://localhost:3000)
service/            API mock (FastAPI + Docker) y túnel ngrok
scripts/            utilidades de datos
```

## Preparar el entorno

```bash
python -m venv .venv
# Windows: .venv\Scripts\activate    macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
```

## UI

Se levanta junto con la API y el túnel con `service/iniciar.ps1` y se abre en **http://localhost:3000** (usuario `supervisor`, contraseña `maiz2026`). Detalle en [`ui/README.md`](ui/README.md).

## Fotos de planta

Copiar las fotos a `data/raw/<lote>/` y correr:

```bash
python scripts/01_inventario_fotos.py --src data/raw --out data/inventario
```

Genera `etiquetas.csv` (conserva lo ya etiquetado) y hojas de contacto para revisar rápido.

Recortar las pilas de machetes (prensa, centro, derecha) y marcar borrosos y duplicados:

```bash
python scripts/03_recortar_pilas.py --src data/raw/visita_2026-11 --out data/recortes
```

Las cajas de recorte están en `CAJAS` dentro del script. `data/recortes/recortes.csv` trae nitidez, `duplicado_de` y la columna `usar`.

## Datasets de Kaggle

1. kaggle.com → Settings → API → Create New Token
2. Guardar `kaggle.json` en `~/.kaggle/` (Windows: `C:\Users\<usuario>\.kaggle\`)
3. Descargar:

```bash
python scripts/02_descargar_kaggle.py
```

## Servicio /health e /info con túnel (para la clase)

Paso a paso completo en [`docs/GUIA_TUNEL.md`](docs/GUIA_TUNEL.md). Versión corta:

```powershell
cd service
powershell -ExecutionPolicy Bypass -File .\iniciar.ps1   # Windows
./iniciar.sh                                              # macOS / Linux
```

### Solo la API (sin túnel)

```bash
cd service
docker build -t imacasa-pc08 .
docker run -d -p 8000:8000 -e API_USER=imacasa -e API_PASS=<clave> --name pc08 imacasa-pc08

curl -i http://localhost:8000/health                       # 200
curl -i http://localhost:8000/info                         # 401
curl -i -u imacasa:<clave> http://localhost:8000/info      # 200 + JSON
```
