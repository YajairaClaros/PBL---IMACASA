import { ChevronLeft, ChevronRight, Download, Filter, RotateCcw, X } from "lucide-react";
import { useMemo, useState } from "react";
import { PerfilChart } from "../components/Graficas";
import { VistaSuperior } from "../components/MacheteView";
import { Boton, Campo, Card, EstacionBadge, inputCls, nombreDefecto, Segmentado, VeredictoPill } from "../components/ui";
import { DEFECTOS, ESTACIONES, IMAGENES } from "../lib/catalogo";
import { diaISO, fechaHora, pct } from "../lib/util";

const POR_PAGINA = 12;

function Detalle({ r, onCerrar }) {
  if (!r) return null;
  return (
    <div className="fixed inset-0 z-30 flex justify-end bg-slate-900/30 backdrop-blur-[2px]" onClick={onCerrar}>
      <div className="entra h-full w-full max-w-xl overflow-y-auto bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-5 flex items-start justify-between">
          <div>
            <div className="flex items-center gap-2"><EstacionBadge st={r.estacion} grande /><VeredictoPill v={r.veredicto} grande /></div>
            <h2 className="mt-3 text-xl font-bold text-slate-900">{r.pieza}</h2>
            <p className="text-sm text-slate-500">{r.fecha.toLocaleString("es-SV")}</p>
          </div>
          <button onClick={onCerrar} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"><X size={18} /></button>
        </div>
        <VistaSuperior r={r} />
        <dl className="mt-5 grid grid-cols-2 gap-3 text-sm">
          {[
            ["Defecto", nombreDefecto(r.defecto)],
            ["Confianza", pct(r.confianza)],
            ["Curvatura máx.", r.curvatura_mm != null ? `${r.curvatura_mm.toFixed(2)} mm` : "No aplica"],
            ["Modelo", r.modelo],
          ].map(([k, v]) => (
            <div key={k} className="rounded-xl bg-slate-50 p-3"><dt className="text-xs text-slate-500">{k}</dt><dd className="mt-0.5 font-semibold text-slate-800">{v}</dd></div>
          ))}
        </dl>
        {r.perfil && (<div className="mt-5"><div className="mb-1 text-[13px] font-semibold text-slate-800">Perfil de curvatura</div><PerfilChart perfil={r.perfil} alto={190} /></div>)}
      </div>
    </div>
  );
}

