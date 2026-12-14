import { useState } from 'react'
import { api } from '../api'
import { LOGO_PREDETERMINADO } from '../imagenes'

export default function Entrada({ existeBase, alEntrar }: { existeBase: boolean; alEntrar: () => void }) {
  const [clave, setClave] = useState('')
  const [repetir, setRepetir] = useState('')
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)

  async function enviar(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (!existeBase && clave !== repetir) return setError('Las contraseñas no coinciden')
    setOcupado(true)
    const r = existeBase ? await api.sesion.abrir(clave) : await api.sesion.crear(clave)
    setOcupado(false)
    if (r.ok) alEntrar()
    else setError(r.error)
  }

  return (
    <div className="entrada">
      <form className="panel" onSubmit={enviar}>
        <img src={LOGO_PREDETERMINADO} alt="Solo Pinchos de Casa" className="logo-entrada" />
        <h1>{existeBase ? 'Entrar' : 'Crear contraseña'}</h1>
        {!existeBase && (
          <p className="sub">
            Tus datos se guardan cifrados en esta computadora con esta contraseña. Anótala en un lugar seguro: sin ella
            no se pueden abrir los datos ni los respaldos.
          </p>
        )}
        <label className="campo">
          Contraseña
          <input type="password" value={clave} onChange={(e) => setClave(e.target.value)} autoFocus />
        </label>
        {!existeBase && (
          <label className="campo">
            Repetir contraseña
            <input type="password" value={repetir} onChange={(e) => setRepetir(e.target.value)} />
          </label>
        )}
        {error && <div className="error" role="alert">{error}</div>}
        <button className="btn primario" type="submit" disabled={ocupado || !clave}>
          {existeBase ? 'Entrar' : 'Crear y entrar'}
        </button>
      </form>
    </div>
  )
}
