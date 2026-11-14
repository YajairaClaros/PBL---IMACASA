import { useEffect, useState } from "react";
import { Sidebar, Topbar, VISTAS } from "./components/Layout";
import { Segmentado } from "./components/ui";
import { ESTACIONES } from "./lib/catalogo";
import { crearInspeccion, useInspecciones } from "./lib/simulador";
import { esHoy, sesion } from "./lib/util";
import Defectos from "./pages/Defectos";
import Estacion from "./pages/Estacion";
import Historial from "./pages/Historial";
import Login from "./pages/Login";
import Resumen from "./pages/Resumen";
import Servicio from "./pages/Servicio";

const SUBTITULOS = {
  estacion: "Cada machete aparece aquí segundos después de la captura",
  resumen: "Turno de hoy en las tres estaciones",
  defectos: "Qué defectos salen más, dónde aparecen y si el re-enderezado funciona",
  historial: "Busca por estación, fecha, defecto o resultado",
  servicio: "Prueba en vivo de /health e /info a través del túnel",
};

export default function App() {
  const [usuario, setUsuario] = useState(sesion.leer);
  const [vista, setVista] = useState(() => (sesion.leer()?.rol === "operador" ? "estacion" : "resumen"));
  const [estacion, setEstacion] = useState("PC08");
  const { datos, enVivo, setEnVivo, agregar, actualizar, reintentar } = useInspecciones();

  // Para demostraciones: en la consola del navegador, imacasaDemo.forzar("PC08", "torcido")
  useEffect(() => {
    window.imacasaDemo = { forzar: (st, defecto) => agregar(crearInspeccion(st, new Date(), { forzar: defecto })), reintentar };
  }, [agregar, reintentar]);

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
        onSalir={() => { sesion.borrar(); setUsuario(null); }} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar titulo={titulo} subtitulo={SUBTITULOS[vista]} enVivo={enVivo} setEnVivo={setEnVivo}>
          {conSelector && (
            <Segmentado valor={estacion} onChange={setEstacion}
              opciones={Object.values(ESTACIONES).map((e) => ({ valor: e.codigo, etiqueta: `${e.codigo} ${e.nombre}` }))} />
          )}
        </Topbar>
        <main className="scroll-fino flex-1 overflow-y-auto px-8 py-6 max-md:px-4">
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
