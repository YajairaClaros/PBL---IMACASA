import { IMAGENES } from "../lib/catalogo";
import { nombreDefecto } from "./ui";
import { pct } from "../lib/util";

// Vista de la cámara superior con caja del defecto y mapa de anomalía opcional
export function VistaSuperior({ r, mapa = true, compacta = false }) {
  return (
    <div className="relative overflow-hidden rounded-xl bg-slate-900">
      <img src={IMAGENES[r.imagen]} alt="Imagen entrante" className="block w-full select-none" draggable={false} />
      {mapa && r.caja && (
        <div
          className="pointer-events-none absolute rounded-full mix-blend-multiply"
          style={{
            left: `${r.caja.x - r.caja.w * 0.9}%`, top: `${r.caja.y - r.caja.h * 0.6}%`,
            width: `${r.caja.w * 2.8}%`, height: `${r.caja.h * 2.2}%`,
            background: "radial-gradient(closest-side, rgba(239,35,20,.9), rgba(255,140,0,.6) 50%, rgba(255,215,0,.25) 75%, transparent)",
          }}
        />
      )}
      {r.caja && (
        <div
          className="absolute rounded-md border-2 border-white shadow-[0_0_0_2px_rgba(220,38,38,.9)]"
          style={{ left: `${r.caja.x}%`, top: `${r.caja.y}%`, width: `${r.caja.w}%`, height: `${r.caja.h}%` }}
        >
          {!compacta && (
            <span className="absolute -top-7 left-0 whitespace-nowrap rounded-md bg-bad-500 px-2 py-0.5 text-[11px] font-semibold text-white shadow">
              {nombreDefecto(r.defecto)} · {pct(r.confianza, 0)}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

// Vista lateral sintética: silueta de la hoja sobre el mármol con contraluz (escala vertical exagerada)
export function VistaLateral({ r }) {
  if (!r.perfil) return null;
  const W = 800, H = 150, base = 108, esc = 22; // 1 mm = 22 px de alto en el dibujo
  const x = (i) => 30 + (i * (W - 60)) / (r.perfil.length - 1);
  const bajo = r.perfil.map((v, i) => `${x(i).toFixed(1)},${(base - v * esc).toFixed(1)}`);
  const arriba = r.perfil.map((v, i) => `${x(i).toFixed(1)},${(base - v * esc - 14).toFixed(1)}`).reverse();
  const rendija = [`30,${base}`, ...bajo, `${W - 30},${base}`].join(" ");
  const fuera = r.curvatura_mm > 1;
  return (
    <div className="overflow-hidden rounded-xl bg-[#0b1412]">
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full">
        <defs>
          <linearGradient id="luz" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff7d6" stopOpacity=".95" />
            <stop offset="1" stopColor="#ffe6a0" stopOpacity=".75" />
          </linearGradient>
        </defs>
        <rect x="0" y="0" width={W} height={base} fill="url(#luz)" />
        <polygon points={rendija} fill={fuera ? "#ffb4a8" : "#fff2bd"} />
        <polygon points={[...bajo, ...arriba].join(" ")} fill="#1d2622" />
        <rect x="0" y={base} width={W} height={H - base} fill="#8f8a7f" />
        <rect x="0" y={base} width={W} height="2" fill="#5e5a52" />
        <line x1="30" x2={W - 30} y1={base - 22} y2={base - 22} stroke="#dc2626" strokeDasharray="6 5" strokeWidth="1.5" />
        <text x={W - 32} y={base - 27} textAnchor="end" fontSize="12" fill="#b91c1c" fontWeight="600">límite 1 mm</text>
        <text x="34" y={H - 12} fontSize="11" fill="#2a2925">espiga</text>
        <text x={W - 34} y={H - 12} fontSize="11" fill="#2a2925" textAnchor="end">punta · escala vertical ×20</text>
      </svg>
    </div>
  );
}
