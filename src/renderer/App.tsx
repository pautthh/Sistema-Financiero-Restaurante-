import { useEffect, useState } from 'react'
import { api } from './api'
import Entrada from './pages/Entrada'
import Panel from './pages/Panel'
import Costeo from './pages/Costeo'
import Ventas from './pages/Ventas'
import Compras from './pages/Compras'
import Gastos from './pages/Gastos'
import Configuracion from './pages/Configuracion'
import Inventario from './pages/Inventario'
import Reportes from './pages/Reportes'
import Proximamente from './pages/Proximamente'
import { LOGO_PREDETERMINADO } from './imagenes'

const PESTANAS = [
  'Panel principal', 'Costeo de productos', 'Ventas y caja', 'Inventario', 'Compras e insumos', 'Facturación',
  'Gastos', 'Personal y nómina', 'Ganancias y finanzas', 'Reportes', 'Asistente de IA', 'Configuración'
] as const
type Pestana = (typeof PESTANAS)[number]

export default function App() {
  const [abierta, setAbierta] = useState<boolean | null>(null)
  const [existeBase, setExisteBase] = useState(false)
  const [pestana, setPestana] = useState<Pestana>('Panel principal')
  const [nombre, setNombre] = useState('')
  const [logo, setLogo] = useState('')

  useEffect(() => {
    api.sesion.estado().then((s) => {
      setExisteBase(s.existeBase)
      setAbierta(s.abierta)
    })
  }, [])

  useEffect(() => {
    if (abierta) api.config.obtener().then((c) => {
      setNombre(c.nombreRestaurante)
      setLogo(c.logo)
      document.title = c.nombreRestaurante || 'Sistema Financiero'
    })
  }, [abierta, pestana])

  if (abierta === null) return null
  if (!abierta) return <Entrada existeBase={existeBase} alEntrar={() => setAbierta(true)} />

  let contenido
  switch (pestana) {
    case 'Panel principal': contenido = <Panel />; break
    case 'Costeo de productos': contenido = <Costeo />; break
    case 'Ventas y caja': contenido = <Ventas />; break
    case 'Inventario': contenido = <Inventario />; break
    case 'Compras e insumos': contenido = <Compras />; break
    case 'Reportes': contenido = <Reportes />; break
    case 'Gastos': contenido = <Gastos />; break
    case 'Configuración': contenido = <Configuracion />; break
    default: contenido = <Proximamente titulo={pestana} />
  }

  return (
    <>
      <header className="cabecera">
        <div className="marca">
          <img src={logo || LOGO_PREDETERMINADO} alt="" className="logo" />
          <div className="nombre">{nombre || 'Sistema Financiero'}</div>
        </div>
        <nav className="pestanas" aria-label="Herramientas">
          {PESTANAS.map((p) => (
            <button key={p} aria-current={p === pestana ? 'page' : undefined} onClick={() => setPestana(p)}>
              {p}
            </button>
          ))}
        </nav>
      </header>
      <main>{contenido}</main>
    </>
  )
}
