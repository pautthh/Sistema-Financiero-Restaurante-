import { useEffect, useMemo, useState } from 'react'
import { api, leerNumero, mensajeError, pesos } from '../api'
import { srcImagen } from '../imagenes'
import {
  FORMAS_PAGO, type Acompanante, type Canal, type Config, type ProductoConReceta, type ProductoInventario, type ResumenTurno, type Venta
} from '../../shared/tipos'

/** Una línea de la venta: el producto con su acompañante (null = sin acompañante). */
type Clave = `${number}-${number}`
const clave = (productoId: number, acompananteId: number | null): Clave => `${productoId}-${acompananteId ?? 0}`

export default function Ventas() {
  const [productos, setProductos] = useState<ProductoConReceta[]>([])
  const [config, setConfig] = useState<Config | null>(null)
  const [ventas, setVentas] = useState<Venta[]>([])
  const [turno, setTurno] = useState<ResumenTurno | null>(null)
  const [canal, setCanal] = useState<Canal>('local')
  const [formaPago, setFormaPago] = useState<string>('Efectivo')
  const [carrito, setCarrito] = useState<Map<Clave, number>>(new Map())
  const [acompanantes, setAcompanantes] = useState<Acompanante[]>([])
  const [pinchos, setPinchos] = useState<ProductoInventario[]>([])
  const [eligiendo, setEligiendo] = useState<ProductoConReceta | null>(null)
  const [conteo, setConteo] = useState<Record<number, string>>({})
  const [efectivo, setEfectivo] = useState('')
  const [cierre, setCierre] = useState<ResumenTurno | null>(null)
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null)

  async function cargar() {
    const [p, c, v, t, a, pi] = await Promise.all([
      api.productos.listar(), api.config.obtener(), api.ventas.delDia(), api.caja.turnoAbierto(),
      api.acompanantes.listar(), api.inventario.pinchos()
    ])
    setProductos(p.filter((x) => x.precioLocal != null))
    setConfig(c)
    setVentas(v)
    setTurno(t)
    setAcompanantes(a)
    setPinchos(pi)
    setConteo(Object.fromEntries(pi.map((x) => [x.id, String(x.existencia)])))
  }
  useEffect(() => { cargar() }, [])

  const precio = (p: ProductoConReceta) =>
    canal === 'rappi' && config ? Math.round(p.precioLocal! * (1 + config.recargoPct / 100)) : p.precioLocal!

  const lineas = useMemo(
    () =>
      [...carrito.entries()]
        .map(([k, cant]) => {
          const [pid, aid] = k.split('-').map(Number)
          return { clave: k, producto: productos.find((p) => p.id === pid)!, acompanante: acompanantes.find((a) => a.id === aid) ?? null, cant }
        })
        .filter((l) => l.producto),
    [carrito, productos, acompanantes]
  )
  const total = lineas.reduce((s, l) => s + precio(l.producto) * l.cant, 0)
  const enVenta = (productoId: number) => lineas.filter((l) => l.producto.id === productoId).reduce((s, l) => s + l.cant, 0)
  const quedan = (productoId: number) => pinchos.find((p) => p.id === productoId)?.existencia

  function sumar(k: Clave, delta: number) {
    const m = new Map(carrito)
    const n = (m.get(k) ?? 0) + delta
    if (n <= 0) m.delete(k)
    else m.set(k, n)
    setCarrito(m)
  }

  function tocarProducto(p: ProductoConReceta) {
    if (p.llevaAcompanante && acompanantes.length > 0) setEligiendo(p)
    else sumar(clave(p.id, null), 1)
  }

  function elegirAcompanante(a: Acompanante | null) {
    if (eligiendo) sumar(clave(eligiendo.id, a?.id ?? null), 1)
    setEligiendo(null)
  }

  async function registrar() {
    try {
      const v = await api.ventas.registrar({ canal, formaPago, items: lineas.map((l) => ({ productoId: l.producto.id, cantidad: l.cant, acompananteId: l.acompanante?.id ?? null })) })
      setMensaje({ tipo: 'ok', texto: `Venta guardada por ${pesos(v.total)}.` })
      setCarrito(new Map())
      cargar()
    } catch (e) {
      setMensaje({ tipo: 'error', texto: mensajeError(e) })
    }
  }

  async function abrirCaja() {
    try {
      const conteoPinchos = pinchos.map((p) => ({ productoId: p.id, cantidad: leerNumero(conteo[p.id] ?? '') ?? 0 }))
      await api.caja.abrir(leerNumero(efectivo) ?? 0, conteoPinchos)
      setEfectivo('')
      setCierre(null)
      cargar()
    } catch (e) {
      setMensaje({ tipo: 'error', texto: mensajeError(e) })
    }
  }

  async function cerrarCaja() {
    const contado = leerNumero(efectivo)
    if (contado == null) return setMensaje({ tipo: 'error', texto: 'Escribe cuánto efectivo contaste' })
    try {
      setCierre(await api.caja.cerrar(contado))
      setEfectivo('')
      cargar()
    } catch (e) {
      setMensaje({ tipo: 'error', texto: mensajeError(e) })
    }
  }

  async function anular(id: number) {
    await api.ventas.anular(id)
    cargar()
  }

  const vigentes = ventas.filter((v) => !v.anulada)
  const totalHoy = vigentes.reduce((s, v) => s + v.total - v.comision, 0)

  return (
    <>
      <div className="encabezado">
        <div>
          <h1>Ventas y caja</h1>
          <p className="sub">Toca un producto para agregarlo. Las ventas de Rappi llevan el recargo y descuentan la comisión.</p>
        </div>
        <div className="segmento" role="group" aria-label="Canal de venta">
          <button aria-pressed={canal === 'local'} onClick={() => { setCanal('local'); setMensaje(null) }}>Local</button>
          <button aria-pressed={canal === 'rappi'} onClick={() => { setCanal('rappi'); setMensaje(null) }}>Rappi</button>
        </div>
      </div>

      <div className="dos-col">
        <div className="pos-grid">
          {productos.map((p) => (
            <button key={p.id} onClick={() => tocarProducto(p)}>
              {srcImagen(p.imagen) ? <img src={srcImagen(p.imagen)!} alt="" className="foto-pos" /> : <div className="foto-pos vacia" aria-hidden="true" />}
              <strong>{p.nombre}</strong>
              <span className="chico">{pesos(precio(p))}</span>
              {quedan(p.id) != null && <span className="chico">Quedan {quedan(p.id)! - enVenta(p.id)}</span>}
              {enVenta(p.id) ? <span className="aviso">En la venta: {enVenta(p.id)}</span> : null}
            </button>
          ))}
        </div>

        <div className="panel">
          <h2>Venta {canal === 'rappi' ? 'por Rappi' : 'en el local'}</h2>
          {lineas.length === 0 && <p className="sub">Aún no hay productos.</p>}
          {lineas.map((l) => (
            <div className="fila" key={l.clave} style={{ justifyContent: 'space-between' }}>
              <span>
                {l.producto.nombre}
                {l.producto.llevaAcompanante && <span className="detalle">{l.acompanante?.nombre ?? 'Sin acompañante'}</span>}
              </span>
              <span className="fila">
                <button className="btn peque" aria-label={`Quitar uno de ${l.producto.nombre}`} onClick={() => sumar(l.clave, -1)}>−</button>
                <strong>{l.cant}</strong>
                <button className="btn peque" aria-label={`Agregar uno de ${l.producto.nombre}`} onClick={() => sumar(l.clave, 1)}>+</button>
                <span style={{ minWidth: 90, textAlign: 'right' }}>{pesos(precio(l.producto) * l.cant)}</span>
              </span>
            </div>
          ))}
          {canal === 'local' && (
            <label className="campo">Forma de pago
              <select value={formaPago} onChange={(e) => setFormaPago(e.target.value)}>
                {FORMAS_PAGO.map((f) => <option key={f}>{f}</option>)}
              </select>
            </label>
          )}
          <div className="fila" style={{ justifyContent: 'space-between' }}>
            <span className="etiqueta">Total</span>
            <span className="grande">{pesos(total)}</span>
          </div>
          <button className="btn primario" disabled={lineas.length === 0} onClick={registrar}>Guardar venta</button>
          {mensaje && <div className={mensaje.tipo} role="status">{mensaje.texto}</div>}
        </div>
      </div>

      <div className="panel">
        <h2>Caja</h2>
        {turno ? (
          <>
            <p className="sub">
              Abierta desde {turno.turno.abiertaEn.slice(11, 16)} con {pesos(turno.turno.efectivoInicial)}. Ventas en efectivo:{' '}
              {pesos(turno.ventasEfectivo)}. Debería haber {pesos(turno.efectivoEsperado)}.
            </p>
            <div className="form">
              <label className="campo">Efectivo contado<input inputMode="numeric" value={efectivo} onChange={(e) => setEfectivo(e.target.value)} /></label>
              <button className="btn" onClick={cerrarCaja}>Cerrar caja</button>
            </div>
          </>
        ) : (
          <>
            {cierre && (
              <p className={cierre.diferencia === 0 ? 'ok' : 'error'}>
                Caja cerrada. Esperado {pesos(cierre.efectivoEsperado)}, contado {pesos(cierre.turno.efectivoContado)}.{' '}
                {cierre.diferencia === 0 ? 'Cuadra exacto.' : `Diferencia: ${pesos(cierre.diferencia)}.`}
              </p>
            )}
            {pinchos.length > 0 && (
              <>
                <p className="sub">
                  Cuenta los pinchos listos con los que abres. Si hay más de los que quedaban, la diferencia se registra como
                  pinchos preparados y se descuenta la carne y los palos de los insumos.
                </p>
                <div className="conteo-grid">
                  {pinchos.map((p) => (
                    <label className="campo" key={p.id}>
                      {p.nombre} <span className="chico">(quedaban {p.existencia})</span>
                      <input inputMode="numeric" value={conteo[p.id] ?? ''} onChange={(e) => setConteo({ ...conteo, [p.id]: e.target.value })} />
                    </label>
                  ))}
                </div>
              </>
            )}
            <div className="form">
              <label className="campo">Efectivo con el que abres<input inputMode="numeric" value={efectivo} onChange={(e) => setEfectivo(e.target.value)} placeholder="0" /></label>
              <button className="btn primario" onClick={abrirCaja}>Abrir caja</button>
            </div>
          </>
        )}
      </div>

      <div className="encabezado">
        <h2>Ventas de hoy</h2>
        <span className="chico">{vigentes.length} ventas · lo que te queda después de comisiones: <strong>{pesos(totalHoy)}</strong></span>
      </div>
      {ventas.length === 0 ? <p className="sub">Todavía no hay ventas hoy.</p> : (
        <div className="tabla-caja">
          <table className="t">
            <thead>
              <tr><th scope="col">Hora</th><th scope="col" style={{ width: '40%' }}>Detalle</th><th scope="col">Canal y pago</th><th scope="col" className="num">Total</th><th scope="col" className="num">Comisión</th><th scope="col"><span hidden>Acciones</span></th></tr>
            </thead>
            <tbody>
              {ventas.map((v) => (
                <tr key={v.id} className={v.anulada ? 'anulada' : undefined}>
                  <td>{v.fecha.slice(11, 16)}</td><td>{v.detalle}</td>
                  <td>{v.canal === 'rappi' ? 'Rappi' : `Local · ${v.formaPago}`}</td>
                  <td className="num">{pesos(v.total)}</td><td className="num">{v.comision ? pesos(v.comision) : ''}</td>
                  <td className="num">{!v.anulada && <button className="btn peque" onClick={() => anular(v.id)}>Anular</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {eligiendo && (
        <div className="dialogo-fondo" role="dialog" aria-modal="true" aria-label="Escoger acompañante">
          <div className="dialogo">
            <h2>{eligiendo.nombre}: ¿con qué lo acompaña?</h2>
            <div className="acomp-grid">
              {acompanantes.map((a) => (
                <button key={a.id} className="btn acomp" autoFocus={a === acompanantes[0]} onClick={() => elegirAcompanante(a)}>{a.nombre}</button>
              ))}
              <button className="btn acomp" onClick={() => elegirAcompanante(null)}>Sin acompañante</button>
            </div>
            <div className="fila" style={{ justifyContent: 'flex-end' }}>
              <button className="btn" onClick={() => setEligiendo(null)}>Cancelar</button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
