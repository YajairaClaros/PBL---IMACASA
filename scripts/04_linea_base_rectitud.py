"""Corre el pipeline sobre fotos reales y sobre versiones dobladas sintéticamente."""
import sys, os, json
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'service'))
from PIL import Image
import straightness as S

src, out = sys.argv[1], sys.argv[2]; names = sys.argv[3:]
os.makedirs(out, exist_ok=True)
rows, tiles = [], []
for n in names:
    im = S.load_image(os.path.join(src, n))
    mask = S.segment_blade(im)
    r = S.predict(im, mask=mask)
    rows.append(dict(file=n, kind='real', **r.to_api())); tiles.append(S.draw(im, r))
    for sag in (1.5, 3.0):
        bim, bmask = S.synthetic_bend(im, mask, sag)
        rb = S.predict(bim, mask=bmask)
        rows.append(dict(file=n, kind=f'sintetico_{sag}%', **rb.to_api())); tiles.append(S.draw(bim, rb))
for r in rows:
    print(f"{r['file']:14s} {r['kind']:16s} {r['verdict']:8s} flecha={r['deviation_pct']:.2f}%  conf={r['confidence']:.2f}  {r['inference_ms']:.0f}ms")
json.dump(rows, open(os.path.join(out, 'baseline_results.json'), 'w'), indent=1)
W, H = 420, 315; cols = 3
sheet = Image.new('RGB', (cols*W, ((len(tiles)+2)//3)*H), 'white')
for i, t in enumerate(tiles):
    t = t.copy(); t.thumbnail((W, H)); sheet.paste(t, ((i % cols)*W, (i//cols)*H))
sheet.save(os.path.join(out, 'baseline_sheet.jpg'), quality=82)
