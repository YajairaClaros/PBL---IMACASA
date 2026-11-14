import { defectoPorId, LIMITE_MM, ZONAS } from "../lib/catalogo";
import { zonaCorreccion } from "../lib/simulador";

export const COLOR_DEFECTO = {
  torcido: "#dc2626", ondulado: "#ea580c", enconchado: "#c026d3", golpes: "#e11d48",
  huellas: "#d97706", poros: "#7c3aed", pulido: "#0891b2", quemada: "#b45309", cacha: "#4f5fa8",
};

// Coordenadas: x = % del largo (0 espiga → 100 punta), y = % del ancho (0 lomo → 100 filo)
const X0 = 150, X1 = 965, Y0 = 62, Y1 = 150;
const px = (x) => X0 + (x / 100) * (X1 - X0);
const py = (y) => Y0 + (y / 100) * (Y1 - Y0);

const HOJA = "M150,62 L815,58 Q925,58 972,112 Q925,148 860,151 L150,150 Z";
const ESPIGA = "M18,92 Q12,106 18,120 L150,132 L150,80 Z";

export function MacheteSuperior({ r, resaltar, etiqueta = true }) {
  const marcas = Object.entries(r.puntos).flatMap(([id, v]) => (v.estado === "defecto" ? (v.marcas ?? []).map((m) => ({ ...m, id })) : []));
  const torc = r.puntos.torcido;
  const zc = torc && torc.estado === "defecto" ? zonaCorreccion(torc.perfil) : null;
  const ond = r.puntos.ondulado;
  return (
    <svg viewBox="0 0 1000 215" className="block w-full">
      <defs>
        <linearGradient id="acero" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#e9eef1" /><stop offset=".45" stopColor="#c9d2d8" /><stop offset="1" stopColor="#9eabb4" />
        </linearGradient>
        <pattern id="rayas" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="4" height="8" fill="rgba(220,38,38,.18)" />
        </pattern>
      </defs>
      {ZONAS.map((z) => (
        <g key={z.id}>
          <line x1={z.desde === 0 ? 18 : px(z.desde)} x2={z.desde === 0 ? 18 : px(z.desde)} y1="22" y2="185" stroke="#e2e8f0" strokeDasharray="3 4" />
          <text x={(z.desde === 0 ? 18 : px(z.desde)) + 6} y="200" fontSize="13" fill="#94a3b8" fontWeight="600">{z.nombre}</text>
        </g>
      ))}
      <text x={X1 - 4} y="38" fontSize="12" fill="#94a3b8" textAnchor="end">lomo ↑</text>
      <text x={X1 - 4} y="182" fontSize="12" fill="#94a3b8" textAnchor="end">filo ↓</text>
      <path d={ESPIGA} fill="#5b6770" stroke="#3f4a52" strokeWidth="1.5" />
      {[45, 80, 115].map((x) => <circle key={x} cx={x} cy="106" r="6" fill="#f8fafc" stroke="#3f4a52" />)}
      <path d={HOJA} fill="url(#acero)" stroke="#64748b" strokeWidth="1.5" />
      <path d="M150,145 L860,146 Q920,144 965,114" fill="none" stroke="#f8fafc" strokeWidth="3" opacity=".8" />
      {zc && (
        <rect x={px(zc.desde)} y="54" width={Math.max(14, px(zc.hasta) - px(zc.desde))} height="102" fill="url(#rayas)" stroke="#dc2626" strokeDasharray="5 4" rx="6" />
      )}
      {ond?.estado === "defecto" && (
        <path d={`M${px(ond.desde)},60 ${Array.from({ length: 6 }, (_, i) => `q 18,${i % 2 ? 9 : -9} 36,0`).join(" ")}`} fill="none" stroke={COLOR_DEFECTO.ondulado} strokeWidth="4" strokeLinecap="round" />
      )}
      {marcas.map((m, i) => {
        const c = COLOR_DEFECTO[m.id], on = !resaltar || resaltar === m.id;
        return (
          <g key={i} opacity={on ? 1 : 0.25}>
            <circle cx={px(m.x)} cy={py(m.y)} r={m.r * 3.2} fill={c} opacity=".18" />
            <circle cx={px(m.x)} cy={py(m.y)} r={m.r * 1.6} fill="none" stroke={c} strokeWidth="2.5" />
            <circle cx={px(m.x)} cy={py(m.y)} r="3" fill={c} />
          </g>
        );
      })}
      {etiqueta && marcas.length > 0 && (() => {
        const m = marcas[0], c = COLOR_DEFECTO[m.id];
        const x = Math.min(px(m.x) + 14, 840);
        return (
          <g>
            <line x1={px(m.x)} y1={py(m.y)} x2={x + 6} y2="30" stroke={c} strokeWidth="1.5" />
            <rect x={x} y="12" rx="6" width={defectoPorId[m.id].nombre.length * 8 + 22} height="24" fill={c} />
            <text x={x + 11} y="29" fontSize="13" fontWeight="700" fill="#fff">{defectoPorId[m.id].nombre}</text>
          </g>
        );
      })()}
    </svg>
  );
}

