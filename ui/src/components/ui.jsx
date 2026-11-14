import { ESTACIONES, defectoPorId } from "../lib/catalogo";

export function Card({ className = "", children, ...p }) {
  return <div className={`rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(16,24,20,.04)] ${className}`} {...p}>{children}</div>;
}

export function CardHeader({ titulo, subtitulo, accion, icono: Icono }) {
  return (
    <div className="flex items-start justify-between gap-3 px-5 pt-4 pb-3">
      <div className="flex items-center gap-2.5">
        {Icono && <span className="grid size-8 place-items-center rounded-lg bg-brand-50 text-brand-600"><Icono size={16} /></span>}
        <div>
          <h3 className="text-[13px] font-semibold text-slate-900">{titulo}</h3>
          {subtitulo && <p className="text-xs text-slate-500">{subtitulo}</p>}
        </div>
      </div>
      {accion}
    </div>
  );
}

export function EstacionBadge({ st, grande = false }) {
  return (
    <span
      className={`inline-flex items-center rounded-md font-semibold text-white ${grande ? "px-2.5 py-1 text-xs" : "px-1.5 py-0.5 text-[11px]"}`}
      style={{ background: ESTACIONES[st].color }}
    >
      {st}
    </span>
  );
}

export function VeredictoPill({ v, grande = false }) {
  const ok = v === "OK";
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full font-semibold ${grande ? "px-3 py-1 text-sm" : "px-2 py-0.5 text-[11px]"} ${ok ? "bg-ok-100 text-ok-600" : "bg-bad-100 text-bad-500"}`}>
      <span className={`size-1.5 rounded-full ${ok ? "bg-ok-500" : "bg-bad-500"}`} />
      {ok ? "OK" : "Defecto"}
    </span>
  );
}

export const nombreDefecto = (id) => (id ? defectoPorId[id]?.nombre : "—");

export function Segmentado({ opciones, valor, onChange, tam = "md" }) {
  return (
    <div className="inline-flex rounded-xl bg-slate-100 p-1">
      {opciones.map((o) => (
        <button
          key={o.valor}
          onClick={() => onChange(o.valor)}
          className={`rounded-lg font-medium transition ${tam === "sm" ? "px-2.5 py-1 text-xs" : "px-3.5 py-1.5 text-[13px]"} ${
            valor === o.valor ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"
          }`}
        >
          {o.etiqueta}
        </button>
      ))}
    </div>
  );
}

export function Boton({ variante = "secundario", className = "", children, ...p }) {
  const v = {
    primario: "bg-brand-600 text-white hover:bg-brand-700 shadow-sm",
    secundario: "bg-white text-slate-700 border border-slate-200 hover:bg-slate-50",
    fantasma: "text-slate-600 hover:bg-slate-100",
  }[variante];
  return <button className={`inline-flex items-center justify-center gap-2 rounded-xl px-3.5 py-2 text-[13px] font-semibold transition disabled:opacity-50 ${v} ${className}`} {...p}>{children}</button>;
}

export function Campo({ etiqueta, children }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">{etiqueta}</span>
      {children}
    </label>
  );
}

export const inputCls = "h-10 rounded-xl border border-slate-200 bg-white px-3 text-[13px] text-slate-800 outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100";
