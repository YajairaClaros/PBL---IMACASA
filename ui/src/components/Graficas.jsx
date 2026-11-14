import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis } from "recharts";
import { LIMITE_MM } from "../lib/catalogo";

const eje = { fontSize: 11, fill: "#64748b" };
const tip = { contentStyle: { borderRadius: 12, border: "1px solid #e2e8f0", fontSize: 12, boxShadow: "0 8px 24px rgba(0,0,0,.08)" } };

export function PerfilChart({ perfil, alto = 170 }) {
  const datos = perfil.map((v, i) => ({ pos: Math.round((i / (perfil.length - 1)) * 100), mm: v }));
  const max = Math.max(...perfil);
  const fuera = max > LIMITE_MM;
  const tope = Math.max(2, Math.ceil(max * 2) / 2);
  const marcas = Array.from({ length: tope * 2 + 1 }, (_, i) => i / 2);
  return (
    <ResponsiveContainer width="100%" height={alto}>
      <AreaChart data={datos} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="gPerfil" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={fuera ? "#dc2626" : "#2f5a4f"} stopOpacity=".28" />
            <stop offset="1" stopColor={fuera ? "#dc2626" : "#2f5a4f"} stopOpacity="0" />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke="#eef2f0" />
        <XAxis dataKey="pos" tick={eje} tickLine={false} axisLine={false} unit="%" ticks={[0, 25, 50, 75, 100]} />
        <YAxis tick={eje} tickLine={false} axisLine={false} domain={[0, tope]} ticks={marcas} tickFormatter={(v) => `${v.toFixed(1)} mm`} width={62} />
        <Tooltip {...tip} formatter={(v) => [`${v.toFixed(2)} mm`, "Separación"]} labelFormatter={(l) => `${l} % del largo`} />
        <ReferenceLine y={LIMITE_MM} stroke="#dc2626" strokeDasharray="6 4" label={{ value: "1 mm", position: "insideTopRight", fill: "#dc2626", fontSize: 11 }} />
        <Area type="monotone" dataKey="mm" stroke={fuera ? "#dc2626" : "#2f5a4f"} strokeWidth={2.2} fill="url(#gPerfil)" isAnimationActive={false} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function PorHoraChart({ datos }) {
  return (
    <ResponsiveContainer width="100%" height={230}>
      <BarChart data={datos} margin={{ top: 6, right: 8, left: -22, bottom: 0 }} barCategoryGap="22%">
        <CartesianGrid vertical={false} stroke="#eef2f0" />
        <XAxis dataKey="h" tick={eje} tickLine={false} axisLine={false} />
        <YAxis tick={eje} tickLine={false} axisLine={false} allowDecimals={false} />
        <Tooltip {...tip} cursor={{ fill: "#f1f5f3" }} />
        <Bar dataKey="OK" stackId="a" fill="#3f7566" radius={[0, 0, 4, 4]} isAnimationActive={false} />
        <Bar dataKey="Defecto" stackId="a" fill="#dc2626" radius={[4, 4, 0, 0]} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function DefectosChart({ datos }) {
  const colores = ["#dc2626", "#ea580c", "#d97706", "#b45309", "#a16207", "#78716c", "#64748b", "#475569"];
  return (
    <ResponsiveContainer width="100%" height={Math.max(150, datos.length * 34)}>
      <BarChart data={datos} layout="vertical" margin={{ top: 0, right: 24, left: 8, bottom: 0 }}>
        <XAxis type="number" hide allowDecimals={false} />
        <YAxis type="category" dataKey="nombre" tick={{ ...eje, fill: "#334155" }} tickLine={false} axisLine={false} width={150} />
        <Tooltip {...tip} cursor={{ fill: "#f8fafc" }} formatter={(v) => [v, "Piezas"]} />
        <Bar dataKey="n" radius={[0, 6, 6, 0]} barSize={16} isAnimationActive={false} label={{ position: "right", fontSize: 11, fill: "#475569" }}>
          {datos.map((_, i) => <Cell key={i} fill={colores[i % colores.length]} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function CurvaturaScatter({ datos }) {
  return (
    <ResponsiveContainer width="100%" height={230}>
      <ScatterChart margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
        <CartesianGrid stroke="#eef2f0" />
        <XAxis dataKey="i" type="number" tick={eje} tickLine={false} axisLine={false} domain={["dataMin", "dataMax"]} name="Pieza" />
        <YAxis dataKey="mm" type="number" tick={eje} tickLine={false} axisLine={false} width={62} domain={[0, 2.5]} ticks={[0, 0.5, 1, 1.5, 2, 2.5]} tickFormatter={(v) => `${v.toFixed(1)} mm`} />
        <ZAxis range={[46, 46]} />
        <Tooltip {...tip} formatter={(v, n) => (n === "mm" ? [`${v} mm`, "Curvatura"] : [v, n])} />
        <ReferenceLine y={LIMITE_MM} stroke="#dc2626" strokeDasharray="6 4" label={{ value: "límite 1 mm", position: "insideTopRight", fill: "#dc2626", fontSize: 11 }} />
        <Scatter data={datos} isAnimationActive={false}>
          {datos.map((d, i) => <Cell key={i} fill={d.mm > LIMITE_MM ? "#dc2626" : "#3f7566"} />)}
        </Scatter>
      </ScatterChart>
    </ResponsiveContainer>
  );
}

export function Anillo({ valor, color = "#2f5a4f", tam = 64, grosor = 7, children }) {
  const r = (tam - grosor) / 2, c = 2 * Math.PI * r;
  return (
    <div className="relative grid place-items-center" style={{ width: tam, height: tam }}>
      <svg width={tam} height={tam} className="-rotate-90">
        <circle cx={tam / 2} cy={tam / 2} r={r} stroke="#eef2f0" strokeWidth={grosor} fill="none" />
        <circle cx={tam / 2} cy={tam / 2} r={r} stroke={color} strokeWidth={grosor} fill="none" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(1, valor))} />
      </svg>
      <div className="absolute inset-0 grid place-items-center">{children}</div>
    </div>
  );
}
