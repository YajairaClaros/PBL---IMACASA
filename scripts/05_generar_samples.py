"""Genera las imágenes de ejemplo del repo (las que usa el profesor y las pruebas)."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'service'))
import straightness as S
src = 'data/raw/proceso'
im = S.load_image(os.path.join(src, 'DSC00457.jpg'))
im.save('service/samples/machete_ok.jpg', quality=90)
mask = S.segment_blade(im)
bent, _ = S.synthetic_bend(im, mask, 3.0)
bent.save('service/samples/machete_defecto_sintetico.jpg', quality=90)
S.load_image(os.path.join(src, 'DSC00459.jpg')).save('service/samples/machete_ok_2.jpg', quality=90)
S.load_image(os.path.join(src, 'DSC00461.jpg')).save('service/samples/caso_falla_encuadre.jpg', quality=90)
for f in sorted(os.listdir('service/samples')):
    print(f, S.predict(S.load_image(os.path.join('service/samples', f))).to_api())
