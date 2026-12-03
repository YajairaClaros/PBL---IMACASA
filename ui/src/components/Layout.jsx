import { BarChart3, Factory, History, LayoutDashboard, LogOut, Pause, Play, ScanLine, Server } from "lucide-react";
import { useEffect, useState } from "react";
import { hora } from "../lib/util";

export const VISTAS = [
  { id: "inspeccionar", nombre: "Inspeccionar", icono: ScanLine, roles: ["supervisor", "operador"] },
  { id: "estacion", nombre: "Estación en vivo", icono: Factory, roles: ["supervisor", "operador"] },
  { id: "resumen", nombre: "Resumen", icono: LayoutDashboard, roles: ["supervisor"] },
  { id: "defectos", nombre: "Defectos", icono: BarChart3, roles: ["supervisor"] },
  { id: "historial", nombre: "Historial", icono: History, roles: ["supervisor"] },
  { id: "servicio", nombre: "Servicio y API", icono: Server, roles: ["supervisor"] },
];

export function Sidebar({ vista, setVista, usuario, onSalir, conteoDefectos }) {
  return (
    <aside className="flex w-[232px] shrink-0 flex-col bg-brand-900 text-brand-100 max-lg:w-[72px]">
      <div className="flex items-center gap-3 px-5 pt-6 pb-7 max-lg:justify-center max-lg:px-0">
        <div className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-amber-400 to-orange-600 text-[15px] font-black text-white shadow-lg shadow-orange-900/30">I</div>
        <div className="max-lg:hidden">
          <div className="text-[15px] font-bold tracking-tight text-white">IMACASA</div>
          <div className="text-[11px] text-brand-100/60">Inspección visual</div>
        </div>
      </div>
      <nav className="flex flex-1 flex-col gap-1 px-3">
        {VISTAS.filter((v) => v.roles.includes(usuario.rol)).map(({ id, nombre, icono: Icono }) => (
          <button
            key={id}
            onClick={() => setVista(id)}
            title={nombre}
            className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium transition max-lg:justify-center ${
              vista === id ? "bg-white/10 text-white" : "text-brand-100/70 hover:bg-white/5 hover:text-white"
            }`}
          >
            <Icono size={18} className={vista === id ? "text-amber-400" : ""} />
            <span className="flex-1 text-left max-lg:hidden">{nombre}</span>
            {id === "historial" && conteoDefectos > 0 && (
              <span className="rounded-full bg-bad-500 px-1.5 text-[10px] font-bold text-white max-lg:hidden">{conteoDefectos}</span>
            )}
          </button>
        ))}
      </nav>
      <div className="m-3 rounded-2xl bg-white/5 p-3 max-lg:p-2">
        <div className="flex items-center gap-3 max-lg:justify-center">
          <div className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-600 text-sm font-bold text-white">
            {usuario.usuario[0].toUpperCase()}
          </div>
          <div className="min-w-0 flex-1 max-lg:hidden">
            <div className="truncate text-[13px] font-semibold text-white">{usuario.nombre}</div>
            <div className="truncate text-[11px] text-brand-100/60">{usuario.usuario}</div>
          </div>
        </div>
        {onSalir && <button onClick={onSalir} className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg py-1.5 text-xs text-brand-100/70 hover:bg-white/5 hover:text-white">
          <LogOut size={14} /> <span className="max-lg:hidden">Cerrar sesión</span>
        </button>}
      </div>
    </aside>
  );
}

export function Topbar({ titulo, subtitulo, enVivo, setEnVivo, children }) {
  const [ahora, setAhora] = useState(new Date());
  useEffect(() => { const t = setInterval(() => setAhora(new Date()), 1000); return () => clearInterval(t); }, []);
  return (
    <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200/80 bg-white/70 px-8 py-4 backdrop-blur max-md:px-4">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900">{titulo}</h1>
        {subtitulo && <p className="text-[13px] text-slate-500">{subtitulo}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {children}
        <button
          onClick={() => setEnVivo(!enVivo)}
          className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-[13px] font-semibold transition ${
            enVivo ? "border-ok-100 bg-ok-50 text-ok-600" : "border-slate-200 bg-white text-slate-500"
          }`}
        >
          <span className="relative flex size-2.5">
            {enVivo && <span className="ping-soft absolute inline-flex size-full rounded-full bg-ok-500" />}
            <span className={`relative inline-flex size-2.5 rounded-full ${enVivo ? "bg-ok-500" : "bg-slate-400"}`} />
          </span>
          {enVivo ? "En vivo" : "En pausa"}
          {enVivo ? <Pause size={14} /> : <Play size={14} />}
        </button>
        <div className="rounded-xl bg-slate-100 px-3 py-2 text-[13px] font-semibold tabular-nums text-slate-600">{hora(ahora)}</div>
      </div>
    </header>
  );
}
