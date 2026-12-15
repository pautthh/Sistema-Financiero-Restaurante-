import { useEffect, useState } from 'react'
import { api, leerDecimal, mensajeError } from '../api'
import type { InsumoInventario, Movimiento, MovimientoProducto, ProductoInventario } from '../../shared/tipos'
import { srcImagen } from '../imagenes'

const numero = (n: number, dec = 2) => n.toLocaleString('es-CO', { maximumFractionDigits: dec })

/** Cantidad en la unidad que se le muestra a la persona: kilos para lo que se pesa, unidades para lo demás. */
export function cantidadVisible(i: { unidad: 'g' | 'unidad' }, valor: number) {
  return i.unidad === 'g' ? `${numero(valor / 1000)} kg` : `${numero(valor)} u.`
}
const unidadVisible = (i: { unidad: 'g' | 'unidad' }) => (i.unidad === 'g' ? 'kg' : 'unidades')
const aUso = (i: { unidad: 'g' | 'unidad' }, v: number) => (i.unidad === 'g' ? v * 1000 : v)
const deUso = (i: { unidad: 'g' | 'unidad' }, v: number) => (i.unidad === 'g' ? v / 1000 : v)

const NOMBRE_TIPO: Record<Movimiento['tipo'], string> = {
  compra: 'Compra', venta: 'Venta', anulacion: 'Venta anulada', conteo: 'Conteo', merma: 'Merma', preparacion: 'Pinchos preparados'
}

const NOMBRE_TIPO_PINCHO: Record<MovimientoProducto['tipo'], string> = {
  preparacion: 'Preparados', venta: 'Venta', anulacion: 'Venta anulada', conteo: 'Ajuste por conteo', merma: 'Merma'
}

type AccionPincho = { tipo: 'contar' | 'merma'; pincho: ProductoInventario; valor: string; nota: string }

type Accion = { tipo: 'contar' | 'merma' | 'minimo'; insumo: InsumoInventario; valor: string; nota: string }

