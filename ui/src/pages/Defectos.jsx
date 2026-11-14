import { BarChart3, Crosshair, Ruler, Wrench } from "lucide-react";
import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { COLOR_DEFECTO, MacheteSuperior } from "../components/MacheteDiagrama";
import { Card, CardHeader } from "../components/ui";
import { defectoPorId, defectosDe, LIMITE_MM, METODOS } from "../lib/catalogo";
import { pct } from "../lib/util";

const eje = { fontSize: 11, fill: "#64748b" };
const tip = { contentStyle: { borderRadius: 12, border: "1px solid #e2e8f0", fontSize: 12 } };

export default function Defectos({ datos }) {
  const pc08 = useMemo(() => datos.filter((r) => r.estacion === "PC08"), [datos]);
  const [sel, setSel] = useState(null);

  const pareto = useMemo(() => {
    const filas = defectosDe("PC08").map((d) => ({ id: d.id, nombre: d.nombre, n: pc08.filter((r) => r.puntos[d.id]?.estado === "defecto").length }));
    filas.sort((a, b) => b.n - a.n);
    const total = filas.reduce((a, f) => a + f.n, 0) || 1;
    let acc = 0;
    return filas.map((f) => ({ ...f, acum: Math.round(((acc += f.n) / total) * 100) }));
  }, [pc08]);

  // Todas las marcas de superficie sobre un solo machete: dónde se concentran los defectos
  const mapa = useMemo(() => {
    const puntos = {};
    for (const d of ["golpes", "huellas", "poros", "pulido", "quemada"]) {
      puntos[d] = { estado: "defecto", marcas: pc08.flatMap((r) => (r.puntos[d].estado === "defecto" ? r.puntos[d].marcas : [])) };
    }
    puntos.torcido = { estado: "ok", perfil: [0] };
    return { puntos };
  }, [pc08]);

  const histo = useMemo(() => {
    const cubos = Array.from({ length: 12 }, (_, i) => ({ rango: (i * 0.2).toFixed(1), n: 0, desde: i * 0.2 }));
    pc08.filter((r) => r.intento === 1).forEach((r) => { const k = Math.min(11, Math.floor(r.puntos.torcido.valor / 0.2)); cubos[k].n++; });
    return cubos;
  }, [pc08]);

  const reint = pc08.filter((r) => r.intento > 1);
  const pares = reint.map((r) => ({ antes: pc08.find((x) => x.pieza === r.pieza && x.intento === r.intento - 1)?.puntos.torcido.valor, ahora: r.puntos.torcido.valor })).filter((p) => p.antes);
  const prom = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-[1fr_1.25fr] gap-5 max-xl:grid-cols-1">
        <Card>
          <CardHeader icono={BarChart3} titulo="Pareto de defectos · PC08" subtitulo="Últimos 3 días · toca una barra para ver dónde aparece" />
          <div className="px-3 pb-4">
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={pareto} margin={{ top: 8, right: 8, left: -14, bottom: 46 }} onClick={(e) => e?.activePayload && setSel(e.activePayload[0].payload.id)}>
                <CartesianGrid vertical={false} stroke="#eef2f0" />
                <XAxis dataKey="nombre" tick={{ ...eje, fill: "#334155" }} tickLine={false} axisLine={false} interval={0} angle={-28} textAnchor="end" />
                <YAxis tick={eje} tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip {...tip} cursor={{ fill: "#f8fafc" }} formatter={(v, k, p) => [`${v} piezas · ${p.payload.acum} % acumulado`, "Defecto"]} />
                <Bar dataKey="n" radius={[6, 6, 0, 0]} isAnimationActive={false} label={{ position: "top", fontSize: 11, fill: "#475569" }} className="cursor-pointer">
                  {pareto.map((p) => <Cell key={p.id} fill={COLOR_DEFECTO[p.id]} opacity={!sel || sel === p.id ? 1 : 0.3} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card>
          <CardHeader icono={Crosshair} titulo="Dónde aparecen en el machete" subtitulo={sel ? `Solo ${defectoPorId[sel].nombre} · toca de nuevo la barra para ver todos` : "Todas las marcas de superficie de los últimos 3 días"}
            accion={sel && <button onClick={() => setSel(null)} className="text-xs font-semibold text-brand-600 hover:underline">Ver todos</button>} />
          <div className="px-5 pb-3"><MacheteSuperior r={mapa} resaltar={sel} etiqueta={false} /></div>
          <div className="flex flex-wrap gap-2 px-5 pb-5">
            {["golpes", "huellas", "poros", "pulido", "quemada"].map((id) => (
              <button key={id} onClick={() => setSel(sel === id ? null : id)}
                className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${sel === id ? "border-slate-800 text-slate-900" : "border-slate-200 text-slate-600"}`}>
                <span className="size-2.5 rounded-full" style={{ background: COLOR_DEFECTO[id] }} />{defectoPorId[id].nombre} · {METODOS[defectoPorId[id].metodo].corto}
              </button>
            ))}
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-[1.4fr_1fr] gap-5 max-xl:grid-cols-1">
        <Card>
          <CardHeader icono={Ruler} titulo="Distribución de la curvatura (primer intento)" subtitulo="Cuántas piezas llegan con cada nivel de torcido" />
          <div className="px-3 pb-4">
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={histo} margin={{ top: 8, right: 8, left: -14, bottom: 0 }} barCategoryGap="12%">
                <CartesianGrid vertical={false} stroke="#eef2f0" />
                <XAxis dataKey="rango" tick={eje} tickLine={false} axisLine={false} tickFormatter={(v) => `${v}`} label={{ value: "mm", position: "insideBottomRight", offset: -2, fontSize: 11, fill: "#64748b" }} />
                <YAxis tick={eje} tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip {...tip} formatter={(v) => [v, "Piezas"]} labelFormatter={(l) => `${l}–${(+l + 0.2).toFixed(1)} mm`} />
                <ReferenceLine x="1.0" stroke="#dc2626" strokeDasharray="6 4" label={{ value: "límite", position: "top", fill: "#dc2626", fontSize: 11 }} />
                <Bar dataKey="n" radius={[5, 5, 0, 0]} isAnimationActive={false}>
                  {histo.map((h) => <Cell key={h.rango} fill={h.desde >= LIMITE_MM ? "#dc2626" : "#3f7566"} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card>
          <CardHeader icono={Wrench} titulo="Efecto del re-enderezado" subtitulo="Piezas que volvieron a la estación" />
          <div className="grid grid-cols-2 gap-3 px-5 pb-5">
            <div className="rounded-xl bg-slate-50 p-4"><div className="text-xs text-slate-500">Promedio antes</div><div className="text-2xl font-bold text-bad-500 tabular-nums">{prom(pares.map((p) => p.antes)).toFixed(2)} mm</div></div>
            <div className="rounded-xl bg-slate-50 p-4"><div className="text-xs text-slate-500">Promedio después</div><div className="text-2xl font-bold text-ok-600 tabular-nums">{prom(pares.map((p) => p.ahora)).toFixed(2)} mm</div></div>
            <div className="col-span-2 rounded-xl bg-brand-50 p-4 text-[13px] text-brand-800">
              <b className="text-lg">{pares.length ? pct(pares.filter((p) => p.ahora <= LIMITE_MM).length / pares.length, 0) : "—"}</b> de las piezas quedan dentro de 1 mm en el segundo intento ({pares.length} piezas).
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
