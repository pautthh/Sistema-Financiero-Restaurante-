import { useEffect, useState } from 'react'
import { api, leerDecimal, mensajeError } from '../api'
import { LOGO_PREDETERMINADO } from '../imagenes'

export default function Configuracion() {
  const [nombre, setNombre] = useState('')
  const [recargo, setRecargo] = useState('')
  const [comision, setComision] = useState('')
  const [logo, setLogo] = useState('')
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null)

  useEffect(() => {
    api.config.obtener().then((c) => {
      setNombre(c.nombreRestaurante)
      setRecargo(String(c.recargoPct))
      setComision(String(c.comisionPct))
      setLogo(c.logo)
    })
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
