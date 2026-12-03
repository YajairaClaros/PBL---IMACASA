"""Herramienta local para etiquetar los recortes de la vista lateral: recto / doblado / dudoso.

Uso:
  python scripts/08_etiquetar_lateral.py                 # usa data/lateral/recortes
  python scripts/08_etiquetar_lateral.py --carpeta <dir> --puerto 8765
Abre http://localhost:8765 . Teclas:
  R = recto   D = doblado   X = dudoso (no se usa para entrenar)
  ← / → = anterior / siguiente   Espacio = ir a la siguiente sin etiquetar
Cada etiqueta se guarda al instante en data/lateral/etiquetas.csv (archivo, etiqueta, fecha).
Solo usa la librería estándar; no hace falta instalar nada.
"""
from __future__ import annotations

import argparse
import csv
import json
import webbrowser
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote

RAIZ = Path(__file__).resolve().parents[1]
ETIQUETAS_VALIDAS = {"recto", "doblado", "dudoso"}

PAGINA = """<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Etiquetar vista lateral</title>
<style>
body{margin:0;font-family:system-ui,sans-serif;background:#111;color:#eee}
header{display:flex;gap:16px;align-items:center;padding:10px 16px;background:#1c1c1c;flex-wrap:wrap}
header b{font-size:18px}.pill{padding:3px 10px;border-radius:12px;background:#333}
.recto{background:#1f7a3a}.doblado{background:#a3261f}.dudoso{background:#8a6d00}
main{padding:12px 16px}img{width:100%;display:block;border:3px solid #333;border-radius:4px}
#zoom{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px}
#zoom div{aspect-ratio:2.56;background-repeat:no-repeat;border:2px solid #333;border-radius:4px}
.botones{display:flex;gap:10px;margin:12px 0}
button{font-size:17px;padding:10px 18px;border:0;border-radius:6px;color:#fff;cursor:pointer}
#tira{display:flex;flex-wrap:wrap;gap:3px;margin-top:10px}
#tira span{width:14px;height:14px;border-radius:2px;background:#333;cursor:pointer}
small{color:#aaa}
</style></head><body>
<header><b id="nombre"></b><span id="actual" class="pill"></span>
<span id="prog"></span><span class="pill recto" id="cR"></span><span class="pill doblado" id="cD"></span>
<span class="pill dudoso" id="cX"></span>
<small>R recto · D doblado · X dudoso · ←/→ navegar · Espacio siguiente sin etiquetar</small></header>
<main>
<img id="img">
<div id="zoom"><div id="zi" title="mitad izquierda ampliada"></div><div id="zd" title="mitad derecha ampliada"></div></div>
<div class="botones">
<button class="recto" onclick="marcar('recto')">Recto (R)</button>
<button class="doblado" onclick="marcar('doblado')">Doblado (D)</button>
<button class="dudoso" onclick="marcar('dudoso')">Dudoso (X)</button>
<button style="background:#444" onclick="ir(i-1)">← Anterior</button>
<button style="background:#444" onclick="ir(i+1)">Siguiente →</button>
</div>
<div id="tira"></div>
</main>
<script>
let fotos=[],et={},i=0;
async function cargar(){const r=await (await fetch('/api/estado')).json();fotos=r.fotos;et=r.etiquetas;
 i=Math.max(0,fotos.findIndex(f=>!et[f]));if(i<0)i=0;pintar();}
function pintar(){const f=fotos[i];if(!f)return;const url='/img/'+encodeURIComponent(f);
 document.getElementById('img').src=url;
 for(const [id,pos] of [['zi','0%'],['zd','100%']]){const z=document.getElementById(id);
  z.style.backgroundImage=`url(${url})`;z.style.backgroundSize='200% 100%';z.style.backgroundPosition=pos+' 0';}
 document.getElementById('nombre').textContent=f+'  ('+(i+1)+'/'+fotos.length+')';
 const a=document.getElementById('actual');const e=et[f]||'sin etiqueta';a.textContent=e;a.className='pill '+(et[f]||'');
 const n=k=>Object.values(et).filter(v=>v===k).length;
 document.getElementById('prog').textContent=Object.keys(et).length+' etiquetadas';
 cR.textContent='recto '+n('recto');cD.textContent='doblado '+n('doblado');cX.textContent='dudoso '+n('dudoso');
 const t=document.getElementById('tira');t.innerHTML='';
 fotos.forEach((g,j)=>{const s=document.createElement('span');s.title=g;s.className=et[g]||'';
  if(j===i)s.style.outline='2px solid #fff';s.onclick=()=>ir(j);t.appendChild(s);});}
function ir(j){if(j<0||j>=fotos.length)return;i=j;pintar();}
async function marcar(e){const f=fotos[i];et[f]=e;
 await fetch('/api/etiqueta',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({archivo:f,etiqueta:e})});
 ir(Math.min(i+1,fotos.length-1));pintar();}
document.addEventListener('keydown',ev=>{const k=ev.key.toLowerCase();
 if(k==='r')marcar('recto');else if(k==='d')marcar('doblado');else if(k==='x')marcar('dudoso');
 else if(ev.key==='ArrowRight')ir(i+1);else if(ev.key==='ArrowLeft')ir(i-1);
 else if(ev.key===' '){ev.preventDefault();const j=fotos.findIndex((f,n)=>n>i&&!et[f]);ir(j>=0?j:fotos.findIndex(f=>!et[f]));}});
cargar();
</script></body></html>"""


