// Llamadas al servicio de inferencia. El dashboard se sirve desde la misma API (mismo origen),
// así que el navegador reutiliza el usuario y la contraseña que pidió al abrir la página.
const BASE = (import.meta.env.VITE_API_BASE ?? "").replace(/\/$/, "");
const CABECERAS = { "ngrok-skip-browser-warning": "1" };

const MENSAJES = {
  401: "La sesión venció. Recargue la página e ingrese de nuevo.",
  413: "La imagen pesa más de 15 MB.",
  422: "No se encontró la hoja en la foto. Tómela desde arriba, con la hoja completa y sobre un fondo uniforme.",
};

async function pedir(ruta, opciones = {}) {
  let res;
  try {
    res = await fetch(BASE + ruta, { credentials: "same-origin", ...opciones, headers: { ...CABECERAS, ...opciones.headers } });
  } catch {
    throw new Error("No hay conexión con el servicio.");
  }
  if (!res.ok) {
    let detalle = "";
    try { detalle = (await res.json()).detail; } catch { /* sin cuerpo JSON */ }
    const delServicio = res.status === 422 && typeof detalle === "string" && detalle;
    const err = new Error(delServicio || MENSAJES[res.status] || (typeof detalle === "string" && detalle) || `Error ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return res;
}

export const api = {
  info: async () => (await pedir("/info")).json(),
  samples: async () => (await pedir("/samples")).json(),
  sample: async (nombre) => (await pedir(`/samples/${encodeURIComponent(nombre)}`)).blob(),
  // vista: "superior" (recorte de la hoja), "lateral" (torcido en mm) o "rectitud" (flecha del lomo).
  predict: async (blob, nombre = "foto.jpg", vista = "superior") => {
    const form = new FormData();
    form.append("file", blob, nombre);
    return (await pedir(`/predict?annotated=true&vista=${vista}`, { method: "POST", body: form })).json();
  },
  feedback: async (request_id, qa_verdict) =>
    (await pedir("/feedback", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ request_id, qa_verdict }) })).json(),
};
