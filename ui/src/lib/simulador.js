import { useCallback, useEffect, useRef, useState } from "react";
import { defectoPorId, defectosDe, IMAGENES, LIMITE_MM, MODELOS, zonaDe } from "./catalogo";

// Genera inspecciones con el mismo esquema JSON que enviará el edge (POST /inspecciones).
// Al conectar la API real, se reemplaza useInspecciones por una suscripción al WebSocket.

let semilla = 20261114;
const rnd = () => ((semilla = (semilla * 16807) % 2147483647) - 1) / 2147483646;
const entre = (a, b) => a + rnd() * (b - a);
const elegir = (a) => a[Math.floor(rnd() * a.length)];
const contador = { PC08: 1480, PC10: 2210, PC12: 1960 };
const PROB = { torcido: 0.11, ondulado: 0.04, golpes: 0.035, huellas: 0.03, poros: 0.015, pulido: 0.025, quemada: 0.01 };
const OPERADORES = ["J. Hernández", "M. López", "C. Rivera"];
const PRIORIDAD = ["rechazar", "apartar", "reenderezar"];

function perfil(maxmm, forma) {
  const n = 60, pts = [];
  const centro = forma === "punta" ? 0.92 : forma === "talon" ? 0.2 : entre(0.4, 0.7);
  const ancho = forma === "arco" ? entre(0.28, 0.4) : entre(0.18, 0.26);
  for (let i = 0; i < n; i++) {
    const x = i / (n - 1);
    pts.push(Math.exp(-((x - centro) ** 2) / (2 * ancho ** 2)) + 0.04 * Math.sin(18 * x));
  }
  const m = Math.max(...pts);
  return pts.map((v) => +Math.max(0, (v * maxmm) / m).toFixed(3));
}

// Zona donde la hoja más se separa del mármol: lo que el operador debe corregir
export function zonaCorreccion(p) {
  const max = Math.max(...p), i = p.indexOf(max), u = max * 0.7;
  let a = i, b = i;
  while (a > 0 && p[a - 1] >= u) a--;
  while (b < p.length - 1 && p[b + 1] >= u) b++;
  const pct = (k) => Math.round((k / (p.length - 1)) * 100);
  return { desde: pct(a), hasta: pct(b), pico: pct(i), max, zona: zonaDe(pct(i)) };
}

export function evaluar(r) {
  const fallas = Object.entries(r.puntos).filter(([, v]) => v.estado === "defecto").map(([k]) => k);
  r.defectos = fallas;
  if (fallas.length) {
    r.veredicto = "DEFECTO";
    r.accion = PRIORIDAD.find((a) => fallas.some((f) => defectoPorId[f].accion === a));
  } else if (Object.values(r.puntos).some((v) => v.estado === "pendiente")) {
    r.veredicto = "PENDIENTE";
    r.accion = "pendiente";
  } else {
    r.veredicto = "OK";
    r.accion = "ok";
  }
  return r;
}

function puntosPC08(previa) {
  const pts = {};
  // Torcido: medición del perfil lateral
  let curv, forma = elegir(["arco", "arco", "punta", "talon"]);
  if (previa) {
    forma = previa.forma;
    curv = rnd() < 0.85 ? entre(0.25, 0.85) : entre(1.02, 1.3);
  } else {
    curv = rnd() < PROB.torcido ? entre(1.08, 2.3) : entre(0.12, 0.8);
  }
  const p = perfil(curv, forma);
  pts.torcido = { estado: curv > LIMITE_MM ? "defecto" : "ok", valor: +curv.toFixed(2), limite: LIMITE_MM, perfil: p, forma, conf: entre(0.95, 0.995) };
  // Ondulado del lomo: pico a pico del borde superior
  const ond = previa ? entre(0.08, 0.35) : rnd() < PROB.ondulado ? entre(0.56, 0.95) : entre(0.06, 0.38);
  pts.ondulado = { estado: ond > 0.5 ? "defecto" : "ok", valor: +ond.toFixed(2), limite: 0.5, conf: entre(0.93, 0.99), desde: Math.round(entre(15, 55)) };
  // Enconchado: lo registra el operador con la galga
  pts.enconchado = { estado: "pendiente", valor: null, limite: 1.0 };
  // Superficie: detección de anomalías
  for (const id of ["golpes", "huellas", "poros", "pulido", "quemada"]) {
    const sale = !previa && rnd() < PROB[id];
    const marcas = sale
      ? Array.from({ length: id === "poros" ? Math.ceil(entre(1, 4)) : 1 }, () => ({
          x: Math.round(entre(18, 88)), y: Math.round(entre(20, 85)), r: id === "poros" ? 2.2 : id === "pulido" ? 9 : 5,
        }))
      : [];
    pts[id] = { estado: sale ? "defecto" : "ok", conf: sale ? entre(0.78, 0.97) : entre(0.9, 0.99), marcas };
  }
  return pts;
}

