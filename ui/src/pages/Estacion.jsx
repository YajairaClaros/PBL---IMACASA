import {
  AlertOctagon, ArrowRight, Check, CheckCircle2, ChevronRight, CircleDashed, Clock, Eye, Flag, Hand, Layers,
  Maximize2, Minimize2, Ruler, ScanLine, ShieldCheck, Undo2, Wrench, X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { MacheteLateral, MacheteSuperior, COLOR_DEFECTO } from "../components/MacheteDiagrama";
import { VistaSuperior } from "../components/MacheteView";
import { Card, Segmentado } from "../components/ui";
import { ACCIONES, defectoPorId, defectosDe, ESTACIONES, IMAGENES, METODOS } from "../lib/catalogo";
import { zonaCorreccion } from "../lib/simulador";
import { esHoy, hora, pct } from "../lib/util";

const TONO = {
  ok: { banda: "from-emerald-500 to-emerald-700", chip: "bg-ok-100 text-ok-600", icono: CheckCircle2 },
  warn: { banda: "from-amber-500 to-orange-600", chip: "bg-amber-100 text-amber-700", icono: Wrench },
  bad: { banda: "from-red-500 to-rose-700", chip: "bg-bad-100 text-bad-500", icono: AlertOctagon },
  neutral: { banda: "from-slate-500 to-slate-700", chip: "bg-slate-100 text-slate-600", icono: Hand },
};

function EstadoIcono({ estado }) {
  if (estado === "ok") return <span className="grid size-7 place-items-center rounded-full bg-ok-100 text-ok-600"><Check size={16} strokeWidth={3} /></span>;
  if (estado === "defecto") return <span className="grid size-7 place-items-center rounded-full bg-bad-100 text-bad-500"><X size={16} strokeWidth={3} /></span>;
  return <span className="grid size-7 place-items-center rounded-full bg-amber-100 text-amber-600"><CircleDashed size={16} strokeWidth={2.5} /></span>;
}

function valorPunto(id, v) {
  if (v.estado === "pendiente") return "Falta medir";
  if (v.valor != null) return `${v.valor.toFixed(2)} / ${v.limite.toFixed(1)} mm`;
  if (v.estado === "defecto") return `${v.marcas?.length ?? 1} ${v.marcas?.length > 1 ? "zonas" : "zona"} · ${pct(v.conf, 0)}`;
  return `Sin hallazgos · ${pct(v.conf, 0)}`;
}

function FilaPunto({ id, v, abierta, onAbrir, onEnconchado }) {
  const d = defectoPorId[id];
  return (
    <li className={`rounded-xl border transition ${abierta ? "border-brand-500 bg-brand-50/40 ring-4 ring-brand-100" : v.estado === "defecto" ? "border-bad-100 bg-bad-50/40" : v.estado === "pendiente" ? "border-amber-200 bg-amber-50/50" : "border-slate-100 bg-white"}`}>
      <button onClick={onAbrir} className="flex w-full items-center gap-3 px-3 py-2.5 text-left">
        <EstadoIcono estado={v.estado} />
        <span className="size-2.5 shrink-0 rounded-full" style={{ background: COLOR_DEFECTO[id] }} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14px] font-semibold text-slate-800">{d.nombre}</span>
          <span className="block text-[11px] text-slate-500">{METODOS[d.metodo].corto} · {d.tarea}</span>
        </span>
        <span className={`text-right text-[12px] font-semibold tabular-nums ${v.estado === "defecto" ? "text-bad-500" : v.estado === "pendiente" ? "text-amber-600" : "text-slate-500"}`}>{valorPunto(id, v)}</span>
        <ChevronRight size={16} className={`text-slate-300 transition ${abierta ? "rotate-90" : ""}`} />
      </button>
      {abierta && (
        <div className="entra space-y-3 px-3 pb-3 pl-[52px] text-[13px] text-slate-600">
          <p><b className="text-slate-800">Qué es:</b> {d.que}</p>
          <p><b className="text-slate-800">Cómo se revisa:</b> {METODOS[d.metodo].nombre}{d.limite ? ` · límite ${d.limite} mm` : ""}.</p>
          {v.estado === "defecto" && <p><b className="text-slate-800">Si falla:</b> {ACCIONES[d.accion].nombre}.</p>}
          {id === "enconchado" && <RegistroEnconchado v={v} onGuardar={onEnconchado} />}
        </div>
      )}
    </li>
  );
}

