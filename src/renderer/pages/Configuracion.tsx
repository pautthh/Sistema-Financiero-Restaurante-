import { useEffect, useState } from 'react'
import { api, leerDecimal, mensajeError } from '../api'
import { LOGO_PREDETERMINADO } from '../imagenes'
import type { Acompanante, Insumo } from '../../shared/tipos'

export default function Configuracion() {
  const [nombre, setNombre] = useState('')
  const [recargo, setRecargo] = useState('')
  const [comision, setComision] = useState('')
  const [logo, setLogo] = useState('')
  const [acompanantes, setAcompanantes] = useState<Acompanante[]>([])
  const [insumos, setInsumos] = useState<Insumo[]>([])
  const [nuevoAcomp, setNuevoAcomp] = useState('')
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null)

  useEffect(() => {
    api.config.obtener().then((c) => {
      setNombre(c.nombreRestaurante)
      setRecargo(String(c.recargoPct))
      setComision(String(c.comisionPct))
      setLogo(c.logo)
    })
    api.acompanantes.listar().then(setAcompanantes)
    api.insumos.listar().then(setInsumos)
  }, [])

  async function guardar(e: React.FormEvent) {
    e.preventDefault()
    try {
      await api.config.guardar({ nombreRestaurante: nombre, recargoPct: leerDecimal(recargo) ?? 0, comisionPct: leerDecimal(comision) ?? 0 })
      setMensaje({ tipo: 'ok', texto: 'Guardado.' })
    } catch (err) {
      setMensaje({ tipo: 'error', texto: mensajeError(err) })
    }
  }

  async function elegirLogo() {
    try {
      const c = await api.config.elegirLogo()
      if (c) {
        setLogo(c.logo)
        setMensaje({ tipo: 'ok', texto: 'Logo guardado. Se verá arriba al cambiar de pestaña.' })
      }
    } catch (err) {
      setMensaje({ tipo: 'error', texto: mensajeError(err) })
    }
  }

  async function quitarLogo() {
    await api.config.guardar({ logo: '' })
    setLogo('')
  }

  async function guardarAcomp(a: { id?: number; nombre: string; insumoId: number | null }) {
    try {
      setAcompanantes(await api.acompanantes.guardar(a))
    } catch (err) {
      setMensaje({ tipo: 'error', texto: mensajeError(err) })
    }
  }

  async function agregarAcomp() {
    if (!nuevoAcomp.trim()) return
    // Si hay un insumo con el mismo nombre, se liga a él para descontarlo del inventario.
    const ins = insumos.find((i) => i.nombre.toLowerCase() === nuevoAcomp.trim().toLowerCase())
    await guardarAcomp({ nombre: nuevoAcomp, insumoId: ins?.id ?? null })
    setNuevoAcomp('')
  }

  async function respaldar() {
    const r = await api.respaldo.crear()
    if (r.ok) setMensaje({ tipo: 'ok', texto: `Respaldo guardado en ${r.ruta}` })
    else if (r.error !== 'Cancelado') setMensaje({ tipo: 'error', texto: r.error })
  }

  return (
    <>
      <h1>Configuración</h1>
      <form className="panel" onSubmit={guardar}>
        <h2>Restaurante y Rappi</h2>
        <div className="form">
          <label className="campo">Nombre del restaurante<input value={nombre} onChange={(e) => setNombre(e.target.value)} /></label>
          <label className="campo">Recargo en Rappi (%)<input value={recargo} onChange={(e) => setRecargo(e.target.value)} /></label>
          <label className="campo">Comisión de Rappi (%)<input value={comision} onChange={(e) => setComision(e.target.value)} /></label>
          <button className="btn primario" type="submit">Guardar</button>
        </div>
        <p className="chico">Con una comisión de 30%, el recargo tendría que ser de 43% para recibir lo mismo que en el local.</p>
      </form>
      <div className="panel">
        <h2>Acompañantes</h2>
        <p className="sub">
          Se escogen al vender un pincho o un chorizo. Si están ligados a un insumo, cada venta lo descuenta del inventario
          y suma su costo.
        </p>
        {acompanantes.map((a) => (
          <div className="form" key={a.id}>
            <label className="campo">Nombre
              <input defaultValue={a.nombre} onBlur={(e) => e.target.value.trim() !== a.nombre && guardarAcomp({ ...a, nombre: e.target.value })} />
            </label>
            <label className="campo">Insumo que descuenta
              <select value={a.insumoId ?? ''} onChange={(e) => guardarAcomp({ ...a, insumoId: e.target.value ? Number(e.target.value) : null })}>
                <option value="">Ninguno</option>
                {insumos.map((i) => <option key={i.id} value={i.id}>{i.nombre}</option>)}
              </select>
            </label>
            <button className="btn peque" onClick={() => api.acompanantes.archivar(a.id).then(setAcompanantes)}>Quitar</button>
          </div>
        ))}
        <div className="form">
          <label className="campo">Nuevo acompañante<input value={nuevoAcomp} onChange={(e) => setNuevoAcomp(e.target.value)} placeholder="Yuca" /></label>
          <button className="btn" onClick={agregarAcomp}>Agregar</button>
        </div>
      </div>
      <div className="panel">
        <h2>Logo</h2>
        <div className="fila">
          <img src={logo || LOGO_PREDETERMINADO} alt="Logo actual" className="vista-logo" />
          <button className="btn" onClick={elegirLogo}>Cambiar logo</button>
          {logo && <button className="btn" onClick={quitarLogo}>Volver al logo original</button>}
        </div>
        <p className="chico">PNG, JPG, WEBP o SVG de hasta 2 MB.</p>
      </div>
      <div className="panel">
        <h2>Respaldos</h2>
        <p className="sub">
          Cada vez que cierras el programa se guarda una copia en Documentos, carpeta “Respaldos Sistema Financiero” (se
          guardan las últimas 30). Las copias están cifradas y se abren con tu misma contraseña. Te recomendamos guardar
          también una copia en una memoria USB.
        </p>
        <div className="fila"><button className="btn" onClick={respaldar}>Guardar un respaldo ahora</button></div>
      </div>
      {mensaje && <div className={mensaje.tipo} role="status">{mensaje.texto}</div>}
    </>
  )
}
