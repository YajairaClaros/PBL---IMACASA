import { AlertTriangle, ArrowRight, BarChart3, CheckCircle2, Gauge, Ruler, ScanSearch, Siren } from "lucide-react";
import { useMemo } from "react";
import { Anillo, CurvaturaScatter, DefectosChart, PorHoraChart } from "../components/Graficas";
import { Card, CardHeader, EstacionBadge, nombreDefecto, VeredictoPill } from "../components/ui";
import { ESTACIONES, IMAGENES, LIMITE_MM } from "../lib/catalogo";
import { esHoy, hora, pct } from "../lib/util";

function Kpi({ icono: Icono, etiqueta, valor, detalle, tono = "brand" }) {
  const t = { brand: "bg-brand-50 text-brand-600", bad: "bg-bad-50 text-bad-500", ok: "bg-ok-50 text-ok-600", amber: "bg-amber-50 text-amber-600" }[tono];
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between">
        <span className="text-[13px] font-medium text-slate-500">{etiqueta}</span>
        <span className={`grid size-9 place-items-center rounded-xl ${t}`}><Icono size={18} /></span>
      </div>
      <div className="mt-3 text-[28px] leading-none font-bold tracking-tight text-slate-900 tabular-nums">{valor}</div>
      <div className="mt-2 text-xs text-slate-500">{detalle}</div>
    </Card>
  );
}

