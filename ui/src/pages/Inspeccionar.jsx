import { AlertTriangle, Camera, CameraOff, Check, CheckCircle2, Flag, ImageUp, Loader2, RotateCcw, ScanLine, ThumbsUp, XCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Card, Segmentado } from "../components/ui";
import { api } from "../lib/api";
import { hora, pct } from "../lib/util";

const CLAVE = "imacasa-inspecciones";
const ORDEN_PUNTOS = ["golpes", "huellas", "poros", "pulido", "quemada", "torcido", "ondulado", "enconchado"];
const VISTAS = {
  superior: {
    etiqueta: "Superior",
    ayuda: "Recorte de solo la hoja, en horizontal. Busca golpes, huellas, poros, mal pulido y quemada.",
    marco: "El recorte debe ser solo la hoja, en horizontal",
    pie: "El color marca dónde la hoja se sale de lo normal y el recuadro indica el tipo sugerido.",
    pasos: [
      "Recorte la foto para que se vea solo la hoja, en horizontal, o use un ejemplo de la vista superior.",
      "PatchCore compara el recorte con hojas buenas y señala las zonas que se salen de lo normal.",
      "Si hay defecto, nombre el tipo (golpes, huellas, poros, mal pulido o quemada). El torcido se mide en la vista lateral.",
    ],
  },
  lateral: {
    etiqueta: "Lateral",
    ayuda: "Foto a ras de la mesa. Mide cuánto se levanta la hoja y lo compara con 1.0 mm.",
    marco: "Encuadre la franja entre la hoja y la mesa",
    pie: "La medida es la separación entre la hoja y la mesa. El límite de torcido es 1.0 mm.",
    pasos: [
      "Tome la foto a ras de la mesa, de modo que se vea la luz entre la hoja y la superficie.",
      "El modelo encuentra el borde de la hoja y mide la separación en milímetros.",
      "Si pasa de 1.0 mm, la marca como torcida en el tramo que se levanta.",
    ],
  },
  rectitud: {
    etiqueta: "Rectitud",
    ayuda: "Foto desde arriba, con la hoja completa. Mide la flecha del lomo como porcentaje del largo.",
    marco: "Ponga la hoja completa dentro del recuadro",
    pie: "El modelo marca el contorno de la hoja, la línea del lomo y, si está torcida, el tramo con mayor desviación.",
    pasos: [
      "Coloque el machete sobre la mesa y tome la foto desde arriba, o súbala.",
      "El modelo separa la hoja del fondo (U2-Net preentrenada) y mide qué tanto se aleja el lomo de una línea recta.",
      "Si pasa del límite, la marca como torcida y señala el tramo a corregir.",
    ],
  },
};

const vistaDeArchivo = (nombre) => {
  const n = nombre.toLowerCase();
  if (n.startsWith("sup_")) return "superior";
  if (n.startsWith("lateral")) return "lateral";
  return "rectitud";
};

const leerHistorial = () => {
  try { return (JSON.parse(localStorage.getItem(CLAVE)) ?? []).map((r) => ({ ...r, fecha: new Date(r.fecha) })); } catch { return []; }
};

function medidaDe(x) {
  if (typeof x.deviation_pct === "number") return `${x.deviation_pct.toFixed(2)} %`;
  const t = x.puntos?.torcido;
  if (x.vista === "lateral" && typeof t?.valor === "number") return `${Number(t.valor).toFixed(2)} mm`;
  if (x.vista === "superior") {
    const n = x.detections?.length ?? 0;
    return n ? `${n} ${n === 1 ? "zona" : "zonas"}` : "limpia";
  }
  return "—";
}

function tituloVeredicto(res) {
  if (res.verdict !== "DEFECTO") return "OK";
  if (res.vista !== "superior") return "Torcido";
  const malos = ORDEN_PUNTOS.map((id) => res.puntos?.[id]).filter((p) => p?.estado === "defecto").map((p) => p.nombre);
  return malos.length ? malos.join(" · ") : "Defecto";
}