function RegistroEnconchado({ v, onGuardar }) {
  const [mm, setMm] = useState(v.valor ?? "");
  return (
    <div className="rounded-xl border border-amber-200 bg-white p-3">
      <div className="mb-2 text-xs font-semibold text-slate-700">Coloque la regla de lado a lado de la hoja y mida con la galga:</div>
      <div className="flex flex-wrap items-center gap-2">
        <input type="number" step="0.1" min="0" value={mm} onChange={(e) => setMm(e.target.value)} placeholder="mm"
          className="h-11 w-24 rounded-xl border border-slate-200 px-3 text-sm font-semibold outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100" />
        <button onClick={() => onGuardar(mm === "" ? 0.3 : +mm)} className="h-11 flex-1 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700">Guardar medida</button>
      </div>
      <div className="mt-2 flex gap-2">
        <button onClick={() => onGuardar(0.2)} className="h-10 flex-1 rounded-xl bg-ok-100 text-[13px] font-semibold text-ok-600 hover:brightness-95">Sin enconchado</button>
        <button onClick={() => onGuardar(1.3)} className="h-10 flex-1 rounded-xl bg-bad-100 text-[13px] font-semibold text-bad-500 hover:brightness-95">Con enconchado</button>
      </div>
    </div>
  );
}

function Instruccion({ r, previo }) {
  const t = r.puntos.torcido;
  const zc = t ? zonaCorreccion(t.perfil) : null;
  const fallas = r.defectos.map((f) => defectoPorId[f]);
  if (r.accion === "pendiente") {
    return <p>La cámara no encontró problemas. <b>Mida el enconchado con la galga</b> en la lista de la derecha para cerrar la revisión.</p>;
  }
  if (r.accion === "ok") {
    return (
      <p>
        Los 8 puntos están bien. Curvatura {t.valor.toFixed(2)} mm, por debajo de 1 mm.
        {previo && <> Antes medía <b>{previo.puntos.torcido.valor.toFixed(2)} mm</b>: el re-enderezado funcionó.</>}
      </p>
    );
  }
  return (
    <ul className="space-y-1.5">
      {fallas.map((d) => (
        <li key={d.id} className="flex gap-2">
          <ArrowRight size={16} className="mt-0.5 shrink-0" />
          <span>
            {d.id === "torcido" ? <>Separación de <b>{t.valor.toFixed(2)} mm</b>. Corrija en el <b>{zc.zona.nombre.toLowerCase()}</b>, entre el <b>{zc.desde} % y {zc.hasta} %</b> del largo desde la espiga (zona rayada).</>
              : d.id === "ondulado" ? <>Lomo ondulado ({r.puntos.ondulado.valor.toFixed(2)} mm pico a pico). Enderece el lomo desde el {r.puntos.ondulado.desde} % del largo.</>
              : d.id === "enconchado" ? <>Enconchado de {r.puntos.enconchado.valor} mm medido con galga.</>
              : <><b>{d.nombre}</b> en la zona marcada. {ACCIONES[d.accion].nombre}.</>}
          </span>
        </li>
      ))}
    </ul>
  );
}

