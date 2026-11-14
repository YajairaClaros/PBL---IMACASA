"""Descarga datasets públicos de defectos en superficies metálicas desde Kaggle.

Requisitos:
    pip install kaggle
    Token en ~/.kaggle/kaggle.json (Windows: C:\\Users\\<usuario>\\.kaggle\\kaggle.json)
    Se genera en kaggle.com -> Settings -> API -> Create New Token

Uso:
    python scripts/02_descargar_kaggle.py            # todos
    python scripts/02_descargar_kaggle.py neu gc10   # solo algunos
"""
import sys
from pathlib import Path

DATASETS = {
    # 1800 imágenes 200x200, 6 clases, con cajas (detección). Acero laminado en caliente.
    "neu": "kaustubhdikshit/neu-surface-defect-database",
    # ~2300 imágenes, 10 clases, con cajas (detección). Superficies metálicas reales.
    "gc10": "alex000kim/gc10det",
}

DESTINO = Path("data/externos")


def main():
    from kaggle.api.kaggle_api_extended import KaggleApi

    api = KaggleApi()
    api.authenticate()
    elegidos = sys.argv[1:] or list(DATASETS)
    for clave in elegidos:
        slug = DATASETS[clave]
        out = DESTINO / clave
        out.mkdir(parents=True, exist_ok=True)
        print(f"Descargando {slug} -> {out}")
        api.dataset_download_files(slug, path=str(out), unzip=True, quiet=False)
    print("Listo. MVTec AD se descarga aparte desde mvtec.com (licencia CC BY-NC-SA 4.0).")


if __name__ == "__main__":
    main()
