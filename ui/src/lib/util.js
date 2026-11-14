export const hora = (d) => d.toLocaleTimeString("es-SV", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
export const fechaHora = (d) =>
  d.toLocaleString("es-SV", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
export const diaISO = (d) => {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return z.toISOString().slice(0, 10);
};
export const pct = (v, dec = 1) => `${(v * 100).toFixed(dec)} %`;
export const esHoy = (d) => diaISO(d) === diaISO(new Date());

export async function sha256(texto) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export const sesion = {
  leer() { try { return JSON.parse(sessionStorage.getItem("imacasa-sesion")); } catch { return null; } },
  guardar(v) { try { sessionStorage.setItem("imacasa-sesion", JSON.stringify(v)); } catch { /* sin almacenamiento */ } },
  borrar() { try { sessionStorage.removeItem("imacasa-sesion"); } catch { /* sin almacenamiento */ } },
};

// Usuarios de demostración (hash SHA-256). En producción: POST /auth en la API devuelve un token por turno.
export const USUARIOS = {
  supervisor: { hash: "aaa021a5e35fdb52215c8ade238f7e592ca794d084d8ec84af3cacee4a5b4411", nombre: "Supervisor de calidad", rol: "supervisor" },
  "operador.pc08": { hash: "ac7800e41bc91ac3e3d648ead968d67491633535fac069f1fef299b6951a9dc1", nombre: "Operador PC08", rol: "operador", estacion: "PC08" },
};