export default function Estacion({ datos, estacion, usuario, actualizar }) {
  const e = ESTACIONES[estacion];
  const lista = useMemo(() => datos.filter((r) => r.estacion === estacion), [datos, estacion]);
  const [actualId, setActualId] = useState(null);
  const [seguir, setSeguir] = useState(usuario.rol !== "operador");
  const [abierto, setAbierto] = useState(null);
  const [vistaSup, setVistaSup] = useState("diagrama");
  const [full, setFull] = useState(false);
  const [registro, setRegistro] = useState(null);

  useEffect(() => { setActualId(null); setAbierto(null); }, [estacion]);
  const idx = actualId ? lista.findIndex((r) => r.id === actualId) : -1;
  const r = seguir || idx < 0 ? lista.at(-1) : lista[idx];
  const nuevas = seguir ? 0 : lista.length - 1 - lista.indexOf(r);
  const intentos = lista.filter((x) => x.pieza === r.pieza && x.fecha <= r.fecha);
  const previo = intentos.length > 1 ? intentos.at(-2) : null;
  const tono = TONO[ACCIONES[r.accion].tono];
  const Icono = tono.icono;
  const hoy = lista.filter((x) => esHoy(x.fecha));
  const fijar = (id) => { setSeguir(false); setActualId(id); setAbierto(null); setRegistro(null); };
  const siguiente = () => { const n = lista[lista.indexOf(r) + 1]; if (n) fijar(n.id); };

  const alternarFull = async () => {
    try { if (!document.fullscreenElement) await document.documentElement.requestFullscreen(); else await document.exitFullscreen(); } catch { /* sin permiso */ }
    setFull(!full);
  };

  const guardarEnconchado = (mm) => actualizar(r.id, (n) => {
    n.puntos.enconchado = { ...n.puntos.enconchado, valor: mm, estado: mm > n.puntos.enconchado.limite ? "defecto" : "ok", por: usuario.usuario };
  });
  const confirmar = (tipo) => { actualizar(r.id, (n) => { n.registro = { tipo, por: usuario.usuario, en: new Date() }; }); setRegistro(tipo); };

  if (!e.propia) {
    return (
      <div className="space-y-5">
        <div className="rounded-xl border border-indigo-100 bg-indigo-50 px-4 py-3 text-[13px] text-indigo-700">Estación a cargo de {e.equipo}. Se muestran datos de ejemplo con el mismo formato de API.</div>
        <div className="grid grid-cols-[1.7fr_1fr] gap-5 max-xl:grid-cols-1">
          <Card className="p-5"><VistaSuperior r={{ ...r, caja: r.defectos.length ? { x: 3, y: 15, w: 14, h: 70 } : null, defecto: r.defectos[0], confianza: r.puntos.cacha.conf }} /></Card>
          <Card className={`border-0 bg-gradient-to-br p-6 text-white ${tono.banda}`}>
            <div className="text-xs font-semibold tracking-widest uppercase opacity-80">{r.pieza} · {hora(r.fecha)}</div>
            <div className="mt-2 text-4xl font-black">{r.veredicto === "OK" ? "OK" : "DEFECTO"}</div>
            <div className="mt-1 text-lg font-semibold">{r.defectos.length ? "Desfase de cacha" : "Cacha alineada"}</div>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* ===== Ficha de la pieza y veredicto ===== */}
      <div className={`entra overflow-hidden rounded-3xl bg-gradient-to-br text-white shadow-lg ${tono.banda}`} key={r.id + r.accion}>
        <div className="flex flex-wrap items-center gap-6 px-7 py-6">
          <div className="grid size-16 shrink-0 place-items-center rounded-2xl bg-white/15"><Icono size={34} /></div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold tracking-[.18em] uppercase opacity-85">Qué hacer con esta pieza</div>
            <div className="text-[clamp(28px,3.4vw,44px)] leading-tight font-black tracking-tight">{ACCIONES[r.accion].nombre}</div>
            <div className="mt-2 max-w-3xl text-[15px] leading-relaxed opacity-95"><Instruccion r={r} previo={previo} /></div>
          </div>
          <div className="flex flex-col gap-2">
            <button onClick={alternarFull} className="flex items-center justify-center gap-2 self-end rounded-xl bg-white/15 px-3 py-2 text-xs font-semibold hover:bg-white/25">
              {full ? <Minimize2 size={15} /> : <Maximize2 size={15} />} Pantalla completa
            </button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 bg-black/15 px-7 py-3 text-[13px]">
          <span className="text-base font-bold tabular-nums">{r.pieza}</span>
          <span>{r.modelo.nombre} · hoja {r.modelo.largo_mm} mm</span>
          <span>Lote {r.lote}</span>
          <span className="flex items-center gap-1"><Clock size={14} /> {hora(r.fecha)}</span>
          <span>Operador {r.operador}</span>
          {r.intento > 1 && <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-orange-600">Intento {r.intento}</span>}
          <span className="ml-auto flex items-center gap-2">
            {!seguir && nuevas > 0 && <span className="rounded-full bg-white/90 px-2.5 py-0.5 text-xs font-bold text-slate-800">{nuevas} {nuevas === 1 ? "pieza nueva" : "piezas nuevas"}</span>}
            {seguir ? (
              <button onClick={() => fijar(r.id)} className="rounded-xl bg-white/15 px-3 py-1.5 text-xs font-semibold hover:bg-white/25">Fijar esta pieza</button>
            ) : (
              <>
                <button onClick={() => setSeguir(true)} className="rounded-xl bg-white/15 px-3 py-1.5 text-xs font-semibold hover:bg-white/25">Seguir en vivo</button>
                <button disabled={!nuevas} onClick={siguiente} className="flex items-center gap-1.5 rounded-xl bg-white px-4 py-1.5 text-sm font-bold text-slate-800 shadow disabled:opacity-50">Siguiente pieza <ArrowRight size={16} /></button>
              </>
            )}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)] gap-5 max-xl:grid-cols-1">
        {/* ===== El machete ===== */}
        <div className="flex flex-col gap-5">
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-4">
              <div className="flex items-center gap-2.5">
                <span className="grid size-8 place-items-center rounded-lg bg-brand-50 text-brand-600"><Layers size={16} /></span>
                <div><h3 className="text-[13px] font-semibold text-slate-900">El machete visto desde arriba</h3><p className="text-xs text-slate-500">Golpes, huellas, poros, pulido, quemaduras y lomo</p></div>
              </div>
              <Segmentado tam="sm" valor={vistaSup} onChange={setVistaSup}
                opciones={[{ valor: "diagrama", etiqueta: "Diagrama" }, { valor: "foto", etiqueta: "Foto de cámara" }]} />
            </div>
            <div className="px-5 pt-2 pb-5" key={r.id + vistaSup}>
              <div className="entra">
                {vistaSup === "diagrama" ? <MacheteSuperior r={r} resaltar={abierto} />
                  : <VistaSuperior r={{ ...r, caja: null }} mapa={false} marcas={Object.entries(r.puntos).flatMap(([id, v]) => (v.estado === "defecto" ? (v.marcas ?? []).map((m) => ({ ...m, id })) : []))} />}
              </div>
            </div>
          </Card>
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-4">
              <div className="flex items-center gap-2.5">
                <span className="grid size-8 place-items-center rounded-lg bg-brand-50 text-brand-600"><Ruler size={16} /></span>
                <div><h3 className="text-[13px] font-semibold text-slate-900">El machete visto de lado · torcido</h3><p className="text-xs text-slate-500">Luz que pasa entre la hoja y el mármol{previo ? " · gris punteado: intento anterior" : ""}</p></div>
              </div>
              {previo && (
                <div className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-1.5 text-[13px] font-semibold tabular-nums">
                  <span className="text-slate-500">Antes {previo.puntos.torcido.valor.toFixed(2)} mm</span>
                  <ArrowRight size={14} className="text-slate-400" />
                  <span className={r.puntos.torcido.valor > 1 ? "text-bad-500" : "text-ok-600"}>Ahora {r.puntos.torcido.valor.toFixed(2)} mm</span>
                </div>
              )}
            </div>
            <div className="px-5 pt-2 pb-5"><MacheteLateral r={r} previo={previo?.puntos.torcido} /></div>
          </Card>
        </div>

        {/* ===== Los 8 puntos ===== */}
        <div className="flex flex-col gap-5">
          <Card>
            <div className="flex items-center justify-between px-5 pt-4 pb-3">
              <div className="flex items-center gap-2.5">
                <span className="grid size-8 place-items-center rounded-lg bg-brand-50 text-brand-600"><ScanLine size={16} /></span>
                <div><h3 className="text-[13px] font-semibold text-slate-900">Los 8 puntos de enderezado</h3><p className="text-xs text-slate-500">Toca uno para verlo en el machete</p></div>
              </div>
              <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${tono.chip}`}>
                {Object.values(r.puntos).filter((v) => v.estado === "ok").length}/8 bien
              </span>
            </div>
            <ul className="space-y-2 px-3 pb-3">
              {defectosDe("PC08").map((d) => (
                <FilaPunto key={d.id} id={d.id} v={r.puntos[d.id]} abierta={abierto === d.id}
                  onAbrir={() => setAbierto(abierto === d.id ? null : d.id)} onEnconchado={guardarEnconchado} />
              ))}
            </ul>
          </Card>

          <Card className="p-4">
            <div className="mb-3 text-[13px] font-semibold text-slate-800">Registrar decisión</div>
            {registro ? (
              <div className="entra flex items-center gap-2 rounded-xl bg-ok-50 p-3 text-[13px] font-semibold text-ok-600">
                <ShieldCheck size={18} /> {registro === "confirmo" ? "Decisión confirmada" : "Enviado a revisión: el sistema aprende de este caso"}
                <button onClick={() => setRegistro(null)} className="ml-auto text-slate-400 hover:text-slate-600"><Undo2 size={16} /></button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <button disabled={r.accion === "pendiente"} onClick={() => confirmar("confirmo")}
                  className="flex h-14 items-center justify-center gap-2 rounded-xl bg-brand-600 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-40">
                  <CheckCircle2 size={18} /> Confirmar
                </button>
                <button onClick={() => confirmar("error")}
                  className="flex h-14 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50">
                  <Flag size={18} /> El sistema se equivocó
                </button>
              </div>
            )}
          </Card>

          <Card className="p-4">
            <div className="mb-3 flex items-center justify-between text-[13px] font-semibold text-slate-800"><span>Mi turno</span><span className="text-xs font-normal text-slate-500">{e.codigo}</span></div>
            <div className="grid grid-cols-4 gap-2 text-center">
              {[
                ["Piezas", hoy.length, "text-slate-900"],
                ["Aprobadas", hoy.filter((x) => x.accion === "ok").length, "text-ok-600"],
                ["Re-enderezar", hoy.filter((x) => x.accion === "reenderezar").length, "text-amber-600"],
                ["Apartadas", hoy.filter((x) => x.accion === "apartar" || x.accion === "rechazar").length, "text-bad-500"],
              ].map(([k, v, c]) => (
                <div key={k} className="rounded-xl bg-slate-50 py-2.5"><div className={`text-xl font-bold tabular-nums ${c}`}>{v}</div><div className="text-[11px] text-slate-500">{k}</div></div>
              ))}
            </div>
          </Card>
        </div>
      </div>

      {/* ===== Piezas recientes ===== */}
      <Card>
        <div className="flex items-center justify-between px-5 pt-4 pb-3">
          <div className="flex items-center gap-2.5">
            <span className="grid size-8 place-items-center rounded-lg bg-brand-50 text-brand-600"><Eye size={16} /></span>
            <h3 className="text-[13px] font-semibold text-slate-900">Piezas recientes</h3>
          </div>
          {!seguir && <button onClick={() => setSeguir(true)} className="text-xs font-semibold text-brand-600 hover:underline">Volver a la más reciente</button>}
        </div>
        <div className="scroll-fino flex gap-3 overflow-x-auto px-5 pb-5">
          {lista.slice(-14).reverse().map((x) => {
            const tn = TONO[ACCIONES[x.accion].tono];
            return (
              <button key={x.id} onClick={() => fijar(x.id)}
                className={`w-44 shrink-0 rounded-xl border p-2 text-left transition hover:shadow-md ${x.id === r.id ? "border-brand-500 ring-4 ring-brand-100" : "border-slate-200"}`}>
                <img src={IMAGENES[x.imagen]} alt="" className="h-10 w-full rounded-md object-cover" />
                <div className="mt-2 flex items-center justify-between">
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${tn.chip}`}>{ACCIONES[x.accion].corto}</span>
                  <span className="text-[11px] text-slate-400 tabular-nums">{hora(x.fecha)}</span>
                </div>
                <div className="mt-1 truncate text-[11px] text-slate-500">{x.pieza}{x.intento > 1 ? ` · intento ${x.intento}` : ""} · {x.puntos.torcido.valor.toFixed(2)} mm</div>
              </button>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
