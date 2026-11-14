import { useEffect, useRef, useState } from "react";
import { defectosDe, IMAGENES } from "./catalogo";

// Genera inspecciones con el mismo esquema JSON que enviará el edge (POST /inspecciones)
let semilla = 20261114;
const rnd = () => ((semilla = (semilla * 16807) % 2147483647) - 1) / 2147483646;
const elegir = (a) => a[Math.floor(rnd() * a.length)];
const contador = { PC08: 1480, PC10: 2210, PC12: 1960 };
const TASA = { PC08: 0.14, PC10: 0.07, PC12: 0.06 };

function perfil(maxmm) {
  const n = 60, f = rnd() * 2, g = 0.6 + rnd() * 0.8, pts = [];
  for (let i = 0; i < n; i++) {
    const x = i / (n - 1);
    pts.push(Math.max(0, Math.sin(Math.PI * Math.pow(x, g)) * (0.8 + 0.2 * Math.sin(5 * x + f))));
  }
  const m = Math.max(...pts);
  return pts.map((v) => +(v * (maxmm / m)).toFixed(3));
}

export function crearInspeccion(st, fecha = new Date(), forzar = null) {
  const defecto = forzar ? defectosDe(st).find((d) => d.id === forzar) : rnd() < TASA[st] ? elegir(defectosDe(st)) : null;
  const r = {
    id: `${st}-${++contador[st]}-${Math.floor(rnd() * 1e6)}`,
    estacion: st,
    pieza: `${st}-${String(contador[st]).padStart(5, "0")}`,
    fecha,
    veredicto: defecto ? "DEFECTO" : "OK",
    defecto: defecto?.id ?? null,
    confianza: defecto ? 0.78 + rnd() * 0.2 : 0.9 + rnd() * 0.09,
    imagen: Math.floor(rnd() * IMAGENES.length),
    latencia_ms: Math.round(380 + rnd() * 420),
    modelo: st === "PC08" ? "patchcore-v0.1 + perfil-v0.1" : "api-externa",
    curvatura_mm: null,
    perfil: null,
    caja: null,
  };
  if (st === "PC08") {
    const c = defecto?.id === "torcido" ? 1.08 + rnd() * 1.2 : 0.12 + rnd() * 0.72;
    r.curvatura_mm = +c.toFixed(2);
    r.perfil = perfil(c);
    if (defecto && defecto.tipo === "superficie") r.caja = { x: 22 + rnd() * 52, y: 28 + rnd() * 30, w: 5 + rnd() * 5, h: 26 + rnd() * 14 };
    if (defecto?.id === "ondulado") r.caja = { x: 18 + rnd() * 40, y: 6, w: 26, h: 20 };
  } else if (defecto) {
    r.caja = { x: 3, y: 15, w: 14, h: 70 };
  }
  return r;
}

function historialInicial() {
  const out = [], ahora = Date.now();
  for (let i = 0; i < 420; i++) {
    const t = new Date(ahora - (420 - i) * 9.5 * 60 * 1000 - rnd() * 4 * 60 * 1000);
    out.push(crearInspeccion(elegir(["PC08", "PC08", "PC08", "PC10", "PC12"]), t));
  }
  return out;
}

export function useInspecciones(intervalo = 4000) {
  const [datos, setDatos] = useState(historialInicial);
  const [enVivo, setEnVivo] = useState(true);
  const timer = useRef(null);
  useEffect(() => {
    if (!enVivo) return;
    timer.current = setInterval(() => {
      const st = rnd() < 0.6 ? "PC08" : elegir(["PC10", "PC12"]);
      setDatos((d) => [...d, crearInspeccion(st)]);
    }, intervalo);
    return () => clearInterval(timer.current);
  }, [enVivo, intervalo]);
  const agregar = (r) => setDatos((d) => [...d, r]);
  return { datos, enVivo, setEnVivo, agregar };
}
