import { Eye, EyeOff, Lock, User } from "lucide-react";
import { useState } from "react";
import { IMAGENES } from "../lib/catalogo";
import { sha256, USUARIOS } from "../lib/util";

export default function Login({ onEntrar }) {
  const [u, setU] = useState("");
  const [p, setP] = useState("");
  const [ver, setVer] = useState(false);
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);

  async function enviar(e) {
    e.preventDefault();
    setCargando(true);
    const reg = USUARIOS[u.trim()];
    const ok = reg && (await sha256(p)) === reg.hash;
    setCargando(false);
    if (!ok) return setError("Usuario o contraseña incorrectos");
    onEntrar({ usuario: u.trim(), nombre: reg.nombre, rol: reg.rol, estacion: reg.estacion ?? null });
  }

  return (
    <div className="grid min-h-full lg:grid-cols-[1.1fr_1fr]">
      <div className="relative hidden overflow-hidden bg-brand-900 lg:block">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(245,158,11,.18),transparent_45%),radial-gradient(circle_at_80%_80%,rgba(63,117,102,.5),transparent_50%)]" />
        <div className="relative flex h-full flex-col justify-between p-12 text-white">
          <div className="flex items-center gap-3">
            <div className="grid size-10 place-items-center rounded-xl bg-gradient-to-br from-amber-400 to-orange-600 font-black">I</div>
            <span className="text-lg font-bold">IMACASA · Inspección visual</span>
          </div>
          <div className="space-y-5">
            {IMAGENES.map((src, i) => (
              <img key={i} src={src} alt="" className="w-full rounded-xl opacity-90 shadow-2xl ring-1 ring-white/10"
                style={{ transform: `translateX(${i * 28}px) rotate(${-1 + i}deg)` }} />
            ))}
          </div>
          <div>
            <h2 className="text-3xl leading-tight font-bold">Cada machete, revisado<br />con la misma vara.</h2>
            <p className="mt-3 max-w-md text-brand-100/70">Los 8 puntos de enderezado en una sola pantalla: curvatura en milímetros, defectos marcados sobre el machete y qué hacer con cada pieza.</p>
          </div>
        </div>
      </div>

      <div className="grid place-items-center p-8">
        <form onSubmit={enviar} className="entra w-full max-w-sm">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Iniciar sesión</h1>
          <p className="mt-1 mb-8 text-sm text-slate-500">Usa tu usuario de planta.</p>

          <label className="mb-1.5 block text-xs font-semibold text-slate-600">Usuario</label>
          <div className="relative mb-4">
            <User size={16} className="absolute top-1/2 left-3.5 -translate-y-1/2 text-slate-400" />
            <input value={u} onChange={(e) => { setU(e.target.value); setError(""); }} autoFocus required
              className="h-12 w-full rounded-xl border border-slate-200 bg-white pr-3 pl-10 text-sm outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100" placeholder="supervisor" />
          </div>

          <label className="mb-1.5 block text-xs font-semibold text-slate-600">Contraseña</label>
          <div className="relative">
            <Lock size={16} className="absolute top-1/2 left-3.5 -translate-y-1/2 text-slate-400" />
            <input type={ver ? "text" : "password"} value={p} onChange={(e) => { setP(e.target.value); setError(""); }} required
              className="h-12 w-full rounded-xl border border-slate-200 bg-white pr-11 pl-10 text-sm outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100" placeholder="••••••••" />
            <button type="button" onClick={() => setVer(!ver)} className="absolute top-1/2 right-3 -translate-y-1/2 text-slate-400 hover:text-slate-600" aria-label="Mostrar contraseña">
              {ver ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
          <p className="mt-2 h-5 text-[13px] font-medium text-bad-500">{error}</p>

          <button disabled={cargando} className="mt-2 h-12 w-full rounded-xl bg-brand-600 text-sm font-semibold text-white shadow-lg shadow-brand-600/25 transition hover:bg-brand-700 disabled:opacity-60">
            {cargando ? "Verificando…" : "Entrar"}
          </button>

          <div className="mt-8 rounded-xl border border-dashed border-slate-300 p-4 text-xs text-slate-500">
            <div className="mb-2 font-semibold text-slate-600">Usuarios de demostración</div>
            <div className="flex justify-between"><span>Supervisor (ve todo)</span><code>supervisor · maiz2026</code></div>
            <div className="mt-1 flex justify-between"><span>Operador (solo PC08)</span><code>operador.pc08 · pc08demo</code></div>
          </div>
        </form>
      </div>
    </div>
  );
}
