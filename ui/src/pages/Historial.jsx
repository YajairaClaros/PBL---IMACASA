import { Check, ChevronLeft, ChevronRight, CircleDashed, Download, Filter, RotateCcw, X } from "lucide-react";
import { useMemo, useState } from "react";
import { MacheteLateral, MacheteSuperior } from "../components/MacheteDiagrama";
import { Boton, Campo, Card, EstacionBadge, inputCls, Segmentado } from "../components/ui";
import { ACCIONES, DEFECTOS, defectosDe, ESTACIONES, IMAGENES, nombreDefecto } from "../lib/catalogo";
import { diaISO, fechaHora } from "../lib/util";

const POR_PAGINA = 12;
const CHIP = { ok: "bg-ok-100 text-ok-600", warn: "bg-amber-100 text-amber-700", bad: "bg-bad-100 text-bad-500", neutral: "bg-slate-100 text-slate-600" };

function Detalle({ r, datos, onCerrar }) {
  if (!r) return null;
  const previo = r.intento > 1 ? datos.find((x) => x.pieza === r.pieza && x.intento === r.intento - 1) : null;
  return (
    <div className="fixed inset-0 z-30 flex justify-end bg-slate-900/30 backdrop-blur-[2px]" onClick={onCerrar}>
      <div className="entra h-full w-full max-w-2xl overflow-y-auto bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-start justify-between">
          <div>
            <div className="flex items-center gap-2"><EstacionBadge st={r.estacion} grande /><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${CHIP[ACCIONES[r.accion].tono]}`}>{ACCIONES[r.accion].nombre}</span></div>
            <h2 className="mt-3 text-xl font-bold text-slate-900">{r.pieza}{r.intento > 1 ? ` · intento ${r.intento}` : ""}</h2>
            <p className="text-sm text-slate-500">{r.fecha.toLocaleString("es-SV")} · {r.modelo.nombre} · lote {r.lote} · {r.operador}</p>
          </div>
          <button onClick={onCerrar} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"><X size={18} /></button>
        </div>
        {r.estacion === "PC08" ? (
          <>
            <MacheteSuperior r={r} />
            <div className="mt-3"><MacheteLateral r={r} previo={previo?.puntos.torcido} /></div>
          </>
        ) : <img src={IMAGENES[r.imagen]} alt="" className="w-full rounded-xl" />}
        <ul className="mt-5 grid grid-cols-2 gap-2">
          {Object.entries(r.puntos).map(([id, v]) => (
            <li key={id} className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-[13px]">
              {v.estado === "ok" ? <Check size={16} className="text-ok-600" /> : v.estado === "defecto" ? <X size={16} className="text-bad-500" /> : <CircleDashed size={16} className="text-amber-500" />}
              <span className="flex-1 font-medium text-slate-700">{nombreDefecto(id)}</span>
              <span className="text-xs text-slate-500 tabular-nums">{v.valor != null ? `${v.valor.toFixed(2)} mm` : v.estado === "pendiente" ? "pendiente" : ""}</span>
            </li>
          ))}
        </ul>
        {r.registro && <p className="mt-4 rounded-xl bg-brand-50 p-3 text-[13px] text-brand-800">{r.registro.tipo === "confirmo" ? "Decisión confirmada" : "Marcado como error del sistema"} por {r.registro.por}.</p>}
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
    return (!f.est.length || f.est.includes(r.estacion)) && (!f.defecto || r.defectos.includes(f.defecto))
      && (f.veredicto === "todos" || r.veredicto === f.veredicto) && (!f.desde || d >= f.desde) && (!f.hasta || d <= f.hasta);
  }).slice().reverse(), [datos, f]);

  const paginas = Math.max(1, Math.ceil(filas.length / POR_PAGINA));
  const vista = filas.slice(pag * POR_PAGINA, (pag + 1) * POR_PAGINA);
  const nDef = filas.filter((r) => r.veredicto === "DEFECTO").length;

  const exportar = () => {
    const csv = ["fecha,estacion,pieza,intento,veredicto,accion,defectos,curvatura_mm",
      ...filas.map((r) => [r.fecha.toISOString(), r.estacion, r.pieza, r.intento, r.veredicto, r.accion, `"${r.defectos.map(nombreDefecto).join("; ")}"`, r.puntos.torcido?.valor ?? ""].join(","))].join("\n");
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
                  style={f.est.includes(st) ? { background: ESTACIONES[st].color } : {}}>{st}</button>
              ))}
            </div>
          </Campo>
          <Campo etiqueta="Desde"><input type="date" className={inputCls} value={f.desde} onChange={(e) => set("desde", e.target.value)} /></Campo>
          <Campo etiqueta="Hasta"><input type="date" className={inputCls} value={f.hasta} onChange={(e) => set("hasta", e.target.value)} /></Campo>
          <Campo etiqueta="Defecto">
            <select className={inputCls} value={f.defecto} onChange={(e) => set("defecto", e.target.value)}>
              <option value="">Todos los defectos</option>
              <optgroup label="PC08 · Enderezado">{defectosDe("PC08").map((d) => <option key={d.id} value={d.id}>{d.nombre}</option>)}</optgroup>
              <optgroup label="PC10 / PC12 · Montaje e Inyectado">
                {DEFECTOS.filter((d) => !d.estaciones.includes("PC08")).map((d) => <option key={d.id} value={d.id}>{d.nombre} ({d.estaciones.join(" y ")})</option>)}
              </optgroup>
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
                <th className="px-3 py-2.5">Resultado</th><th className="px-3 py-2.5">Defectos</th><th className="px-5 py-2.5 text-right">Curvatura</th>
              </tr>
            </thead>
            <tbody>
              {vista.map((r) => (
                <tr key={r.id} onClick={() => setSel(r)} className="cursor-pointer border-b border-slate-100 transition hover:bg-brand-50/50">
                  <td className="px-5 py-2.5"><div className="flex items-center gap-3"><img src={IMAGENES[r.imagen]} alt="" className="h-7 w-16 rounded object-cover" />
                    <span className="font-semibold text-slate-800">{r.pieza}</span>{r.intento > 1 && <span className="rounded bg-amber-100 px-1.5 text-[10px] font-bold text-amber-700">#{r.intento}</span>}</div></td>
                  <td className="px-3 py-2.5 whitespace-nowrap text-slate-600">{fechaHora(r.fecha)}</td>
                  <td className="px-3 py-2.5"><EstacionBadge st={r.estacion} /></td>
                  <td className="px-3 py-2.5"><span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${CHIP[ACCIONES[r.accion].tono]}`}>{ACCIONES[r.accion].corto}</span></td>
                  <td className="px-3 py-2.5 text-slate-700">{r.defectos.length ? r.defectos.map(nombreDefecto).join(", ") : "—"}</td>
                  <td className={`px-5 py-2.5 text-right font-semibold tabular-nums ${r.puntos.torcido?.valor > 1 ? "text-bad-500" : "text-slate-700"}`}>{r.puntos.torcido ? `${r.puntos.torcido.valor.toFixed(2)} mm` : "—"}</td>
                </tr>
              ))}
              {!vista.length && <tr><td colSpan={6} className="p-10 text-center text-slate-500">No hay inspecciones con esos filtros.</td></tr>}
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
      <Detalle r={sel} datos={datos} onCerrar={() => setSel(null)} />
    </div>
  );
}
