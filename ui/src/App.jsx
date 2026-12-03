import { useEffect, useState } from "react";
import { Sidebar, Topbar, VISTAS } from "./components/Layout";
import { Segmentado } from "./components/ui";
import { ESTACIONES } from "./lib/catalogo";
import { api } from "./lib/api";
import { crearInspeccion, useInspecciones } from "./lib/simulador";
import { esHoy, sesion } from "./lib/util";
import Defectos from "./pages/Defectos";
import Estacion from "./pages/Estacion";
import Historial from "./pages/Historial";
import Inspeccionar from "./pages/Inspeccionar";
import Login from "./pages/Login";
import Resumen from "./pages/Resumen";
import Servicio from "./pages/Servicio";

const SUBTITULOS = {
  inspeccionar: "Suba una foto o use la cámara: el modelo revisa la rectitud de la hoja",
  estacion: "Simulación de la línea con el mismo formato de datos que enviará la cámara",
  resumen: "Turno de hoy en las tres estaciones",
  defectos: "Qué defectos salen más, dónde aparecen y si el re-enderezado funciona",
  historial: "Busca por estación, fecha, defecto o resultado",
  servicio: "Prueba en vivo de /health e /info a través del túnel",
};

// Usuario cuando el dashboard se abre desde la API: el navegador ya pidió las credenciales del .env
const USUARIO_SERVICIO = { usuario: "imacasa", nombre: "Ingeniería de calidad", rol: "supervisor", estacion: null, servicio: true };

export default function App() {
  const [info, setInfo] = useState(null);
  const [conexion, setConexion] = useState("probando"); // probando | servicio | local
  const [usuario, setUsuario] = useState(sesion.leer);
  const [vista, setVista] = useState("inspeccionar");
  const [estacion, setEstacion] = useState("PC08");
  const { datos, enVivo, setEnVivo, agregar, actualizar, reintentar } = useInspecciones();

  // Para demostraciones: en la consola del navegador, imacasaDemo.forzar("PC08", "torcido")
  useEffect(() => {
    window.imacasaDemo = { forzar: (st, defecto) => agregar(crearInspeccion(st, new Date(), { forzar: defecto })), reintentar };
  }, [agregar, reintentar]);

  useEffect(() => {
    api.info()
      .then((i) => { setInfo(i); setConexion("servicio"); setUsuario((u) => u ?? USUARIO_SERVICIO); })
      .catch(() => setConexion("local"));
  }, []);

  if (conexion === "probando") {
    return <div className="grid h-full place-items-center text-sm text-slate-500">Conectando con el servicio…</div>;
  }

  if (!usuario) {
    return <Login onEntrar={(u) => { sesion.guardar(u); setUsuario(u); setVista(u.rol === "operador" ? "estacion" : "resumen"); if (u.estacion) setEstacion(u.estacion); }} />;
  }

  const irA = (v, st) => { setVista(v); if (st) setEstacion(st); };
  const conSelector = vista === "estacion" && usuario.rol !== "operador";
  const defectosHoy = datos.filter((r) => esHoy(r.fecha) && r.veredicto === "DEFECTO").length;
  const titulo = VISTAS.find((v) => v.id === vista)?.nombre + (vista === "estacion" ? ` · ${estacion} ${ESTACIONES[estacion].nombre}` : "");

  return (
    <div className="flex h-full">
      <Sidebar vista={vista} setVista={setVista} usuario={usuario} conteoDefectos={defectosHoy}
        onSalir={usuario.servicio ? null : () => { sesion.borrar(); setUsuario(null); }} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar titulo={titulo} subtitulo={SUBTITULOS[vista]} enVivo={enVivo} setEnVivo={setEnVivo}>
          {conSelector && (
            <Segmentado valor={estacion} onChange={setEstacion}
              opciones={Object.values(ESTACIONES).map((e) => ({ valor: e.codigo, etiqueta: `${e.codigo} ${e.nombre}` }))} />
          )}
        </Topbar>
        <main className="scroll-fino flex-1 overflow-y-auto px-8 py-6 max-md:px-4">
          {vista === "inspeccionar" && (conexion === "servicio" ? <Inspeccionar info={info} />
            : <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-[13px] text-amber-800">Para inspeccionar fotos, abra el dashboard desde el servicio: el enlace del túnel o http://localhost:8000.</div>)}
          {vista === "estacion" && <Estacion datos={datos} estacion={estacion} usuario={usuario} actualizar={actualizar} />}
          {vista === "resumen" && <Resumen datos={datos} irA={irA} />}
          {vista === "defectos" && <Defectos datos={datos} />}
          {vista === "historial" && <Historial datos={datos} />}
          {vista === "servicio" && <Servicio />}
        </main>
      </div>
    </div>
  );
}
