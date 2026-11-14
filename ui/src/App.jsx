import { useEffect, useState } from "react";
import { Sidebar, Topbar, VISTAS } from "./components/Layout";
import { Segmentado } from "./components/ui";
import { ESTACIONES } from "./lib/catalogo";
import { crearInspeccion, useInspecciones } from "./lib/simulador";
import { esHoy, sesion } from "./lib/util";
import EnVivo from "./pages/EnVivo";
import Historial from "./pages/Historial";
import Login from "./pages/Login";
import Operador from "./pages/Operador";
import Resumen from "./pages/Resumen";
import Servicio from "./pages/Servicio";

const SUBTITULOS = {
  resumen: "Turno de hoy en las tres estaciones",
  vivo: "Cada pieza aparece aquí segundos después de la captura",
  operador: "Pantalla para la tablet de la estación",
  historial: "Busca por estación, fecha, defecto o veredicto",
  servicio: "Prueba en vivo de /health e /info a través del túnel",
};

export default function App() {
  const [usuario, setUsuario] = useState(sesion.leer);
  const [vista, setVista] = useState(() => (sesion.leer()?.rol === "operador" ? "vivo" : "resumen"));
  const [estacion, setEstacion] = useState("PC08");
  const { datos, enVivo, setEnVivo, agregar } = useInspecciones();

  // Gancho de demostración: window.imacasaDemo.forzar("PC08", "torcido") inyecta una pieza
  useEffect(() => {
    window.imacasaDemo = { forzar: (st, defecto) => agregar(crearInspeccion(st, new Date(), defecto)) };
  }, []);

  if (!usuario) {
    return <Login onEntrar={(u) => { sesion.guardar(u); setUsuario(u); setVista(u.rol === "operador" ? "vivo" : "resumen"); if (u.estacion) setEstacion(u.estacion); }} />;
  }

  const irA = (v, st) => { setVista(v); if (st) setEstacion(st); };
  const conSelector = (vista === "vivo" || vista === "operador") && usuario.rol !== "operador";
  const defectosHoy = datos.filter((r) => esHoy(r.fecha) && r.veredicto !== "OK").length;
  const titulo = VISTAS.find((v) => v.id === vista)?.nombre + (vista === "vivo" || vista === "operador" ? ` · ${estacion} ${ESTACIONES[estacion].nombre}` : "");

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
          {vista === "resumen" && <Resumen datos={datos} irA={irA} />}
          {vista === "vivo" && <EnVivo datos={datos} estacion={estacion} />}
          {vista === "operador" && <Operador datos={datos} estacion={estacion} />}
          {vista === "historial" && <Historial datos={datos} />}
          {vista === "servicio" && <Servicio />}
        </main>
      </div>
    </div>
  );
}
