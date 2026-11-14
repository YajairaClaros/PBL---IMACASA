"""Inventario de fotos de planta: lista, EXIF, hojas de contacto y CSV para etiquetar.

Uso:
    python scripts/01_inventario_fotos.py --src data/raw --out data/inventario
"""
import argparse
import csv
import os
from pathlib import Path

from PIL import ExifTags, Image, ImageDraw

EXTS = {".jpg", ".jpeg", ".png"}
TAGS = {v: k for k, v in ExifTags.TAGS.items()}
COLUMNAS = ["archivo", "ancho", "alto", "camara", "fecha", "tipo_toma", "defecto", "machete_id", "notas"]


def exif(img):
    e = img.getexif()
    return e.get(TAGS["Model"], ""), e.get(TAGS["DateTime"], "")


def hojas_contacto(rutas, out_dir, cols=4, filas=4, tw=400, th=300):
    por_hoja = cols * filas
    for n in range(0, len(rutas), por_hoja):
        hoja = Image.new("RGB", (tw * cols, th * filas), "white")
        draw = ImageDraw.Draw(hoja)
        for i, ruta in enumerate(rutas[n:n + por_hoja]):
            im = Image.open(ruta)
            im.draft("RGB", (tw * 2, th * 2))
            im = im.convert("RGB")
            im.thumbnail((tw, th))
            x, y = (i % cols) * tw, (i // cols) * th
            hoja.paste(im, (x, y))
            draw.rectangle([x, y, x + 120, y + 22], fill="black")
            draw.text((x + 4, y + 4), ruta.name, fill="yellow")
        hoja.save(out_dir / f"hoja_{n // por_hoja:02d}.jpg", quality=80)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", default="data/raw")
    ap.add_argument("--out", default="data/inventario")
    args = ap.parse_args()

    src, out = Path(args.src), Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    rutas = sorted(Path(d) / f for d, _, fs in os.walk(src, followlinks=True) for f in fs if Path(f).suffix.lower() in EXTS)
    if not rutas:
        raise SystemExit(f"No hay imágenes en {src}")

    csv_path = out / "etiquetas.csv"
    previas = {}
    if csv_path.exists():
        with csv_path.open(encoding="utf-8") as f:
            previas = {r["archivo"]: r for r in csv.DictReader(f)}

    filas = []
    for ruta in rutas:
        rel = str(ruta.relative_to(src))
        with Image.open(ruta) as im:
            modelo, fecha = exif(im)
            fila = {"archivo": rel, "ancho": im.width, "alto": im.height, "camara": modelo, "fecha": fecha,
                    "tipo_toma": "", "defecto": "", "machete_id": "", "notas": ""}
        if rel in previas:
            for k in ("tipo_toma", "defecto", "machete_id", "notas"):
                fila[k] = previas[rel].get(k, "")
        filas.append(fila)

    with csv_path.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=COLUMNAS)
        w.writeheader()
        w.writerows(filas)

    hojas_contacto(rutas, out)
    print(f"{len(rutas)} imágenes -> {csv_path} y {len(range(0, len(rutas), 16))} hojas de contacto en {out}")


if __name__ == "__main__":
    main()