function textoVeredicto(res, ok) {
  if (ok && res.vista === "superior") return "La superficie del recorte está dentro de lo normal. El torcido se confirma en la vista lateral.";
  if (ok && res.vista === "lateral") return "La hoja se levanta menos del límite. Pase la pieza.";
  if (ok) return "La hoja está dentro del límite de rectitud. Pase la pieza.";
  if (res.vista === "superior") return "Hay zonas fuera de lo normal en la superficie. Revise las marcadas antes de pasar la pieza.";
  if (res.vista === "lateral") return "La hoja supera 1.0 mm de separación. Vuelva a enderezarla en el tramo marcado.";
  return "La hoja supera el límite de rectitud. Vuelva a enderezarla en el tramo marcado.";
}

function Medidor({ valor, limite, unidad, etiqueta, nota }) {
  const fuera = valor > limite;
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <span className="text-[13px] font-medium text-slate-600">{etiqueta}</span>
        <span className={`text-2xl font-bold tabular-nums ${fuera ? "text-red-600" : "text-emerald-700"}`}>
          {valor.toFixed(2)} {unidad} <span className="text-xs font-medium text-slate-500">/ límite {limite.toFixed(1)} {unidad}</span>
        </span>
      </div>
      <div className="relative mt-2 h-2.5 rounded-full bg-slate-100">
        <div className={`h-full rounded-full ${fuera ? "bg-red-500" : "bg-emerald-500"}`} style={{ width: `${Math.min(100, (valor / (limite * 2)) * 100)}%` }} />
        <div className="absolute -top-1 left-1/2 h-4.5 w-0.5 bg-slate-700" />
      </div>
      <p className="mt-2 text-xs text-slate-500">{nota}</p>
    </div>
  );
}

function Puntos({ puntos }) {
  return (
    <ul className="mt-4 divide-y divide-slate-100">
      {ORDEN_PUNTOS.map((id) => {
        const p = puntos?.[id];
        if (!p) return null;
        const tono = p.estado === "defecto" ? "text-red-600" : p.estado === "ok" ? "text-emerald-700" : "text-slate-400";
        const valor = p.estado === "pendiente" || p.estado === "no_medible"
          ? (p.nota || p.estado)
          : typeof p.valor === "number" ? `${p.valor} ${p.unidad || ""}`.trim() : p.estado;
        return (
          <li key={id} className="flex items-baseline justify-between gap-3 py-2 text-[13px]">
            <span className="text-slate-700">{p.nombre}</span>
            <span className={`text-right ${tono}`}>{valor}</span>
          </li>
        );
      })}
    </ul>
  );
}

