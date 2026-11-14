import { defectoPorId, IMAGENES } from "../lib/catalogo";
import { pct } from "../lib/util";
import { COLOR_DEFECTO } from "./MacheteDiagrama";

// Foto de la cámara superior con los defectos marcados.
// marcas: [{id, x, y, r}] en % del largo y del ancho de la hoja; caja: recuadro único (otras estaciones)
export function VistaSuperior({ r, marcas = [], caja = r.caja, mapa = true }) {
  const enFoto = (m) => ({ left: `${6 + m.x * 0.9}%`, top: `${14 + m.y * 0.72}%` });
  return (
    <div className="relative overflow-hidden rounded-xl bg-slate-900">
      <img src={IMAGENES[r.imagen]} alt="Imagen de la cámara superior" className="block w-full select-none" draggable={false} />
      {marcas.map((m, i) => (
        <div key={i} className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2" style={enFoto(m)}>
          {mapa && <div className="absolute top-1/2 left-1/2 size-16 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ background: `radial-gradient(closest-side, ${COLOR_DEFECTO[m.id]}cc, transparent)` }} />}
          <div className="relative size-7 rounded-full border-[3px] border-white shadow-[0_0_0_2px_rgba(0,0,0,.4)]" style={{ background: `${COLOR_DEFECTO[m.id]}99` }} />
          {i === 0 && (
            <span className="absolute top-8 left-1/2 -translate-x-1/2 rounded-md px-2 py-0.5 text-[11px] font-bold whitespace-nowrap text-white shadow" style={{ background: COLOR_DEFECTO[m.id] }}>
              {defectoPorId[m.id].nombre}
            </span>
          )}
        </div>
      ))}
      {caja && (
        <div className="absolute rounded-md border-2 border-white shadow-[0_0_0_2px_rgba(220,38,38,.9)]"
          style={{ left: `${caja.x}%`, top: `${caja.y}%`, width: `${caja.w}%`, height: `${caja.h}%` }}>
          <span className="absolute -top-7 left-0 rounded-md bg-bad-500 px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap text-white shadow">
            {defectoPorId[r.defecto]?.nombre} · {pct(r.confianza, 0)}
          </span>
        </div>
      )}
    </div>
  );
}