// Vista lateral: la hoja apoyada en el mármol. La separación se dibuja exagerada para que se vea.
export function MacheteLateral({ r, previo }) {
  const t = r.puntos.torcido;
  if (!t) return null;
  const W = 1000, base = 150, esc = 38, x = (i) => 40 + (i * (W - 80)) / (t.perfil.length - 1);
  const linea = (p) => p.map((v, i) => `${x(i).toFixed(1)},${(base - 4 - v * esc).toFixed(1)}`).join(" ");
  const zc = zonaCorreccion(t.perfil);
  const fuera = t.valor > LIMITE_MM;
  const ix = t.perfil.indexOf(zc.max);
  return (
    <svg viewBox={`0 0 ${W} 215`} className="block w-full">
      <defs>
        <linearGradient id="luzL" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fffbea" /><stop offset="1" stopColor="#fde68a" />
        </linearGradient>
      </defs>
      <rect x="0" y="0" width={W} height={base} fill="url(#luzL)" rx="10" />
      <text x="16" y="24" fontSize="12" fill="#a16207" fontWeight="600">contraluz</text>
      {fuera && <rect x={x(Math.round((zc.desde / 100) * (t.perfil.length - 1)))} y="20" width={Math.max(20, ((zc.hasta - zc.desde) / 100) * (W - 80))} height={base - 20} fill="rgba(220,38,38,.10)" stroke="#dc2626" strokeDasharray="6 5" rx="6" />}
      <line x1="40" x2={W - 40} y1={base - 4 - LIMITE_MM * esc} y2={base - 4 - LIMITE_MM * esc} stroke="#dc2626" strokeDasharray="7 6" strokeWidth="1.5" />
      <text x="44" y={base - 10 - LIMITE_MM * esc} fontSize="12" fill="#b91c1c" fontWeight="700">límite 1 mm</text>
      {previo && <polyline points={linea(previo.perfil)} fill="none" stroke="#94a3b8" strokeWidth="3" strokeDasharray="8 6" />}
      <polygon points={`40,${base} ${linea(t.perfil)} ${W - 40},${base}`} fill={fuera ? "rgba(254,202,202,.9)" : "rgba(254,249,195,.95)"} />
      <polyline points={linea(t.perfil)} fill="none" stroke="#334155" strokeWidth="7" strokeLinecap="round" />
      <rect x="0" y={base} width={W} height="65" fill="#a8a294" rx="0" />
      <rect x="0" y={base} width={W} height="3" fill="#6b665c" />
      <text x="16" y={base + 26} fontSize="13" fill="#3f3b33" fontWeight="700">espiga</text>
      <text x={W - 16} y={base + 26} fontSize="13" fill="#3f3b33" fontWeight="700" textAnchor="end">punta</text>
      <text x="16" y={base + 50} fontSize="12" fill="#3f3b33">mármol (referencia plana)</text>
      <text x={W - 16} y="24" fontSize="12" fill="#a16207" textAnchor="end">altura exagerada ×35</text>
      <line x1={x(ix)} x2={x(ix)} y1={base} y2={base - 4 - zc.max * esc} stroke={fuera ? "#dc2626" : "#15803d"} strokeWidth="2" />
      <circle cx={x(ix)} cy={base - 4 - zc.max * esc} r="6" fill={fuera ? "#dc2626" : "#15803d"} />
      <g transform={`translate(${Math.min(Math.max(x(ix) - 70, 90), W - 230)}, ${base + 12})`}>
        <rect width="140" height="28" rx="8" fill={fuera ? "#dc2626" : "#15803d"} />
        <text x="70" y="19" fontSize="14" fontWeight="800" fill="#fff" textAnchor="middle">{t.valor.toFixed(2)} mm</text>
      </g>
    </svg>
  );
}
