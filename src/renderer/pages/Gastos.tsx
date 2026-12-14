import { useEffect, useState } from 'react'
import { api, hoyISO, leerNumero, mensajeError, pesos } from '../api'
import { CATEGORIAS_GASTO, type Gasto } from '../../shared/tipos'

export default function Gastos() {
  const [mes, setMes] = useState(hoyISO().slice(0, 7))
  const [gastos, setGastos] = useState<Gasto[]>([])
  const [form, setForm] = useState({ fecha: hoyISO(), categoria: CATEGORIAS_GASTO[0] as string, tipo: 'fijo' as 'fijo' | 'variable', descripcion: '', monto: '' })
  const [error, setError] = useState('')

  const cargar = () => api.gastos.listar(mes).then(setGastos)
  useEffect(() => { cargar() }, [mes])

  async function guardar(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    try {
      await api.gastos.registrar({ ...form, monto: leerNumero(form.monto) ?? 0 })
      setForm({ ...form, descripcion: '', monto: '' })
      cargar()
    } catch (err) {
      setError(mensajeError(err))
    }
  }

  const total = gastos.reduce((s, g) => s + g.monto, 0)
  const porCategoria = [...gastos.reduce((m, g) => m.set(g.categoria, (m.get(g.categoria) ?? 0) + g.monto), new Map<string, number>())]
    .sort((a, b) => b[1] - a[1])

  return (
    <>
      <div className="encabezado">
        <div>
          <h1>Gastos</h1>
          <p className="sub">Arriendo, servicios, carbón y todo lo que no es insumo de un producto.</p>
        </div>
        <label className="campo">Mes<input type="month" value={mes} onChange={(e) => setMes(e.target.value)} /></label>
      </div>

      <form className="panel" onSubmit={guardar}>
        <h2>Registrar gasto</h2>
        <div className="form">
          <label className="campo">Fecha<input type="date" value={form.fecha} onChange={(e) => setForm({ ...form, fecha: e.target.value })} /></label>
          <label className="campo">Categoría
            <select value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value })}>
              {CATEGORIAS_GASTO.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label className="campo">Tipo
            <select value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value as 'fijo' | 'variable' })}>
              <option value="fijo">Fijo (cada mes)</option>
              <option value="variable">Variable</option>
            </select>
          </label>
          <label className="campo">Descripción<input value={form.descripcion} onChange={(e) => setForm({ ...form, descripcion: e.target.value })} /></label>
          <label className="campo">Monto<input inputMode="numeric" value={form.monto} onChange={(e) => setForm({ ...form, monto: e.target.value })} /></label>
          <button className="btn primario" type="submit">Guardar gasto</button>
        </div>
        {error && <div className="error" role="alert">{error}</div>}
      </form>

      <div className="tarjetas">
        <div className="tarjeta"><span className="etiqueta">Total del mes</span><span className="grande">{pesos(total)}</span><span className="chico">{gastos.length} gastos</span></div>
        {porCategoria.slice(0, 3).map(([c, m]) => (
          <div className="tarjeta" key={c}><span className="etiqueta">{c}</span><span className="grande">{pesos(m)}</span><span className="chico">{total ? Math.round((m / total) * 100) : 0}% del mes</span></div>
        ))}
      </div>

      {gastos.length === 0 ? <p className="sub">No hay gastos en este mes.</p> : (
        <div className="tabla-caja">
          <table className="t">
            <thead><tr><th scope="col">Fecha</th><th scope="col">Categoría</th><th scope="col">Tipo</th><th scope="col" style={{ width: '35%' }}>Descripción</th><th scope="col" className="num">Monto</th><th scope="col"><span hidden>Acciones</span></th></tr></thead>
            <tbody>
              {gastos.map((g) => (
                <tr key={g.id}>
                  <td>{g.fecha.slice(0, 10)}</td><th scope="row">{g.categoria}</th><td>{g.tipo}</td><td>{g.descripcion ?? ''}</td>
                  <td className="num">{pesos(g.monto)}</td>
                  <td className="num"><button className="btn peque" onClick={() => api.gastos.eliminar(g.id).then(cargar)}>Borrar</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
