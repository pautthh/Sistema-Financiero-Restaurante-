import { useEffect, useState } from 'react'
import { api, leerDecimal, leerNumero, mensajeError, pesos } from '../api'
import type { Compra, Insumo } from '../../shared/tipos'

type BorradorInsumo = { id?: number; nombre: string; unidad: 'g' | 'unidad'; presentacion: string; precio: string; cantidad: string }

const costoUso = (i: Insumo) => {
  if (i.precioCompra == null || !i.cantidadPorCompra) return null
  const c = i.precioCompra / i.cantidadPorCompra
  return i.unidad === 'g' ? `${pesos(Math.round(c * 1000))} el kilo · ${pesos(Math.round(c * 100) / 100)} el gramo` : `${pesos(Math.round(c))} cada uno`
}

export default function Compras() {
  const [insumos, setInsumos] = useState<Insumo[]>([])
  const [compras, setCompras] = useState<Compra[]>([])
  const [compra, setCompra] = useState({ insumoId: 0, cantidad: '', precio: '', proveedor: '' })
  const [editando, setEditando] = useState<BorradorInsumo | null>(null)
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null)

  async function cargar() {
    const [i, c] = await Promise.all([api.insumos.listar(), api.compras.listar(50)])
    setInsumos(i)
    setCompras(c)
    setCompra((x) => (x.insumoId ? x : { ...x, insumoId: i[0]?.id ?? 0, precio: i[0]?.precioCompra?.toString() ?? '' }))
  }
  useEffect(() => { cargar() }, [])

  const elegido = insumos.find((i) => i.id === compra.insumoId)

  async function registrarCompra(e: React.FormEvent) {
    e.preventDefault()
    try {
      const c = await api.compras.registrar({
        insumoId: compra.insumoId,
        cantidad: leerDecimal(compra.cantidad) ?? 0,
        precioPorPresentacion: leerNumero(compra.precio) ?? -1,
        proveedor: compra.proveedor
      })
      setMensaje({ tipo: 'ok', texto: `Compra guardada: ${c.cantidad} ${c.presentacion} de ${c.insumo} por ${pesos(c.total)}.` })
      setCompra({ ...compra, cantidad: '' })
      cargar()
    } catch (err) {
      setMensaje({ tipo: 'error', texto: mensajeError(err) })
    }
  }

  async function guardarInsumo() {
    if (!editando) return
    try {
      await api.insumos.guardar({
        id: editando.id,
        nombre: editando.nombre,
        unidad: editando.unidad,
        presentacion: editando.presentacion || (editando.unidad === 'g' ? 'kilo' : 'unidad'),
        precioCompra: leerNumero(editando.precio),
        cantidadPorCompra: leerDecimal(editando.cantidad)
      })
      setEditando(null)
      cargar()
    } catch (err) {
      setMensaje({ tipo: 'error', texto: mensajeError(err) })
    }
  }

  return (
    <>
      <div className="encabezado">
        <div>
          <h1>Compras e insumos</h1>
          <p className="sub">Registra lo que compras; el precio nuevo actualiza el costo de los productos.</p>
        </div>
        <button className="btn primario" onClick={() => setEditando({ nombre: '', unidad: 'g', presentacion: 'kilo', precio: '', cantidad: '1000' })}>
          Agregar insumo
        </button>
      </div>

      <form className="panel" onSubmit={registrarCompra}>
        <h2>Registrar compra</h2>
        <div className="form">
          <label className="campo">Insumo
            <select value={compra.insumoId} onChange={(e) => { const i = insumos.find((x) => x.id === Number(e.target.value)); setCompra({ ...compra, insumoId: Number(e.target.value), precio: i?.precioCompra?.toString() ?? '' }) }}>
              {insumos.map((i) => <option key={i.id} value={i.id}>{i.nombre}</option>)}
            </select>
          </label>
          <label className="campo">Cantidad ({elegido?.presentacion ?? ''})
            <input value={compra.cantidad} onChange={(e) => setCompra({ ...compra, cantidad: e.target.value })} placeholder="5" />
          </label>
          <label className="campo">Precio por {elegido?.presentacion ?? 'unidad'}
            <input inputMode="numeric" value={compra.precio} onChange={(e) => setCompra({ ...compra, precio: e.target.value })} />
          </label>
          <label className="campo">Proveedor (opcional)
            <input value={compra.proveedor} onChange={(e) => setCompra({ ...compra, proveedor: e.target.value })} />
          </label>
          <button className="btn primario" type="submit">Guardar compra</button>
        </div>
        {mensaje && <div className={mensaje.tipo} role="status">{mensaje.texto}</div>}
      </form>

      <h2>Insumos</h2>
      <div className="tabla-caja">
        <table className="t">
          <thead>
            <tr>
              <th scope="col" style={{ width: '28%' }}>Insumo</th>
              <th scope="col">Se compra por</th>
              <th scope="col" className="num">Precio de compra</th>
              <th scope="col" className="num">Trae</th>
              <th scope="col">Costo de uso</th>
              <th scope="col"><span hidden>Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            {insumos.map((i) => (
              <tr key={i.id}>
                <th scope="row">{i.nombre}</th>
                <td>{i.presentacion}</td>
                <td className="num">{i.precioCompra == null ? <span className="pendiente">Por definir</span> : pesos(i.precioCompra)}</td>
                <td className="num">{i.cantidadPorCompra == null ? <span className="pendiente">Por definir</span> : `${i.cantidadPorCompra} ${i.unidad === 'g' ? 'g' : 'u.'}`}</td>
                <td>{costoUso(i) ?? <span className="pendiente">Falta precio o cantidad</span>}</td>
                <td className="num">
                  <button className="btn peque" onClick={() => setEditando({ id: i.id, nombre: i.nombre, unidad: i.unidad, presentacion: i.presentacion, precio: i.precioCompra?.toString() ?? '', cantidad: i.cantidadPorCompra?.toString() ?? '' })}>Editar</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2>Últimas compras</h2>
      {compras.length === 0 ? <p className="sub">Todavía no hay compras registradas.</p> : (
        <div className="tabla-caja">
          <table className="t">
            <thead>
              <tr><th scope="col">Fecha</th><th scope="col">Insumo</th><th scope="col" className="num">Cantidad</th><th scope="col" className="num">Precio</th><th scope="col" className="num">Total</th><th scope="col">Proveedor</th></tr>
            </thead>
            <tbody>
              {compras.map((c) => (
                <tr key={c.id}>
                  <td>{c.fecha.slice(0, 16)}</td><th scope="row">{c.insumo}</th>
                  <td className="num">{c.cantidad} {c.presentacion}</td><td className="num">{pesos(c.precioPorPresentacion)}</td>
                  <td className="num">{pesos(c.total)}</td><td>{c.proveedor ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editando && (
        <div className="dialogo-fondo" role="dialog" aria-modal="true" aria-label="Editar insumo">
          <div className="dialogo">
            <h2>{editando.id ? 'Editar insumo' : 'Nuevo insumo'}</h2>
            <div className="form">
              <label className="campo">Nombre<input value={editando.nombre} onChange={(e) => setEditando({ ...editando, nombre: e.target.value })} /></label>
              <label className="campo">Se usa en recetas por
                <select value={editando.unidad} onChange={(e) => setEditando({ ...editando, unidad: e.target.value as 'g' | 'unidad' })}>
                  <option value="g">Gramos</option>
                  <option value="unidad">Unidades</option>
                </select>
              </label>
              <label className="campo">Se compra por<input value={editando.presentacion} onChange={(e) => setEditando({ ...editando, presentacion: e.target.value })} placeholder="kilo, paquete, unidad" /></label>
              <label className="campo">Precio de compra<input inputMode="numeric" value={editando.precio} onChange={(e) => setEditando({ ...editando, precio: e.target.value })} /></label>
              <label className="campo">{editando.unidad === 'g' ? 'Gramos' : 'Unidades'} por {editando.presentacion || 'compra'}
                <input value={editando.cantidad} onChange={(e) => setEditando({ ...editando, cantidad: e.target.value })} placeholder={editando.unidad === 'g' ? '1000' : '100'} />
              </label>
            </div>
            <div className="fila" style={{ justifyContent: 'flex-end' }}>
              <button className="btn" onClick={() => setEditando(null)}>Cancelar</button>
              <button className="btn primario" onClick={guardarInsumo}>Guardar</button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
