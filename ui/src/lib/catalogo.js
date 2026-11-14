import m1 from "../assets/m1.jpg";
import m2 from "../assets/m2.jpg";
import m3 from "../assets/m3.jpg";

export const IMAGENES = [m1, m2, m3];
export const LIMITE_MM = 1.0;

export const ESTACIONES = {
  PC08: { codigo: "PC08", nombre: "Enderezado", equipo: "Grupo Maíz", propia: true, color: "var(--color-pc08)" },
  PC10: { codigo: "PC10", nombre: "Montaje", equipo: "Equipo PC10", propia: false, color: "var(--color-pc10)" },
  PC12: { codigo: "PC12", nombre: "Inyectado", equipo: "Equipo PC12", propia: false, color: "var(--color-pc12)" },
};

// Cómo se revisa cada punto
export const METODOS = {
  lateral: { nombre: "Cámara lateral + contraluz", corto: "Perfil" },
  rasante: { nombre: "Cámara superior + luz rasante", corto: "Rasante" },
  difusa: { nombre: "Cámara superior + luz difusa", corto: "Difusa" },
  color: { nombre: "Cámara superior a color", corto: "Color" },
  galga: { nombre: "Instrumento: regla + galgas", corto: "Galga" },
};

// Los 8 puntos a evaluar de PC08 (+ el de PC10/PC12). Un defecto puede pertenecer a varias estaciones.
// accion: qué hace el operador si falla. Valores propuestos, a validar con IMACASA.
export const DEFECTOS = [
  { id: "torcido", nombre: "Torcido", estaciones: ["PC08"], metodo: "lateral", tarea: "Medición", limite: 1.0, unidad: "mm", accion: "reenderezar",
    que: "La hoja no asienta plana sobre el mármol." },
  { id: "ondulado", nombre: "Ondulado del lomo", estaciones: ["PC08"], metodo: "lateral", tarea: "Medición", limite: 0.5, unidad: "mm", accion: "reenderezar",
    que: "El lomo forma ondas en vez de una línea suave." },
  { id: "enconchado", nombre: "Enconchado", estaciones: ["PC08"], metodo: "galga", tarea: "Manual", limite: 1.0, unidad: "mm", accion: "reenderezar",
    que: "La hoja se comba de lado a lado, como concha." },
  { id: "golpes", nombre: "Golpes", estaciones: ["PC08"], metodo: "rasante", tarea: "IA · anomalías", accion: "apartar",
    que: "Abolladuras por el martillo o la prensa." },
  { id: "huellas", nombre: "Huellas", estaciones: ["PC08"], metodo: "rasante", tarea: "IA · anomalías", accion: "apartar",
    que: "Marcas del martillo o del yunque en la superficie." },
  { id: "poros", nombre: "Poros", estaciones: ["PC08"], metodo: "difusa", tarea: "IA · anomalías", accion: "rechazar",
    que: "Huecos pequeños en la superficie del acero." },
  { id: "pulido", nombre: "Mal pulido", estaciones: ["PC08"], metodo: "difusa", tarea: "IA · anomalías", accion: "apartar",
    que: "Zonas opacas, rayas o acabado irregular." },
  { id: "quemada", nombre: "Hoja ampollada/quemada", estaciones: ["PC08"], metodo: "color", tarea: "IA · anomalías", accion: "rechazar",
    que: "Burbujas o coloración por exceso de calor." },
  { id: "cacha", nombre: "Desfase de cacha", estaciones: ["PC10", "PC12"], metodo: "difusa", tarea: "IA", accion: "apartar",
    que: "La cacha no queda alineada con la espiga." },
];

export const ACCIONES = {
  ok: { nombre: "Pasar a la siguiente estación", corto: "Aprobada", tono: "ok" },
  reenderezar: { nombre: "Volver a enderezar", corto: "Re-enderezar", tono: "warn" },
  apartar: { nombre: "Apartar para revisión de calidad", corto: "Apartar", tono: "bad" },
  rechazar: { nombre: "Rechazar pieza", corto: "Rechazo", tono: "bad" },
  pendiente: { nombre: "Completar revisión manual", corto: "Pendiente", tono: "neutral" },
};

export const MODELOS = [
  { nombre: 'Machete 18"', largo_mm: 457 },
  { nombre: 'Machete 22"', largo_mm: 559 },
  { nombre: 'Machete 24"', largo_mm: 610 },
];

export const ZONAS = [
  { id: "espiga", nombre: "Espiga", desde: 0, hasta: 12 },
  { id: "talon", nombre: "Talón", desde: 12, hasta: 35 },
  { id: "cuerpo", nombre: "Cuerpo", desde: 35, hasta: 80 },
  { id: "punta", nombre: "Punta", desde: 80, hasta: 100 },
];
export const zonaDe = (x) => ZONAS.find((z) => x >= z.desde && x < z.hasta) ?? ZONAS.at(-1);

export const defectoPorId = Object.fromEntries(DEFECTOS.map((d) => [d.id, d]));
export const defectosDe = (st) => DEFECTOS.filter((d) => d.estaciones.includes(st));
export const nombreDefecto = (id) => (id ? defectoPorId[id]?.nombre : "—");