export default function Historial({ datos }) {
  const hoy = new Date();
  const inicial = { est: [], desde: diaISO(new Date(hoy.getTime() - 6 * 864e5)), hasta: diaISO(hoy), defecto: "", veredicto: "todos" };
  const [f, setF] = useState(inicial);
  const [pag, setPag] = useState(0);
  const [sel, setSel] = useState(null);
  const set = (k, v) => { setF((x) => ({ ...x, [k]: v })); setPag(0); };
  const toggleEst = (st) => set("est", f.est.includes(st) ? f.est.filter((s) => s !== st) : [...f.est, st]);

  const filas = useMemo(() => datos.filter((r) => {
    const d = diaISO(r.fecha);
    return (!f.est.length || f.est.includes(r.estacion)) && (!f.defecto || r.defecto === f.defecto)
      && (f.veredicto === "todos" || r.veredicto === f.veredicto) && (!f.desde || d >= f.desde) && (!f.hasta || d <= f.hasta);
  }).slice().reverse(), [datos, f]);

  const paginas = Math.max(1, Math.ceil(filas.length / POR_PAGINA));
  const vista = filas.slice(pag * POR_PAGINA, (pag + 1) * POR_PAGINA);
  const nDef = filas.filter((r) => r.veredicto !== "OK").length;

  const exportar = () => {
    const csv = ["fecha,estacion,pieza,veredicto,defecto,confianza,curvatura_mm",
      ...filas.map((r) => [r.fecha.toISOString(), r.estacion, r.pieza, r.veredicto, nombreDefecto(r.defecto).replace("—", ""), r.confianza.toFixed(3), r.curvatura_mm ?? ""].join(","))].join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
    a.download = `historial_${f.desde}_${f.hasta}.csv`; a.click();
  };

  return (
    <div className="space-y-5">
      <Card className="p-5">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-slate-800"><Filter size={16} className="text-brand-600" /> Filtros</div>
          <button onClick={() => { setF(inicial); setPag(0); }} className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800"><RotateCcw size={13} /> Limpiar</button>
        </div>
        <div className="grid grid-cols-[auto_1fr_1fr_1.4fr_auto] items-end gap-4 max-xl:grid-cols-2 max-sm:grid-cols-1">
          <Campo etiqueta="Estación">
            <div className="flex gap-2">
              {Object.keys(ESTACIONES).map((st) => (
                <button key={st} onClick={() => toggleEst(st)}
                  className={`h-10 rounded-xl border px-3 text-[13px] font-semibold transition ${f.est.includes(st) ? "border-transparent text-white" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"}`}
                  style={f.est.includes(st) ? { background: ESTACIONES[st].color } : {}}>
                  {st}
                </button>
              ))}
            </div>
          </Campo>
          <Campo etiqueta="Desde"><input type="date" className={inputCls} value={f.desde} onChange={(e) => set("desde", e.target.value)} /></Campo>
          <Campo etiqueta="Hasta"><input type="date" className={inputCls} value={f.hasta} onChange={(e) => set("hasta", e.target.value)} /></Campo>
          <Campo etiqueta="Defecto">
            <select className={inputCls} value={f.defecto} onChange={(e) => set("defecto", e.target.value)}>
              <option value="">Todos los defectos</option>
              {Object.keys(ESTACIONES).filter((st) => DEFECTOS.some((d) => d.estaciones[0] === st)).map((st) => (
                <optgroup key={st} label={st === "PC08" ? "PC08 · Enderezado" : "PC10 / PC12 · Montaje e Inyectado"}>
                  {DEFECTOS.filter((d) => d.estaciones[0] === st).map((d) => (
                    <option key={d.id} value={d.id}>{d.nombre}{d.estaciones.length > 1 ? ` (${d.estaciones.join(" y ")})` : ""}</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </Campo>
          <Campo etiqueta="Veredicto">
            <Segmentado valor={f.veredicto} onChange={(v) => set("veredicto", v)}
              opciones={[{ valor: "todos", etiqueta: "Todos" }, { valor: "OK", etiqueta: "OK" }, { valor: "DEFECTO", etiqueta: "Defecto" }]} />
          </Campo>
        </div>
      </Card>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
          <div className="text-[13px] text-slate-600">
            <b className="text-slate-900">{filas.length}</b> inspecciones · <b className="text-bad-500">{nDef}</b> con defecto
            {f.defecto && <> · filtrando <b className="text-slate-900">{nombreDefecto(f.defecto)}</b></>}
          </div>
          <Boton onClick={exportar}><Download size={15} /> Exportar CSV</Boton>
        </div>
        <div className="scroll-fino overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="border-y border-slate-100 bg-slate-50/70 text-left text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                <th className="px-5 py-2.5">Pieza</th><th className="px-3 py-2.5">Fecha</th><th className="px-3 py-2.5">Estación</th>
                <th className="px-3 py-2.5">Veredicto</th><th className="px-3 py-2.5">Defecto</th><th className="px-3 py-2.5 text-right">Confianza</th><th className="px-5 py-2.5 text-right">Curvatura</th>
              </tr>
            </thead>
            <tbody>
              {vista.map((r) => (
                <tr key={r.id} onClick={() => setSel(r)} className="cursor-pointer border-b border-slate-100 transition hover:bg-brand-50/50">
                  <td className="px-5 py-2.5"><div className="flex items-center gap-3"><img src={IMAGENES[r.imagen]} alt="" className="h-7 w-16 rounded object-cover" /><span className="font-semibold text-slate-800">{r.pieza}</span></div></td>
                  <td className="px-3 py-2.5 whitespace-nowrap text-slate-600">{fechaHora(r.fecha)}</td>
                  <td className="px-3 py-2.5"><EstacionBadge st={r.estacion} /></td>
                  <td className="px-3 py-2.5"><VeredictoPill v={r.veredicto} /></td>
                  <td className="px-3 py-2.5 text-slate-700">{nombreDefecto(r.defecto)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-slate-600">{pct(r.confianza)}</td>
                  <td className={`px-5 py-2.5 text-right font-semibold tabular-nums ${r.curvatura_mm > 1 ? "text-bad-500" : "text-slate-700"}`}>{r.curvatura_mm != null ? `${r.curvatura_mm.toFixed(2)} mm` : "—"}</td>
                </tr>
              ))}
              {!vista.length && <tr><td colSpan={7} className="p-10 text-center text-slate-500">No hay inspecciones con esos filtros.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between px-5 py-3 text-xs text-slate-500">
          <span>Página {pag + 1} de {paginas}</span>
          <div className="flex gap-2">
            <Boton className="!px-2" disabled={pag === 0} onClick={() => setPag(pag - 1)}><ChevronLeft size={16} /></Boton>
            <Boton className="!px-2" disabled={pag >= paginas - 1} onClick={() => setPag(pag + 1)}><ChevronRight size={16} /></Boton>
          </div>
        </div>
      </Card>
      <Detalle r={sel} onCerrar={() => setSel(null)} />
    </div>
  );
}
