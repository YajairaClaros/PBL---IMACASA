import { Camera, Clock, Cpu, Flame, Info, Ruler, ScanLine } from "lucide-react";
import { useEffect, useState } from "react";
import { Anillo, PerfilChart } from "../components/Graficas";
import { VistaLateral, VistaSuperior } from "../components/MacheteView";
import { Card, CardHeader, nombreDefecto, Segmentado } from "../components/ui";
import { ESTACIONES, IMAGENES, LIMITE_MM } from "../lib/catalogo";
import { hora, pct } from "../lib/util";

export default function EnVivo({ datos, estacion }) {
  const e = ESTACIONES[estacion];
  const lista = datos.filter((r) => r.estacion === estacion);
  const [fijada, setFijada] = useState(null);
  const [camara, setCamara] = useState("superior");
  const [mapa, setMapa] = useState(true);
  useEffect(() => setFijada(null), [estacion]);

  const r = (fijada && lista.find((x) => x.id === fijada)) || lista.at(-1);
  const ok = r.veredicto === "OK";
  const fuera = r.curvatura_mm > LIMITE_MM;

  return (
    <div className="space-y-5">
      {!e.propia && (
        <div className="flex items-center gap-2 rounded-xl border border-indigo-100 bg-indigo-50 px-4 py-3 text-[13px] text-indigo-700">
          <Info size={16} /> Estación a cargo de {e.equipo}. Se muestran datos de ejemplo con el mismo formato de API hasta que conecten su servicio.
        </div>
      )}

      <div className="grid grid-cols-[1.75fr_1fr] gap-5 max-xl:grid-cols-1">
        <Card>
          <CardHeader
            icono={Camera}
            titulo="Imagen entrante"
            subtitulo={`${r.pieza} · recibida ${hora(r.fecha)}${fijada ? " · pieza fijada" : ""}`}
            accion={
              <div className="flex items-center gap-2">
                {e.propia && (
                  <Segmentado tam="sm" valor={camara} onChange={setCamara}
                    opciones={[{ valor: "superior", etiqueta: "Superior" }, { valor: "lateral", etiqueta: "Lateral" }]} />
                )}
                {camara === "superior" && (
                  <button onClick={() => setMapa(!mapa)}
                    className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${mapa ? "bg-orange-50 text-orange-600" : "bg-slate-100 text-slate-500"}`}>
                    <Flame size={14} /> Mapa de anomalía
                  </button>
                )}
              </div>
            }
          />
          <div className="px-5 pb-5">
            <div key={r.id} className="entra">
              {camara === "superior" || !e.propia ? <VistaSuperior r={r} mapa={mapa} /> : <VistaLateral r={r} />}
            </div>
            {e.propia && (
              <div className="mt-5">
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-[13px] font-semibold text-slate-800">Perfil de curvatura a lo largo de la hoja</span>
                  <span className="text-xs text-slate-500">separación entre la hoja y el mármol</span>
                </div>
                <PerfilChart perfil={r.perfil} alto={camara === "lateral" ? 210 : 290} />
              </div>
            )}
          </div>
        </Card>

        <div className="flex flex-col gap-5">
          <Card className={`overflow-hidden border-0 ${ok ? "bg-gradient-to-br from-ok-500 to-emerald-700" : "bg-gradient-to-br from-bad-500 to-rose-700"} text-white`}>
            <div key={r.id} className="entra p-6">
              <div className="text-xs font-semibold tracking-widest uppercase opacity-80">Veredicto · {e.codigo} {e.nombre}</div>
              <div className="mt-2 text-5xl font-black tracking-tight">{ok ? "OK" : "DEFECTO"}</div>
              <div className="mt-1 text-lg font-semibold opacity-95">{ok ? "Pieza aprobada" : nombreDefecto(r.defecto)}</div>
            </div>
          </Card>

          <Card className="p-5">
            <div className="flex items-center gap-5">
              <Anillo valor={r.confianza} color={ok ? "#16a34a" : "#dc2626"} tam={86} grosor={8}>
                <span className="text-base font-bold text-slate-900">{pct(r.confianza, 0)}</span>
              </Anillo>
              <div>
                <div className="text-[13px] font-semibold text-slate-800">Confianza del modelo</div>
                <div className="mt-0.5 text-xs text-slate-500">Qué tan seguro está el sistema del veredicto. Bajo 80 % se pide revisión humana.</div>
              </div>
            </div>
            {e.propia && (
              <div className="mt-5 rounded-xl bg-slate-50 p-4">
                <div className="flex items-baseline justify-between">
                  <span className="flex items-center gap-1.5 text-[13px] font-semibold text-slate-700"><Ruler size={15} /> Curvatura máxima</span>
                  <span className={`text-2xl font-bold tabular-nums ${fuera ? "text-bad-500" : "text-ok-600"}`}>{r.curvatura_mm.toFixed(2)} <span className="text-sm">mm</span></span>
                </div>
                <div className="relative mt-3 h-2.5 rounded-full bg-slate-200">
                  <div className={`h-full rounded-full ${fuera ? "bg-bad-500" : "bg-ok-500"}`} style={{ width: `${Math.min(100, (r.curvatura_mm / 2) * 100)}%` }} />
                  <div className="absolute -top-1 h-4.5 w-0.5 bg-slate-800" style={{ left: "50%" }} />
                </div>
                <div className="mt-1.5 flex justify-between text-[11px] text-slate-500"><span>0 mm</span><span className="font-semibold text-slate-700">límite 1 mm</span><span>2 mm</span></div>
              </div>
            )}
            <dl className="mt-5 grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl border border-slate-100 p-3"><dt className="flex items-center gap-1 text-slate-500"><Cpu size={13} /> Modelo</dt><dd className="mt-1 font-semibold text-slate-800">{r.modelo}</dd></div>
              <div className="rounded-xl border border-slate-100 p-3"><dt className="flex items-center gap-1 text-slate-500"><Clock size={13} /> Procesado en</dt><dd className="mt-1 font-semibold text-slate-800">{r.latencia_ms} ms</dd></div>
            </dl>
          </Card>
        </div>
      </div>

      <Card>
        <CardHeader icono={ScanLine} titulo="Últimas piezas" subtitulo="Toca una pieza para fijarla en pantalla"
          accion={fijada && <button onClick={() => setFijada(null)} className="text-xs font-semibold text-brand-600 hover:underline">Volver a la más reciente</button>} />
        <div className="scroll-fino flex gap-3 overflow-x-auto px-5 pb-5">
          {lista.slice(-14).reverse().map((x) => (
            <button key={x.id} onClick={() => setFijada(x.id)}
              className={`w-40 shrink-0 rounded-xl border p-2 text-left transition hover:shadow-md ${x.id === r.id ? "border-brand-500 ring-4 ring-brand-100" : "border-slate-200"} ${x.veredicto === "OK" ? "" : "bg-bad-50/50"}`}>
              <img src={IMAGENES[x.imagen]} alt="" className="h-10 w-full rounded-md object-cover" />
              <div className="mt-2 flex items-center justify-between">
                <span className={`text-xs font-bold ${x.veredicto === "OK" ? "text-ok-600" : "text-bad-500"}`}>{x.veredicto === "OK" ? "OK" : "Defecto"}</span>
                <span className="text-[11px] text-slate-400 tabular-nums">{hora(x.fecha)}</span>
              </div>
              <div className="truncate text-[11px] text-slate-500">{x.defecto ? nombreDefecto(x.defecto) : x.curvatura_mm != null ? `${x.curvatura_mm.toFixed(2)} mm` : x.pieza}</div>
            </button>
          ))}
        </div>
      </Card>
    </div>
  );
}
