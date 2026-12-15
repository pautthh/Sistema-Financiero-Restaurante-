import { useEffect, useState } from 'react'
import { api, leerDecimal, leerNumero, mensajeError, pct, pesos } from '../api'
import type { Config, CosteoProducto, Insumo, ProductoConReceta } from '../../shared/tipos'
import { srcImagen } from '../imagenes'

/** Producto al que le falta todo el costo: no se puede saber cuánto deja. */
const sinCosto = (c: CosteoProducto) => c.costo === 0 && c.faltantes.length > 0
const PorDefinir = () => <span className="pendiente">Por definir</span>

type Borrador = {
  id?: number
  nombre: string
  precio: string
  imagen: string | null
  porUnidades: boolean
  llevaAcompanante: boolean
  receta: { insumoId: number; cantidad: string }[]
}

export default function Costeo() {
  const [costeo, setCosteo] = useState<CosteoProducto[]>([])
  const [productos, setProductos] = useState<ProductoConReceta[]>([])
  const [insumos, setInsumos] = useState<Insumo[]>([])
  const [config, setConfig] = useState<Config | null>(null)
  const [editando, setEditando] = useState<Borrador | null>(null)
  const [error, setError] = useState('')

  async function cargar() {
    const [c, p, i, cfg] = await Promise.all([
      api.productos.costeo(), api.productos.listar(), api.insumos.listar(), api.config.obtener()
    ])
    const valor = (x: CosteoProducto) => (sinCosto(x) || x.gananciaLocal == null ? -Infinity : x.gananciaLocal)
    setCosteo([...c].sort((a, b) => valor(b) - valor(a)))
    setProductos(p)
    setInsumos(i)
    setConfig(cfg)
  }
  useEffect(() => { cargar() }, [])

  // Un producto sin ningún costo conocido no entra en la comparación.
  const conGanancia = costeo.filter((c) => c.gananciaLocal != null && !sinCosto(c))
  const mas = conGanancia[0]
  const menos = conGanancia[conGanancia.length - 1]
  const ejemplo = costeo.find((c) => c.precioLocal != null)

  function abrirEditor(id?: number) {
    setError('')
    const p = productos.find((x) => x.id === id)
    setEditando(
      p
        ? { id: p.id, nombre: p.nombre, precio: p.precioLocal?.toString() ?? '', imagen: p.imagen, porUnidades: p.porUnidades, llevaAcompanante: p.llevaAcompanante, receta: p.receta.map((l) => ({ insumoId: l.insumoId, cantidad: String(Math.round(l.cantidad * 1000) / 1000) })) }
        : { nombre: '', precio: '', imagen: null, porUnidades: true, llevaAcompanante: true, receta: [] }
    )
  }

  async function guardar() {
    if (!editando) return
    try {
      await api.productos.guardar({
        id: editando.id,
        nombre: editando.nombre,
        precioLocal: leerNumero(editando.precio),
        imagen: editando.imagen,
        porUnidades: editando.porUnidades,
        llevaAcompanante: editando.llevaAcompanante,
        receta: editando.receta
          .map((l) => ({ insumoId: l.insumoId, cantidad: leerDecimal(l.cantidad) ?? 0 }))
          .filter((l) => l.cantidad > 0)
      })
      setEditando(null)
      cargar()
    } catch (e) {
      setError(mensajeError(e))
    }
  }

  async function archivar() {
    if (!editando?.id) return
    await api.productos.archivar(editando.id)
    setEditando(null)
    cargar()
  }

  const miniatura = (id: number) => {
    const src = srcImagen(productos.find((p) => p.id === id)?.imagen)
    return src ? <img src={src} alt="" className="miniatura" /> : <div className="miniatura vacia" aria-hidden="true" />
  }

  async function elegirImagen() {
    if (!editando) return
    try {
      const img = await api.productos.elegirImagen()
      if (img) setEditando({ ...editando, imagen: img })
    } catch (e) {
      setError(mensajeError(e))
    }
  }

  const unidad = (id: number) => (insumos.find((i) => i.id === id)?.unidad === 'g' ? 'gramos' : 'unidades')

  return (
    <>
      <div className="encabezado">
        <div>
          <h1>Costeo de productos</h1>
          <p className="sub">Costo de cada producto con los precios de compra actuales. Todo se puede editar.</p>
        </div>
        <button className="btn primario" onClick={() => abrirEditor()}>Agregar producto</button>
      </div>

      <div className="tarjetas">
        <div className="tarjeta"><span className="etiqueta">El que más deja</span><span className="grande">{pesos(mas?.gananciaLocal)}</span><span className="chico">{mas?.nombre ?? '—'}</span></div>
        <div className="tarjeta"><span className="etiqueta">El que menos deja</span><span className="grande">{pesos(menos?.gananciaLocal)}</span><span className="chico">{menos?.nombre ?? '—'}</span></div>
        <div className="tarjeta"><span className="etiqueta">Recargo en Rappi</span><span className="grande">{config?.recargoPct ?? '—'}%</span><span className="chico">Lo paga el cliente · comisión {config?.comisionPct ?? '—'}%</span></div>
        <div className="tarjeta"><span className="etiqueta">Recibes de Rappi</span><span className="grande">{pesos(ejemplo?.recibeRappi)}</span><span className="chico">Por cada {pesos(ejemplo?.precioLocal)} del local</span></div>
      </div>

      <div className="tabla-caja">
        <table className="t">
          <thead>
            <tr>
              <th scope="col" style={{ width: '34%' }}>Producto</th>
              <th scope="col" className="num">Costo</th>
              <th scope="col" className="num">Precio local</th>
              <th scope="col" className="num">Ganancia local</th>
              <th scope="col" className="num">Margen</th>
              <th scope="col" className="num">Ganancia Rappi</th>
              <th scope="col"><span hidden>Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            {costeo.map((c) => (
              <tr key={c.productoId}>
                <th scope="row">
                  <div className="fila" style={{ flexWrap: 'nowrap' }}>
                    {miniatura(c.productoId)}
                    <div>
                      <div>{c.nombre}</div>
                      {c.faltantes.length > 0 && <div className="aviso">Falta el costo de: {c.faltantes.join(', ')}</div>}
                    </div>
                  </div>
                </th>
                <td className="num">{sinCosto(c) ? <PorDefinir /> : pesos(c.costo)}</td>
                <td className="num">{c.precioLocal == null ? <span className="pendiente">Por definir</span> : pesos(c.precioLocal)}</td>
                <td className="num pos">{sinCosto(c) ? <PorDefinir /> : pesos(c.gananciaLocal)}</td>
                <td className="num">{sinCosto(c) ? <PorDefinir /> : pct(c.margenLocal)}</td>
                <td className="num">{sinCosto(c) ? <PorDefinir /> : pesos(c.gananciaRappi)}</td>
                <td className="num"><button className="btn peque" onClick={() => abrirEditor(c.productoId)}>Editar</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="chico">
        Los precios de los insumos se cambian en Compras e insumos. Si a un insumo le falta el precio o la cantidad, el
        costo se calcula sin él y se marca arriba.
      </p>

      {editando && (
        <div className="dialogo-fondo" role="dialog" aria-modal="true" aria-label="Editar producto">
          <div className="dialogo">
            <h2>{editando.id ? 'Editar producto' : 'Nuevo producto'}</h2>
            <div className="form">
              <label className="campo">Nombre<input value={editando.nombre} onChange={(e) => setEditando({ ...editando, nombre: e.target.value })} /></label>
              <label className="campo">Precio en el local<input inputMode="numeric" value={editando.precio} onChange={(e) => setEditando({ ...editando, precio: e.target.value })} placeholder="8000" /></label>
            </div>
            <div className="fila">
              {srcImagen(editando.imagen)
                ? <img src={srcImagen(editando.imagen)!} alt="Foto del producto" className="foto-editor" />
                : <div className="foto-editor vacia">Sin foto</div>}
              <button className="btn peque" onClick={elegirImagen}>{editando.imagen ? 'Cambiar foto' : 'Elegir foto'}</button>
              {editando.imagen && <button className="btn peque" onClick={() => setEditando({ ...editando, imagen: null })}>Quitar foto</button>}
            </div>
            <label className="check">
              <input type="checkbox" checked={editando.llevaAcompanante} onChange={(e) => setEditando({ ...editando, llevaAcompanante: e.target.checked })} />
              Al venderlo se escoge acompañante (papa salada, arepa…)
            </label>
            <label className="check">
              <input type="checkbox" checked={editando.porUnidades} onChange={(e) => setEditando({ ...editando, porUnidades: e.target.checked })} />
              Se cuenta en el inventario por unidades ya preparadas
            </label>
            <h2>Receta</h2>
            {editando.receta.map((l, idx) => (
              <div className="form" key={idx}>
                <label className="campo">Insumo
                  <select value={l.insumoId} onChange={(e) => { const r = [...editando.receta]; r[idx] = { ...l, insumoId: Number(e.target.value) }; setEditando({ ...editando, receta: r }) }}>
                    {insumos.map((i) => <option key={i.id} value={i.id}>{i.nombre}</option>)}
                  </select>
                </label>
                <label className="campo">Cantidad ({unidad(l.insumoId)})
                  <input value={l.cantidad} onChange={(e) => { const r = [...editando.receta]; r[idx] = { ...l, cantidad: e.target.value }; setEditando({ ...editando, receta: r }) }} placeholder="105 o 1/3" />
                </label>
                <button className="btn peque" onClick={() => setEditando({ ...editando, receta: editando.receta.filter((_, j) => j !== idx) })}>Quitar</button>
              </div>
            ))}
            <div className="fila">
              <button className="btn peque" disabled={insumos.length === 0} onClick={() => setEditando({ ...editando, receta: [...editando.receta, { insumoId: insumos[0].id, cantidad: '' }] })}>Agregar insumo</button>
            </div>
            {error && <div className="error" role="alert">{error}</div>}
            <div className="fila" style={{ justifyContent: 'space-between' }}>
              {editando.id ? <button className="btn" onClick={archivar}>Quitar del menú</button> : <span />}
              <div className="fila">
                <button className="btn" onClick={() => setEditando(null)}>Cancelar</button>
                <button className="btn primario" onClick={guardar}>Guardar</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
