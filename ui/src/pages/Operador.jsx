import { Maximize2, Minimize2 } from "lucide-react";
import { useState } from "react";
import { VistaSuperior } from "../components/MacheteView";
import { nombreDefecto } from "../components/ui";
import { LIMITE_MM } from "../lib/catalogo";
import { hora } from "../lib/util";

// Pantalla para la tablet de la estación: se lee a 1–2 m, sin tocar nada
export default function Operador({ datos, estacion }) {
  const lista = datos.filter((r) => r.estacion === estacion);
  const r = lista.at(-1);
  const ok = r.veredicto === "OK";
  const [full, setFull] = useState(false);
  const hoy = lista.filter((x) => x.fecha.toDateString() === new Date().toDateString());
  const rech = hoy.filter((x) => x.veredicto !== "OK").length;

  const alternar = async () => {
    try {
      if (!document.fullscreenElement) { await document.documentElement.requestFullscreen(); setFull(true); }
      else { await document.exitFullscreen(); setFull(false); }
    } catch { setFull(!full); }
  };

  return (
    <div className={`entra relative flex min-h-[calc(100vh-150px)] flex-col overflow-hidden rounded-3xl p-8 text-white transition-colors duration-500 ${ok ? "bg-gradient-to-br from-emerald-600 to-emerald-800" : "bg-gradient-to-br from-red-600 to-rose-800"}`}>
      <div className="flex items-start justify-between">
        <div>
          <div className="text-sm font-semibold tracking-[.2em] uppercase opacity-80">{estacion} · Pieza actual</div>
          <div className="mt-1 text-3xl font-bold tabular-nums">{r.pieza}</div>
          <div className="mt-1 text-sm opacity-80">Inspeccionada a las {hora(r.fecha)}</div>
        </div>
        <button onClick={alternar} className="rounded-xl bg-white/15 p-3 hover:bg-white/25" title="Pantalla completa">
          {full ? <Minimize2 size={20} /> : <Maximize2 size={20} />}
        </button>
      </div>

      <div key={r.id} className="entra flex flex-1 flex-col items-center justify-center py-6 text-center">
        <div className="text-[clamp(72px,14vw,190px)] leading-none font-black tracking-tight drop-shadow-sm">{ok ? "OK" : "RECHAZO"}</div>
        <div className="mt-4 text-[clamp(20px,3vw,36px)] font-semibold opacity-95">
          {ok ? "Pase la pieza a la siguiente estación" : `${nombreDefecto(r.defecto)} · aparte la pieza`}
        </div>
        {r.curvatura_mm != null && (
          <div className="mt-6 rounded-2xl bg-black/15 px-6 py-3 text-xl font-semibold tabular-nums">
            Curvatura {r.curvatura_mm.toFixed(2)} mm <span className="opacity-70">/ límite {LIMITE_MM.toFixed(1)} mm</span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-[2fr_1fr_1fr] items-center gap-6 max-md:grid-cols-1">
        <div className="overflow-hidden rounded-2xl ring-4 ring-white/20"><VistaSuperior r={r} compacta /></div>
        <div className="rounded-2xl bg-black/15 p-4 text-center"><div className="text-4xl font-bold tabular-nums">{hoy.length}</div><div className="text-sm opacity-80">piezas hoy</div></div>
        <div className="rounded-2xl bg-black/15 p-4 text-center"><div className="text-4xl font-bold tabular-nums">{rech}</div><div className="text-sm opacity-80">rechazadas hoy</div></div>
      </div>
    </div>
  );
}
