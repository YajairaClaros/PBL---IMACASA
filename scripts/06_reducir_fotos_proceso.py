"""Copia fotos de Enderezado reducidas (lado mayor 1280 px) con orientación EXIF corregida."""
import sys, os
from PIL import Image, ImageOps
src, dst = sys.argv[1], sys.argv[2]
os.makedirs(dst, exist_ok=True)
for f in sorted(os.listdir(src)):
    if not f.lower().endswith(('.jpg', '.jpeg')):
        continue
    im = Image.open(os.path.join(src, f)); im.draft('RGB', (2560, 2560))
    im = ImageOps.exif_transpose(im).convert('RGB'); im.thumbnail((1280, 1280))
    im.save(os.path.join(dst, os.path.splitext(f)[0] + '.jpg'), quality=90)
print(len(os.listdir(dst)), 'imágenes en', dst)