def leer_etiquetas(csv_path: Path) -> dict[str, str]:
    if not csv_path.exists():
        return {}
    with csv_path.open(encoding="utf-8") as f:
        return {r["archivo"]: r["etiqueta"] for r in csv.DictReader(f)}


def guardar_etiquetas(csv_path: Path, etiquetas: dict[str, str]) -> None:
    tmp = csv_path.with_suffix(".tmp")
    with tmp.open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["archivo", "etiqueta", "fecha"])
        hoy = datetime.now().isoformat(timespec="seconds")
        for k in sorted(etiquetas):
            w.writerow([k, etiquetas[k], hoy])
    tmp.replace(csv_path)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--carpeta", type=Path, default=RAIZ / "data" / "lateral" / "recortes")
    ap.add_argument("--csv", type=Path, default=RAIZ / "data" / "lateral" / "etiquetas.csv")
    ap.add_argument("--puerto", type=int, default=8765)
    ap.add_argument("--sin-navegador", action="store_true")
    a = ap.parse_args()

    fotos = sorted(p.name for p in a.carpeta.glob("*.jpg") if p.name != "hoja_contacto.jpg")
    etiquetas = leer_etiquetas(a.csv)

    class H(BaseHTTPRequestHandler):
        def _send(self, code: int, body: bytes, ctype: str) -> None:
            self.send_response(code)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self):
            if self.path == "/":
                self._send(200, PAGINA.encode(), "text/html; charset=utf-8")
            elif self.path == "/api/estado":
                self._send(200, json.dumps({"fotos": fotos, "etiquetas": etiquetas}).encode(), "application/json")
            elif self.path.startswith("/img/"):
                nombre = unquote(self.path[5:])
                if nombre not in fotos:
                    return self._send(404, b"no existe", "text/plain")
                self._send(200, (a.carpeta / nombre).read_bytes(), "image/jpeg")
            else:
                self._send(404, b"", "text/plain")

        def do_POST(self):
            if self.path != "/api/etiqueta":
                return self._send(404, b"", "text/plain")
            datos = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            if datos.get("archivo") not in fotos or datos.get("etiqueta") not in ETIQUETAS_VALIDAS:
                return self._send(400, b"dato invalido", "text/plain")
            etiquetas[datos["archivo"]] = datos["etiqueta"]
            guardar_etiquetas(a.csv, etiquetas)
            self._send(200, b'{"ok":true}', "application/json")

        def log_message(self, *args):
            pass

    url = f"http://localhost:{a.puerto}"
    print(f"{len(fotos)} recortes, {len(etiquetas)} ya etiquetados. Abriendo {url}  (Ctrl+C para salir)")
    print(f"Las etiquetas se guardan en {a.csv}")
    srv = ThreadingHTTPServer(("127.0.0.1", a.puerto), H)
    if not a.sin_navegador:
        webbrowser.open(url)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