export default function Inventario() {
  const [insumos, setInsumos] = useState<InsumoInventario[]>([])
  const [movs, setMovs] = useState<Movimiento[]>([])
  const [accion, setAccion] = useState<Accion | null>(null)
  const [pinchos, setPinchos] = useState<ProductoInventario[]>([])
  const [movsPinchos, setMovsPinchos] = useState<MovimientoProducto[]>([])
  const [accionPincho, setAccionPincho] = useState<AccionPincho | null>(null)
  const [error, setError] = useState('')

  async function cargar() {
    const [i, m, p, mp] = await Promise.all([
      api.insumos.listar(), api.inventario.movimientos(undefined, 40), api.inventario.pinchos(), api.inventario.movimientosPinchos(40)
    ])
    setInsumos(i)
    setMovs(m)
    setPinchos(p)
    setMovsPinchos(mp)
  }
  useEffect(() => { cargar() }, [])

  async function confirmar() {
    if (!accion) return
    setError('')
    const v = leerDecimal(accion.valor)
    try {
      if (accion.tipo === 'minimo') {
        await api.insumos.guardar({ ...accion.insumo, stockMinimo: v == null ? null : aUso(accion.insumo, v) })
      } else {
        if (v == null) return setError('Escribe una cantidad')
        if (accion.tipo === 'contar') await api.inventario.contar(accion.insumo.id, aUso(accion.insumo, v), accion.nota)
        else await api.inventario.merma(accion.insumo.id, aUso(accion.insumo, v), accion.nota)
      }
      setAccion(null)
      cargar()
    } catch (e) {
      setError(mensajeError(e))
    }
  }

  async function confirmarPincho() {
    if (!accionPincho) return
    setError('')
    const v = leerDecimal(accionPincho.valor)
    if (v == null) return setError('Escribe una cantidad')
    try {
      if (accionPincho.tipo === 'contar') await api.inventario.contarPinchos([{ productoId: accionPincho.pincho.id, cantidad: v }], accionPincho.nota)
      else await api.inventario.mermaPincho(accionPincho.pincho.id, v, accionPincho.nota)
      setAccionPincho(null)
      cargar()
    } catch (e) {
      setError(mensajeError(e))
    }
  }

  const bajos = insumos.filter((i) => i.bajo)
  const titulo = { contar: 'Conteo físico', merma: 'Registrar merma', minimo: 'Stock mínimo' }

  return (
    <>
      <div>
        <h1>Inventario</h1>
        <p className="sub">
          Las compras suman, las ventas descuentan según la receta de cada producto y las ventas anuladas devuelven.
          Haz un conteo físico de vez en cuando para corregir diferencias.
        </p>
      </div>

      <h2>Pinchos listos</h2>
      <p className="sub">
        Se cuentan por unidades. Al abrir caja se registra el conteo, y cada venta descuenta un pincho. Las compras de carne
        siguen en kilos, abajo en Insumos.
      </p>
      {pinchos.length === 0 ? <p className="sub">Ningún producto se cuenta por unidades.</p> : (
        <div className="tabla-caja">
          <table className="t">
            <thead>
              <tr><th scope="col" style={{ width: '45%' }}>Producto</th><th scope="col" className="num">Quedan</th><th scope="col"><span hidden>Acciones</span></th></tr>
            </thead>
            <tbody>
              {pinchos.map((p) => (
                <tr key={p.id}>
                  <th scope="row">
                    <div className="fila" style={{ flexWrap: 'nowrap' }}>
                      {srcImagen(p.imagen) ? <img src={srcImagen(p.imagen)!} alt="" className="miniatura" /> : <div className="miniatura vacia" aria-hidden="true" />}
                      {p.nombre}
                    </div>
                  </th>
                  <td className="num">{p.existencia < 0 ? <span className="aviso">{p.existencia} · cuenta los pinchos</span> : p.existencia}</td>
                  <td className="num">
                    <span className="fila" style={{ justifyContent: 'flex-end' }}>
                      <button className="btn peque" onClick={() => setAccionPincho({ tipo: 'contar', pincho: p, valor: '', nota: '' })}>Contar</button>
                      <button className="btn peque" onClick={() => setAccionPincho({ tipo: 'merma', pincho: p, valor: '', nota: '' })}>Merma</button>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h2>Insumos</h2>
      {bajos.length > 0 && (
        <div className="panel alerta" role="status">
          <h2>Por agotarse</h2>
          <p className="sub">{bajos.map((i) => `${i.nombre} (${cantidadVisible(i, i.existencia)})`).join(', ')}</p>
        </div>
      )}

      <div className="tabla-caja">
        <table className="t">
          <thead>
            <tr>
              <th scope="col" style={{ width: '24%' }}>Insumo</th>
              <th scope="col" className="num">Existencia</th>
              <th scope="col" className="num">Equivale a</th>
              <th scope="col" className="num">Mínimo</th>
              <th scope="col">Estado</th>
              <th scope="col"><span hidden>Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            {insumos.map((i) => (
              <tr key={i.id}>
                <th scope="row">{i.nombre}</th>
                <td className="num">{cantidadVisible(i, i.existencia)}</td>
                <td className="num">
                  {i.cantidadPorCompra && i.presentacion !== 'unidad' && i.presentacion !== 'kilo'
                    ? `${numero(i.existencia / i.cantidadPorCompra, 1)} ${i.presentacion}s`
                    : ''}
                </td>
                <td className="num">{i.stockMinimo == null ? <span className="pendiente">Sin definir</span> : cantidadVisible(i, i.stockMinimo)}</td>
                <td>
                  {i.existencia < 0 ? <span className="aviso">Haz un conteo inicial</span>
                    : i.bajo ? <span className="etiqueta-bajo">Bajo</span>
                    : <span className="chico">Bien</span>}
                </td>
                <td className="num">
                  <span className="fila" style={{ justifyContent: 'flex-end' }}>
                    <button className="btn peque" onClick={() => setAccion({ tipo: 'contar', insumo: i, valor: '', nota: '' })}>Contar</button>
                    <button className="btn peque" onClick={() => setAccion({ tipo: 'merma', insumo: i, valor: '', nota: '' })}>Merma</button>
                    <button className="btn peque" onClick={() => setAccion({ tipo: 'minimo', insumo: i, valor: i.stockMinimo == null ? '' : String(deUso(i, i.stockMinimo)), nota: '' })}>Mínimo</button>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {movsPinchos.length > 0 && (
        <>
          <h2>Últimos movimientos de pinchos</h2>
          <div className="tabla-caja">
            <table className="t">
              <thead>
                <tr><th scope="col">Fecha</th><th scope="col">Producto</th><th scope="col">Movimiento</th><th scope="col" className="num">Cantidad</th><th scope="col" style={{ width: '30%' }}>Nota</th></tr>
              </thead>
              <tbody>
                {movsPinchos.map((m) => (
                  <tr key={m.id}>
                    <td>{m.fecha.slice(0, 16)}</td><th scope="row">{m.producto}</th><td>{NOMBRE_TIPO_PINCHO[m.tipo]}</td>
                    <td className="num">{m.cantidad > 0 ? '+' : ''}{m.cantidad}</td><td>{m.nota ?? ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <h2>Últimos movimientos de insumos</h2>
      {movs.length === 0 ? <p className="sub">Todavía no hay movimientos.</p> : (
        <div className="tabla-caja">
          <table className="t">
            <thead>
              <tr><th scope="col">Fecha</th><th scope="col">Insumo</th><th scope="col">Movimiento</th><th scope="col" className="num">Cantidad</th><th scope="col" style={{ width: '30%' }}>Nota</th></tr>
            </thead>
            <tbody>
              {movs.map((m) => {
                const i = insumos.find((x) => x.id === m.insumoId) ?? { unidad: 'unidad' as const }
                return (
                  <tr key={m.id}>
                    <td>{m.fecha.slice(0, 16)}</td><th scope="row">{m.insumo}</th><td>{NOMBRE_TIPO[m.tipo]}</td>
                    <td className="num">{m.cantidad > 0 ? '+' : ''}{cantidadVisible(i, m.cantidad)}</td><td>{m.nota ?? ''}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {accionPincho && (
        <div className="dialogo-fondo" role="dialog" aria-modal="true" aria-label={accionPincho.tipo === 'contar' ? 'Contar pinchos' : 'Merma de pinchos'}>
          <div className="dialogo">
            <h2>{accionPincho.tipo === 'contar' ? 'Contar' : 'Merma'}: {accionPincho.pincho.nombre}</h2>
            <p className="sub">
              {accionPincho.tipo === 'contar'
                ? `El sistema calcula ${accionPincho.pincho.existencia}. Si cuentas más, la diferencia se registra como pinchos preparados y se descuenta la carne y los palos.`
                : 'Pinchos que se quemaron, se cayeron o se dañaron.'}
            </p>
            <div className="form">
              <label className="campo">Pinchos<input autoFocus inputMode="numeric" value={accionPincho.valor} onChange={(e) => setAccionPincho({ ...accionPincho, valor: e.target.value })} /></label>
              <label className="campo">Nota (opcional)<input value={accionPincho.nota} onChange={(e) => setAccionPincho({ ...accionPincho, nota: e.target.value })} /></label>
            </div>
            {error && <div className="error" role="alert">{error}</div>}
            <div className="fila" style={{ justifyContent: 'flex-end' }}>
              <button className="btn" onClick={() => { setAccionPincho(null); setError('') }}>Cancelar</button>
              <button className="btn primario" onClick={confirmarPincho}>Guardar</button>
            </div>
          </div>
        </div>
      )}

      {accion && (
        <div className="dialogo-fondo" role="dialog" aria-modal="true" aria-label={titulo[accion.tipo]}>
          <div className="dialogo">
            <h2>{titulo[accion.tipo]}: {accion.insumo.nombre}</h2>
            <p className="sub">
              {accion.tipo === 'contar' && `Hoy el sistema calcula ${cantidadVisible(accion.insumo, accion.insumo.existencia)}. Escribe lo que contaste y se corrige la diferencia.`}
              {accion.tipo === 'merma' && 'Lo que se tiró, se dañó o se perdió. Se descuenta del inventario.'}
              {accion.tipo === 'minimo' && 'Cuando la existencia llegue a esta cantidad, el sistema te avisa. Déjalo vacío para no avisar.'}
            </p>
            <div className="form">
              <label className="campo">Cantidad ({unidadVisible(accion.insumo)})
                <input autoFocus value={accion.valor} onChange={(e) => setAccion({ ...accion, valor: e.target.value })} />
              </label>
              {accion.tipo !== 'minimo' && (
                <label className="campo">Nota (opcional)
                  <input value={accion.nota} onChange={(e) => setAccion({ ...accion, nota: e.target.value })} />
                </label>
              )}
            </div>
            {error && <div className="error" role="alert">{error}</div>}
            <div className="fila" style={{ justifyContent: 'flex-end' }}>
              <button className="btn" onClick={() => { setAccion(null); setError('') }}>Cancelar</button>
              <button className="btn primario" onClick={confirmar}>Guardar</button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
