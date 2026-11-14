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

// Catálogo único: un defecto puede pertenecer a varias estaciones
export const DEFECTOS = [
  { id: "torcido", nombre: "Torcido", estaciones: ["PC08"], tipo: "medicion" },
  { id: "ondulado", nombre: "Ondulado del lomo", estaciones: ["PC08"], tipo: "medicion" },
  { id: "golpes", nombre: "Golpes", estaciones: ["PC08"], tipo: "superficie" },
  { id: "huellas", nombre: "Huellas", estaciones: ["PC08"], tipo: "superficie" },
  { id: "poros", nombre: "Poros", estaciones: ["PC08"], tipo: "superficie" },
  { id: "pulido", nombre: "Mal pulido", estaciones: ["PC08"], tipo: "superficie" },
  { id: "quemada", nombre: "Hoja ampollada/quemada", estaciones: ["PC08"], tipo: "superficie" },
  { id: "cacha", nombre: "Desfase de cacha", estaciones: ["PC10", "PC12"], tipo: "superficie" },
];

export const defectoPorId = Object.fromEntries(DEFECTOS.map((d) => [d.id, d]));
export const defectosDe = (st) => DEFECTOS.filter((d) => d.estaciones.includes(st));