export function crearInspeccion(st, fecha = new Date(), { previa = null, forzar = null } = {}) {
  const r = {
    id: `${st}-${Math.floor(rnd() * 1e9)}`,
    estacion: st,
    fecha,
    imagen: previa ? previa.imagen : Math.floor(rnd() * IMAGENES.length),
    latencia_ms: Math.round(entre(380, 820)),
  };
  if (previa) {
    Object.assign(r, { pieza: previa.pieza, modelo: previa.modelo, lote: previa.lote, cara: previa.cara, intento: previa.intento + 1, operador: previa.operador });
  } else {
    contador[st]++;
    Object.assign(r, {
      pieza: `${st}-${String(contador[st]).padStart(5, "0")}`, modelo: elegir(MODELOS), lote: `L-${2611}${Math.floor(entre(10, 15))}`,
      cara: "A", intento: 1, operador: elegir(OPERADORES),
    });
  }
  if (st === "PC08") {
    r.modelo_ia = "patchcore-v0.1 · perfil-v0.1";
    r.puntos = puntosPC08(previa ? { forma: previa.puntos.torcido.forma } : null);
    if (forzar) {
      const f = r.puntos[forzar];
      f.estado = "defecto";
      if (forzar === "torcido") { const v = entre(1.25, 1.9); f.valor = +v.toFixed(2); f.perfil = perfil(v, "arco"); f.forma = "arco"; }
      else if (forzar === "ondulado") f.valor = 0.72;
      else f.marcas = [{ x: Math.round(entre(40, 70)), y: Math.round(entre(35, 65)), r: forzar === "pulido" ? 9 : 5 }];
    }
  } else {
    r.modelo_ia = "api-externa";
    const sale = forzar === "cacha" || rnd() < 0.065;
    r.puntos = { cacha: { estado: sale ? "defecto" : "ok", conf: entre(0.85, 0.98), marcas: sale ? [{ x: 4, y: 50, r: 7 }] : [] } };
  }
  return evaluar(r);
}

function historialInicial() {
  const out = [], ahora = Date.now();
  for (let i = 0; i < 460; i++) {
    const t = new Date(ahora - (460 - i) * 9 * 60 * 1000 - rnd() * 4 * 60 * 1000);
    const r = crearInspeccion(elegir(["PC08", "PC08", "PC08", "PC10", "PC12"]), t);
    if (r.puntos.enconchado) {
      const malo = rnd() < 0.02;
      r.puntos.enconchado = { ...r.puntos.enconchado, estado: malo ? "defecto" : "ok", valor: malo ? 1.3 : +entre(0.1, 0.7).toFixed(1), por: r.operador };
      evaluar(r);
    }
    out.push(r);
    if (r.accion === "reenderezar" && rnd() < 0.9) {
      out.push(crearInspeccion("PC08", new Date(t.getTime() + 4 * 60 * 1000), { previa: r }));
      const re = out.at(-1);
      re.puntos.enconchado = { ...re.puntos.enconchado, estado: "ok", valor: 0.3, por: re.operador };
      evaluar(re);
    }
  }
  return out.sort((a, b) => a.fecha - b.fecha);
}

export function useInspecciones(intervalo = 6000) {
  const [datos, setDatos] = useState(historialInicial);
  const [enVivo, setEnVivo] = useState(true);
  const cola = useRef([]);

  const agregar = useCallback((r) => {
    setDatos((d) => [...d, r]);
    if (r.accion === "reenderezar") cola.current.push(r);
  }, []);

  useEffect(() => {
    if (!enVivo) return;
    const t = setInterval(() => {
      if (cola.current.length && rnd() < 0.45) {
        agregar(crearInspeccion("PC08", new Date(), { previa: cola.current.shift() }));
      } else {
        agregar(crearInspeccion(rnd() < 0.6 ? "PC08" : elegir(["PC10", "PC12"])));
      }
    }, intervalo);
    return () => clearInterval(t);
  }, [enVivo, intervalo, agregar]);

  // El operador registra el enconchado o confirma la acción: se vuelve a evaluar la pieza
  const actualizar = useCallback((id, fn) => {
    setDatos((d) => d.map((r) => {
      if (r.id !== id) return r;
      const n = structuredClone(r);
      fn(n);
      return evaluar(n);
    }));
  }, []);

  // Trae de vuelta la última pieza enviada a re-enderezar (para demostraciones)
  const reintentar = useCallback(() => {
    const p = cola.current.shift();
    if (p) agregar(crearInspeccion("PC08", new Date(), { previa: p }));
  }, [agregar]);

  return { datos, enVivo, setEnVivo, agregar, actualizar, reintentar };
}