export default function Inspeccionar() {
  const [estado, setEstado] = useState("listo"); // listo | camara | analizando | resultado
  const [vista, setVista] = useState("superior");
  const [res, setRes] = useState(null);
  const [foto, setFoto] = useState(null);
  const [error, setError] = useState("");
  const [samples, setSamples] = useState([]);
  const [historial, setHistorial] = useState(leerHistorial);
  const [arrastrando, setArrastrando] = useState(false);
  const video = useRef(null);
  const stream = useRef(null);
  const input = useRef(null);
  const guia = VISTAS[vista];

  useEffect(() => { api.samples().then(setSamples).catch(() => {}); return apagarCamara; }, []);
  useEffect(() => {
    try { localStorage.setItem(CLAVE, JSON.stringify(historial.map(({ nombre, fecha, verdict, deviation_pct, confidence, request_id, qa, vista: v, puntos, detections }) => ({ nombre, fecha, verdict, deviation_pct, confidence, request_id, qa, vista: v, puntos, detections })))); } catch { /* sin almacenamiento */ }
  }, [historial]);
  useEffect(() => {
    if (estado === "camara" && video.current && stream.current) { video.current.srcObject = stream.current; video.current.play().catch(() => {}); }
  }, [estado]);

  function apagarCamara() {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  }

  async function analizar(blob, nombre, vistaUsada = vista) {
    apagarCamara();
    setError("");
    setFoto(URL.createObjectURL(blob));
    setEstado("analizando");
    try {
      const r = await api.predict(blob, nombre, vistaUsada);
      const fila = { ...r, vista: r.vista || vistaUsada };
      setRes(fila);
      setEstado("resultado");
      setHistorial((h) => [{ ...fila, nombre, fecha: new Date(), qa: null }, ...h].slice(0, 50));
    } catch (e) {
      setError(e.message);
      setEstado("listo");
    }
  }

  async function encenderCamara() {
    setError("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Este navegador no permite usar la cámara aquí. Abra el dashboard por el enlace https del túnel o desde localhost.");
      return;
    }
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false,
      });
      setRes(null);
      setEstado("camara");
    } catch (e) {
      setError(e.name === "NotAllowedError" ? "No se dio permiso para usar la cámara. Actívelo en el candado de la barra de direcciones." : "No se encontró una cámara disponible.");
    }
  }

  function capturar() {
    const v = video.current;
    if (!v?.videoWidth) return;
    const c = document.createElement("canvas");
    c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext("2d").drawImage(v, 0, 0);
    c.toBlob((b) => b && analizar(b, `camara_${Date.now()}.jpg`), "image/jpeg", 0.92);
  }

  async function usarEjemplo(nombre) {
    const v = vistaDeArchivo(nombre);
    setVista(v);
    try { analizar(await api.sample(nombre), nombre, v); } catch (e) { setError(e.message); }
  }

  async function calificar(correcto) {
    const qa = correcto ? res.verdict : res.verdict === "OK" ? "DEFECTO" : "OK";
    try {
      await api.feedback(res.request_id, qa);
      setHistorial((h) => h.map((x) => (x.request_id === res.request_id ? { ...x, qa } : x)));
      setRes((r) => ({ ...r, qa }));
    } catch (e) { setError(e.message); }
  }

  const soltar = (e) => {
    e.preventDefault(); setArrastrando(false);
    const f = e.dataTransfer.files?.[0];
    if (f?.type.startsWith("image/")) analizar(f, f.name);
  };

  const ok = res?.verdict === "OK";
  const titulo = res ? tituloVeredicto(res) : "";
  const ejemplos = samples.filter((s) => vistaDeArchivo(s) === vista);
  const total = historial.length;
  const defectos = historial.filter((x) => x.verdict === "DEFECTO").length;

  return (
    <div className="grid grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] items-start gap-5 max-xl:grid-cols-1">
      {/* ===== Captura ===== */}
      <Card className="p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ScanLine size={18} className="text-brand-600" />
            <span className="text-[15px] font-semibold text-slate-900">Pieza a inspeccionar</span>
          </div>
          {estado !== "analizando" && estado !== "resultado" && (
            <Segmentado tam="sm" valor={vista} onChange={setVista}
              opciones={Object.entries(VISTAS).map(([id, v]) => ({ valor: id, etiqueta: v.etiqueta }))} />
          )}
          {estado === "resultado" && (
            <div className="flex gap-2">
              <button onClick={() => { setEstado("listo"); setRes(null); }} className="flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-[13px] font-semibold text-slate-700 hover:bg-slate-50"><RotateCcw size={15} /> Otra pieza</button>
              <button onClick={encenderCamara} className="flex items-center gap-1.5 rounded-xl bg-brand-600 px-3 py-2 text-[13px] font-semibold text-white hover:bg-brand-700"><Camera size={15} /> Cámara</button>
            </div>
          )}
        </div>

        {estado === "listo" && (
          <>
            <div onDragOver={(e) => { e.preventDefault(); setArrastrando(true); }} onDragLeave={() => setArrastrando(false)} onDrop={soltar}
              className={`grid place-items-center rounded-2xl border-2 border-dashed px-6 py-14 text-center transition ${arrastrando ? "border-brand-500 bg-brand-50" : "border-slate-200 bg-slate-50/60"}`}>
              <div>
                <div className="mx-auto mb-4 grid size-14 place-items-center rounded-2xl bg-white text-brand-600 shadow-sm"><ImageUp size={26} /></div>
                <div className="text-[15px] font-semibold text-slate-800">Suba una foto o use la cámara</div>
                <p className="mx-auto mt-1 max-w-md text-[13px] text-slate-500">{guia.ayuda} También puede arrastrarla aquí.</p>
                <div className="mt-6 flex flex-wrap justify-center gap-3">
                  <button onClick={() => input.current.click()} className="flex h-12 items-center gap-2 rounded-xl bg-brand-600 px-5 text-sm font-semibold text-white shadow-sm hover:bg-brand-700"><ImageUp size={18} /> Subir foto</button>
                  <button onClick={encenderCamara} className="flex h-12 items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50"><Camera size={18} /> Encender cámara</button>
                </div>
                <input ref={input} type="file" accept="image/*" capture="environment" className="hidden"
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) analizar(f, f.name); e.target.value = ""; }} />
              </div>
            </div>
            {ejemplos.length > 0 && (
              <div className="mt-4">
                <div className="mb-2 text-xs font-medium text-slate-500">O pruebe con una foto de esta vista</div>
                <div className="flex flex-wrap gap-2">
                  {ejemplos.map((s) => (
                    <button key={s} onClick={() => usarEjemplo(s)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:border-brand-500 hover:text-brand-700">
                      {s.replace(/\.(jpe?g|png)$/i, "").replaceAll("_", " ")}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {estado === "camara" && (
          <div>
            <div className="relative overflow-hidden rounded-2xl bg-black">
              <video ref={video} playsInline muted className="block max-h-[60vh] w-full object-contain" />
              <div className="pointer-events-none absolute inset-[12%_6%] rounded-xl border-2 border-dashed border-white/70" />
              <span className="absolute top-3 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-3 py-1 text-xs font-medium text-white">{guia.marco}</span>
            </div>
            <div className="mt-4 grid grid-cols-[1fr_auto] gap-2">
              <button onClick={capturar} className="flex h-14 items-center justify-center gap-2 rounded-xl bg-brand-600 text-base font-bold text-white hover:bg-brand-700"><Camera size={20} /> Capturar y analizar</button>
              <button onClick={() => { apagarCamara(); setEstado("listo"); }} className="flex h-14 items-center gap-2 rounded-xl border border-slate-200 px-5 text-sm font-semibold text-slate-600 hover:bg-slate-50"><CameraOff size={18} /> Cancelar</button>
            </div>
          </div>
        )}

        {estado === "analizando" && (
          <div className="relative overflow-hidden rounded-2xl bg-slate-900">
            {foto && <img src={foto} alt="" className="block max-h-[60vh] w-full object-contain opacity-50" />}
            <div className="absolute inset-0 grid place-items-center">
              <div className="flex items-center gap-3 rounded-2xl bg-white px-5 py-3 text-sm font-semibold text-slate-800 shadow-lg"><Loader2 size={18} className="animate-spin text-brand-600" /> Analizando la hoja…</div>
            </div>
          </div>
        )}

        {estado === "resultado" && res && (
          <div className="entra">
            <img src={`data:image/jpeg;base64,${res.annotated_jpeg_b64}`} alt="Resultado del modelo" className="block max-h-[60vh] w-full rounded-2xl bg-slate-900 object-contain" />
            <p className="mt-2 text-xs text-slate-500">{VISTAS[res.vista]?.pie || guia.pie}</p>
          </div>
        )}

        {error && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-[13px] text-red-700"><AlertTriangle size={16} className="mt-0.5 shrink-0" /> {error}</div>
        )}
      </Card>

      {/* ===== Resultado ===== */}
      <div className="flex flex-col gap-5">
        {res && estado === "resultado" ? (
          <>
            <div className={`entra rounded-2xl p-6 text-white ${ok ? "bg-emerald-600" : "bg-red-600"}`}>
              <div className="flex items-center gap-2 text-[13px] font-medium opacity-85">{ok ? <CheckCircle2 size={16} /> : <XCircle size={16} />} Resultado del modelo</div>
              <div className={`mt-1 leading-none font-black tracking-tight ${titulo.length > 16 ? "text-[26px]" : "text-[44px]"}`}>{titulo}</div>
              <p className="mt-3 text-[15px] opacity-95">{textoVeredicto(res, ok)}</p>
            </div>
            <Card className="p-5">
              {res.vista === "superior" ? (
                <>
                  <div className="text-[13px] text-slate-600">
                    Anomalía máxima <b className="tabular-nums text-slate-900">{Number(res.anomalia_max ?? 0).toFixed(2)}</b>
                    {res.umbral_anomalia != null && <> · umbral {Number(res.umbral_anomalia).toFixed(2)}</>}
                  </div>
                  <Puntos puntos={res.puntos} />
                </>
              ) : res.vista === "lateral" ? (
                <Medidor valor={Number(res.puntos?.torcido?.valor ?? 0)} limite={Number(res.puntos?.torcido?.limite ?? 1)} unidad="mm" etiqueta="Separación hoja-mesa" nota={res.puntos?.ondulado?.nota || "Escala estimada, sin patrón de calibración en estas fotos."} />
              ) : (
                <Medidor valor={Number(res.deviation_pct ?? 0)} limite={Number(res.puntos?.torcido?.limite ?? 1)} unidad="%" etiqueta="Desviación del lomo" nota="Flecha máxima del lomo dividida entre el largo de la hoja." />
              )}
              <dl className="mt-5 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-slate-50 py-2.5"><dt className="text-[11px] text-slate-500">Confianza</dt><dd className="text-[15px] font-bold text-slate-900 tabular-nums">{pct(res.confidence, 0)}</dd></div>
                <div className="rounded-xl bg-slate-50 py-2.5"><dt className="text-[11px] text-slate-500">Tiempo</dt><dd className="text-[15px] font-bold text-slate-900 tabular-nums">{Math.round(res.inference_ms)} ms</dd></div>
                <div className="rounded-xl bg-slate-50 py-2.5"><dt className="text-[11px] text-slate-500">Zonas marcadas</dt><dd className="text-[15px] font-bold text-slate-900 tabular-nums">{res.detections?.length ?? 0}</dd></div>
              </dl>
              <div className="mt-5 border-t border-slate-100 pt-4">
                {res.qa ? (
                  <p className="flex items-center gap-2 text-[13px] text-slate-600"><Check size={16} className="text-emerald-600" /> Guardado como {res.qa === res.verdict ? "correcto" : `error (era ${res.qa})`}. Sirve para reentrenar el modelo.</p>
                ) : (
                  <>
                    <div className="mb-2 text-[13px] font-medium text-slate-700">¿El resultado es correcto?</div>
                    <div className="grid grid-cols-2 gap-2">
                      <button onClick={() => calificar(true)} className="flex h-11 items-center justify-center gap-2 rounded-xl bg-slate-900 text-[13px] font-semibold text-white hover:bg-slate-700"><ThumbsUp size={16} /> Correcto</button>
                      <button onClick={() => calificar(false)} className="flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 text-[13px] font-semibold text-slate-600 hover:bg-slate-50"><Flag size={16} /> Se equivocó</button>
                    </div>
                  </>
                )}
              </div>
              <p className="mt-4 text-[11px] text-slate-400">Vista {VISTAS[res.vista]?.etiqueta || res.vista} · modelo {res.model_version} · solicitud {res.request_id}</p>
            </Card>
          </>
        ) : (
          <Card className="p-6">
            <div className="text-[15px] font-semibold text-slate-900">Cómo funciona</div>
            <ol className="mt-3 space-y-3 text-[13px] text-slate-600">
              {guia.pasos.map((paso, i) => (
                <li key={paso}><b className="text-slate-800">{i + 1}.</b> {paso}</li>
              ))}
            </ol>
          </Card>
        )}

        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-[14px] font-semibold text-slate-900">Inspecciones en este equipo</span>
            {total > 0 && <button onClick={() => setHistorial([])} className="text-xs text-slate-400 hover:text-slate-700">Borrar</button>}
          </div>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-slate-50 py-2.5"><div className="text-xl font-bold text-slate-900 tabular-nums">{total}</div><div className="text-[11px] text-slate-500">piezas</div></div>
            <div className="rounded-xl bg-slate-50 py-2.5"><div className="text-xl font-bold text-red-600 tabular-nums">{total ? pct(defectos / total, 0) : "0 %"}</div><div className="text-[11px] text-slate-500">con defecto</div></div>
            <div className="rounded-xl bg-slate-50 py-2.5"><div className="text-xl font-bold text-slate-900 tabular-nums">{historial.filter((x) => x.qa).length}</div><div className="text-[11px] text-slate-500">confirmadas</div></div>
          </div>
          {total > 0 && (
            <ul className="mt-3 divide-y divide-slate-100">
              {historial.slice(0, 8).map((x) => (
                <li key={x.request_id} className="flex items-center gap-3 py-2 text-[13px]">
                  <span className={`size-2.5 rounded-full ${x.verdict === "OK" ? "bg-emerald-500" : "bg-red-500"}`} />
                  <span className="min-w-0 flex-1 truncate text-slate-700">{x.nombre}</span>
                  <span className="tabular-nums text-slate-500">{medidaDe(x)}</span>
                  <span className="text-right text-xs whitespace-nowrap text-slate-400 tabular-nums">{hora(x.fecha)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