export default function Resumen({ datos, irA }) {
  const hoy = useMemo(() => datos.filter((r) => esHoy(r.fecha)), [datos]);
  const def = hoy.filter((r) => r.veredicto === "DEFECTO");
  const pc08 = hoy.filter((r) => r.estacion === "PC08");
  const fuera = pc08.filter((r) => r.curvatura_mm > LIMITE_MM);
  const curvProm = pc08.length ? pc08.reduce((a, r) => a + r.curvatura_mm, 0) / pc08.length : 0;

  const porHora = useMemo(() => {
    const ahora = new Date(), filas = [];
    for (let k = 11; k >= 0; k--) {
      const h = new Date(ahora.getTime() - k * 3600e3);
      const del = datos.filter((r) => r.fecha.getHours() === h.getHours() && r.fecha.toDateString() === h.toDateString());
      filas.push({ h: `${String(h.getHours()).padStart(2, "0")}:00`, OK: del.filter((r) => r.veredicto === "OK").length, Defecto: del.filter((r) => r.veredicto !== "OK").length });
    }
    return filas;
  }, [datos]);

  const porDefecto = useMemo(() => {
    const m = {};
    datos.filter((r) => r.defecto).forEach((r) => (m[r.defecto] = (m[r.defecto] || 0) + 1));
    return Object.entries(m).map(([id, n]) => ({ nombre: nombreDefecto(id), n })).sort((a, b) => b.n - a.n);
  }, [datos]);

  const curv = useMemo(() => datos.filter((r) => r.estacion === "PC08").slice(-60).map((r, i) => ({ i: i + 1, mm: r.curvatura_mm, pieza: r.pieza })), [datos]);
  const alertas = datos.filter((r) => r.veredicto === "DEFECTO").slice(-6).reverse();

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-4 gap-5 max-xl:grid-cols-2 max-sm:grid-cols-1">
        <Kpi icono={ScanSearch} etiqueta="Inspecciones hoy" valor={hoy.length} detalle="Las tres estaciones" />
        <Kpi icono={AlertTriangle} etiqueta="Tasa de defectos" valor={hoy.length ? pct(def.length / hoy.length) : "—"} detalle={`${def.length} piezas con defecto`} tono="bad" />
        <Kpi icono={Ruler} etiqueta="Fuera de norma (>1 mm)" valor={fuera.length} detalle={`de ${pc08.length} piezas medidas en PC08`} tono="amber" />
        <Kpi icono={Gauge} etiqueta="Curvatura promedio" valor={`${curvProm.toFixed(2)} mm`} detalle="Límite para exportación: 1.00 mm" tono="ok" />
      </div>

      <div className="grid grid-cols-3 gap-5 max-xl:grid-cols-1">
        {Object.values(ESTACIONES).map((e) => {
          const h = hoy.filter((r) => r.estacion === e.codigo);
          const d = h.filter((r) => r.veredicto === "DEFECTO").length;
          const tasa = h.length ? d / h.length : 0;
          const ult = datos.filter((r) => r.estacion === e.codigo).at(-1);
          return (
            <Card key={e.codigo} className="overflow-hidden">
              <div className="flex items-center justify-between px-5 pt-4">
                <div className="flex items-center gap-2.5">
                  <EstacionBadge st={e.codigo} grande />
                  <span className="font-semibold text-slate-900">{e.nombre}</span>
                </div>
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${e.propia ? "bg-ok-50 text-ok-600" : "bg-indigo-50 text-indigo-600"}`}>
                  {e.propia ? "Conectada" : "Datos de ejemplo"}
                </span>
              </div>
              <div className="flex items-center gap-5 px-5 py-4">
                <Anillo valor={tasa / 0.25} color={tasa > 0.12 ? "#dc2626" : "#3f7566"} tam={74}>
                  <span className="text-sm font-bold text-slate-800">{pct(tasa, 0)}</span>
                </Anillo>
                <div className="grid flex-1 grid-cols-2 gap-3 text-sm">
                  <div><div className="text-xl font-bold text-slate-900 tabular-nums">{h.length}</div><div className="text-xs text-slate-500">inspeccionadas</div></div>
                  <div><div className="text-xl font-bold text-bad-500 tabular-nums">{d}</div><div className="text-xs text-slate-500">con defecto</div></div>
                </div>
              </div>
              <div className="flex items-center gap-3 border-t border-slate-100 bg-slate-50/60 px-5 py-3">
                <img src={IMAGENES[ult.imagen]} alt="" className="h-9 w-24 rounded-md object-cover" />
                <div className="min-w-0 flex-1 text-xs">
                  <div className="font-semibold text-slate-700">{ult.pieza}</div>
                  <div className="text-slate-500">{hora(ult.fecha)}</div>
                </div>
                <VeredictoPill v={ult.veredicto} />
                <button onClick={() => irA("vivo", e.codigo)} className="grid size-8 place-items-center rounded-lg text-slate-500 hover:bg-white hover:text-brand-600" title="Ver en vivo">
                  <ArrowRight size={16} />
                </button>
              </div>
            </Card>
          );
        })}
      </div>

      <div className="grid grid-cols-[1.6fr_1fr] gap-5 max-xl:grid-cols-1">
        <Card>
          <CardHeader icono={BarChart3} titulo="Inspecciones por hora" subtitulo="Últimas 12 horas · todas las estaciones"
            accion={<div className="flex gap-3 text-xs text-slate-500"><span className="flex items-center gap-1.5"><i className="size-2.5 rounded-sm bg-brand-500" />OK</span><span className="flex items-center gap-1.5"><i className="size-2.5 rounded-sm bg-bad-500" />Defecto</span></div>} />
          <div className="px-3 pb-4"><PorHoraChart datos={porHora} /></div>
        </Card>
        <Card>
          <CardHeader icono={AlertTriangle} titulo="Defectos por tipo" subtitulo="Últimos 3 días" />
          <div className="px-3 pb-4"><DefectosChart datos={porDefecto} /></div>
        </Card>
      </div>

      <div className="grid grid-cols-[1.6fr_1fr] gap-5 max-xl:grid-cols-1">
        <Card>
          <CardHeader icono={Ruler} titulo="Curvatura medida · PC08" subtitulo="Últimas 60 piezas · cada punto es un machete" />
          <div className="px-3 pb-4"><CurvaturaScatter datos={curv} /></div>
        </Card>
        <Card>
          <CardHeader icono={Siren} titulo="Últimos rechazos" accion={<button onClick={() => irA("historial")} className="text-xs font-semibold text-brand-600 hover:underline">Ver historial</button>} />
          <ul className="divide-y divide-slate-100 px-2 pb-2">
            {alertas.map((r) => (
              <li key={r.id} className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-slate-50">
                <img src={IMAGENES[r.imagen]} alt="" className="h-8 w-20 rounded-md object-cover" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13px] font-semibold text-slate-800">{nombreDefecto(r.defecto)}</div>
                  <div className="text-xs text-slate-500">{r.pieza} · {hora(r.fecha)}</div>
                </div>
                <EstacionBadge st={r.estacion} />
              </li>
            ))}
            {!alertas.length && <li className="flex items-center gap-2 p-4 text-sm text-slate-500"><CheckCircle2 size={16} /> Sin rechazos</li>}
          </ul>
        </Card>
      </div>
    </div>
  );
}
