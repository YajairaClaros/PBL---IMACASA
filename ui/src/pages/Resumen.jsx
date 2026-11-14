import { AlertTriangle, ArrowRight, BarChart3, CheckCircle2, Gauge, Ruler, ScanSearch, Siren, Wrench } from "lucide-react";
import { useMemo } from "react";
import { Anillo, CurvaturaScatter, PorHoraChart } from "../components/Graficas";
import { Card, CardHeader, EstacionBadge, VeredictoPill } from "../components/ui";
import { ACCIONES, ESTACIONES, IMAGENES, LIMITE_MM, nombreDefecto } from "../lib/catalogo";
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
  const fuera = pc08.filter((r) => r.puntos.torcido.valor > LIMITE_MM);
  const reint = pc08.filter((r) => r.intento > 1);
  const recuperadas = reint.filter((r) => r.puntos.torcido.valor <= LIMITE_MM);
  const curvProm = pc08.length ? pc08.reduce((a, r) => a + r.puntos.torcido.valor, 0) / pc08.length : 0;

  const porHora = useMemo(() => {
    const ahora = new Date(), filas = [];
    for (let k = 11; k >= 0; k--) {
      const h = new Date(ahora.getTime() - k * 3600e3);
      const del = datos.filter((r) => r.fecha.getHours() === h.getHours() && r.fecha.toDateString() === h.toDateString());
      filas.push({ h: `${String(h.getHours()).padStart(2, "0")}:00`, OK: del.filter((r) => r.veredicto !== "DEFECTO").length, Defecto: del.filter((r) => r.veredicto === "DEFECTO").length });
    }
    return filas;
  }, [datos]);

  const curv = useMemo(() => datos.filter((r) => r.estacion === "PC08").slice(-60).map((r, i) => ({ i: i + 1, mm: r.puntos.torcido.valor })), [datos]);
  const alertas = datos.filter((r) => r.veredicto === "DEFECTO").slice(-6).reverse();

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-4 gap-5 max-xl:grid-cols-2 max-sm:grid-cols-1">
        <Kpi icono={ScanSearch} etiqueta="Inspecciones hoy" valor={hoy.length} detalle="Las tres estaciones" />
        <Kpi icono={AlertTriangle} etiqueta="Con defecto" valor={hoy.length ? pct(def.length / hoy.length) : "—"} detalle={`${def.length} piezas hoy`} tono="bad" />
        <Kpi icono={Ruler} etiqueta="Torcidas (> 1 mm)" valor={fuera.length} detalle={`de ${pc08.length} medidas en PC08 · promedio ${curvProm.toFixed(2)} mm`} tono="amber" />
        <Kpi icono={Wrench} etiqueta="Recuperadas al re-enderezar" valor={reint.length ? pct(recuperadas.length / reint.length, 0) : "—"} detalle={`${recuperadas.length} de ${reint.length} piezas que volvieron`} tono="ok" />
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
                <div className="flex items-center gap-2.5"><EstacionBadge st={e.codigo} grande /><span className="font-semibold text-slate-900">{e.nombre}</span></div>
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${e.propia ? "bg-ok-50 text-ok-600" : "bg-indigo-50 text-indigo-600"}`}>{e.propia ? "Conectada" : "Datos de ejemplo"}</span>
              </div>
              <div className="flex items-center gap-5 px-5 py-4">
                <Anillo valor={tasa / 0.3} color={tasa > 0.15 ? "#dc2626" : "#3f7566"} tam={74}><span className="text-sm font-bold text-slate-800">{pct(tasa, 0)}</span></Anillo>
                <div className="grid flex-1 grid-cols-2 gap-3">
                  <div><div className="text-xl font-bold text-slate-900 tabular-nums">{h.length}</div><div className="text-xs text-slate-500">inspeccionadas</div></div>
                  <div><div className="text-xl font-bold text-bad-500 tabular-nums">{d}</div><div className="text-xs text-slate-500">con defecto</div></div>
                </div>
              </div>
              <div className="flex items-center gap-3 border-t border-slate-100 bg-slate-50/60 px-5 py-3">
                <img src={IMAGENES[ult.imagen]} alt="" className="h-9 w-24 rounded-md object-cover" />
                <div className="min-w-0 flex-1 text-xs"><div className="font-semibold text-slate-700">{ult.pieza}</div><div className="text-slate-500">{hora(ult.fecha)} · {ACCIONES[ult.accion].corto}</div></div>
                <VeredictoPill v={ult.veredicto} />
                <button onClick={() => irA("estacion", e.codigo)} className="grid size-8 place-items-center rounded-lg text-slate-500 hover:bg-white hover:text-brand-600" title="Abrir estación"><ArrowRight size={16} /></button>
              </div>
            </Card>
          );
        })}
      </div>

      <div className="grid grid-cols-[1.4fr_1fr] gap-5 max-xl:grid-cols-1">
        <Card>
          <CardHeader icono={Gauge} titulo="Curvatura medida · PC08" subtitulo="Últimas 60 piezas · cada punto es un machete" />
          <div className="px-3 pb-4"><CurvaturaScatter datos={curv} /></div>
        </Card>
        <Card>
          <CardHeader icono={BarChart3} titulo="Inspecciones por hora" subtitulo="Últimas 12 h · todas las estaciones" />
          <div className="px-3 pb-4"><PorHoraChart datos={porHora} /></div>
        </Card>
      </div>

      <Card>
        <CardHeader icono={Siren} titulo="Últimas piezas con defecto" accion={<button onClick={() => irA("defectos")} className="text-xs font-semibold text-brand-600 hover:underline">Ver análisis de defectos</button>} />
        <ul className="grid grid-cols-3 gap-2 px-3 pb-3 max-xl:grid-cols-1">
          {alertas.map((r) => (
            <li key={r.id} className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-slate-50">
              <img src={IMAGENES[r.imagen]} alt="" className="h-8 w-20 rounded-md object-cover" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13px] font-semibold text-slate-800">{r.defectos.map(nombreDefecto).join(", ")}</div>
                <div className="text-xs text-slate-500">{r.pieza} · {hora(r.fecha)}</div>
              </div>
              <EstacionBadge st={r.estacion} />
            </li>
          ))}
          {!alertas.length && <li className="flex items-center gap-2 p-4 text-sm text-slate-500"><CheckCircle2 size={16} /> Sin defectos</li>}
        </ul>
      </Card>
    </div>
  );
}
