import { CheckCircle2, KeyRound, Loader2, Lock, Play, Server, XCircle } from "lucide-react";
import { useState } from "react";
import { Boton, Campo, Card, CardHeader, inputCls } from "../components/ui";

const URL_DEFECTO = import.meta.env.VITE_API_URL || (location.protocol.startsWith("http") ? location.origin : "");

async function llamar(url, ruta, cred) {
  const t0 = performance.now();
  const headers = { "ngrok-skip-browser-warning": "1" };
  if (cred) headers.Authorization = "Basic " + btoa(`${cred.u}:${cred.p}`);
  try {
    const res = await fetch(url.replace(/\/$/, "") + ruta, { headers, credentials: "omit" });
    const texto = await res.text();
    return { codigo: res.status, cuerpo: texto, ms: Math.round(performance.now() - t0) };
  } catch {
    return { codigo: 0, cuerpo: "Sin respuesta. Revisa que el túnel esté activo y que CORS_ORIGINS incluya este origen.", ms: Math.round(performance.now() - t0) };
  }
}

function Resultado({ titulo, esperado, res, detalle }) {
  const ok = res && res.codigo === esperado;
  return (
    <div className="rounded-xl border border-slate-200 p-4">
      <div className="flex items-center justify-between">
        <div><div className="text-[13px] font-semibold text-slate-800">{titulo}</div><div className="text-xs text-slate-500">{detalle} · esperado <b>{esperado}</b></div></div>
        {res ? (
          <span className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ${ok ? "bg-ok-100 text-ok-600" : "bg-bad-100 text-bad-500"}`}>
            {ok ? <CheckCircle2 size={14} /> : <XCircle size={14} />} {res.codigo || "error"} · {res.ms} ms
          </span>
        ) : <span className="text-xs text-slate-400">sin probar</span>}
      </div>
      {res && <pre className="mt-3 rounded-lg bg-slate-900 p-3 text-xs break-all whitespace-pre-wrap text-emerald-200">{res.cuerpo}</pre>}
    </div>
  );
}

export default function Servicio() {
  const [url, setUrl] = useState(URL_DEFECTO);
  const [u, setU] = useState("imacasa");
  const [p, setP] = useState("");
  const [res, setRes] = useState({});
  const [corriendo, setCorriendo] = useState(false);

  const probar = async () => {
    setCorriendo(true); setRes({});
    const health = await llamar(url, "/health");
    const sin = await llamar(url, "/info");
    const con = await llamar(url, "/info", { u, p });
    setRes({ health, sin, con }); setCorriendo(false);
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] gap-5 max-xl:grid-cols-1">
      <Card>
        <CardHeader icono={Server} titulo="Servicio PC08 en Docker" subtitulo="Expuesto por túnel público (ngrok)" />
        <div className="space-y-4 px-5 pb-5">
          <Campo etiqueta="URL del túnel"><input className={inputCls} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://tu-dominio.ngrok-free.dev" /></Campo>
          <div className="grid grid-cols-2 gap-3">
            <Campo etiqueta="Usuario"><input className={inputCls} value={u} onChange={(e) => setU(e.target.value)} /></Campo>
            <Campo etiqueta="Contraseña"><input className={inputCls} type="password" value={p} onChange={(e) => setP(e.target.value)} /></Campo>
          </div>
          <Boton variante="primario" className="w-full" disabled={!url || corriendo} onClick={probar}>
            {corriendo ? <Loader2 size={16} className="animate-spin" /> : <Play size={16} />} Probar los dos endpoints
          </Boton>
          <div className="rounded-xl bg-brand-50 p-4 text-xs leading-relaxed text-brand-800">
            <div className="mb-1 flex items-center gap-1.5 font-semibold"><KeyRound size={14} /> Cómo está protegido</div>
            <p><b>/health</b> responde a cualquiera. <b>/info</b> pide usuario y contraseña (HTTP Basic); el túnel usa HTTPS, así que la clave no viaja en claro. El servicio no publica nada más: <code>/docs</code> y <code>/openapi.json</code> responden 404.</p>
          </div>
        </div>
      </Card>
      <Card>
        <CardHeader icono={Lock} titulo="Resultado" subtitulo="Las mismas tres llamadas que hará el profesor con curl" />
        <div className="space-y-3 px-5 pb-5">
          <Resultado titulo="GET /health" detalle="sin credenciales" esperado={200} res={res.health} />
          <Resultado titulo="GET /info" detalle="sin credenciales" esperado={401} res={res.sin} />
          <Resultado titulo="GET /info" detalle="con credenciales" esperado={200} res={res.con} />
        </div>
      </Card>
    </div>
  );
}
