import type { DB } from './schema'
import { costearProducto, precioRappi, type Insumo } from '../domain/costeo'
import type {
  Canal, Compra, Config, Gasto, ProductoConReceta, ResumenPeriodo, ResumenTurno, Turno, Venta
} from '../../shared/tipos'

/** Fecha y hora local en formato 'YYYY-MM-DD HH:MM:SS'. */
export function ahora(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}

export function hoy(d = new Date()): string {
  return ahora(d).slice(0, 10)
}

function entero(n: unknown, campo: string): number {
  const v = Number(n)
  if (!Number.isFinite(v) || v < 0) throw new Error(`${campo}: valor no válido`)
  return Math.round(v)
}

export function crearRepositorio(db: DB, reloj: () => Date = () => new Date()) {
  // ---------- Configuración ----------
  function obtenerConfig(): Config {
    const filas = db.prepare('SELECT clave, valor FROM config').all() as { clave: string; valor: string }[]
    const m = new Map(filas.map((f) => [f.clave, f.valor]))
    return {
      nombreRestaurante: m.get('nombre_restaurante') ?? '',
      recargoPct: Number(m.get('rappi_recargo_pct') ?? 0),
      comisionPct: Number(m.get('rappi_comision_pct') ?? 0)
    }
  }

  function guardarConfig(c: Partial<Config>): Config {
    const up = db.prepare('INSERT INTO config (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor')
    db.transaction(() => {
      if (c.nombreRestaurante !== undefined) up.run('nombre_restaurante', c.nombreRestaurante.trim())
      if (c.recargoPct !== undefined) up.run('rappi_recargo_pct', String(Number(c.recargoPct)))
      if (c.comisionPct !== undefined) up.run('rappi_comision_pct', String(Number(c.comisionPct)))
    })()
    return obtenerConfig()
  }

  // ---------- Insumos ----------
  function listarInsumos(): Insumo[] {
    return db
      .prepare(
        `SELECT id, nombre, unidad, presentacion, precio_compra AS precioCompra,
                cantidad_por_compra AS cantidadPorCompra
         FROM insumos WHERE activo = 1 ORDER BY nombre`
      )
      .all() as Insumo[]
  }

  function guardarInsumo(i: Omit<Insumo, 'id'> & { id?: number }): Insumo {
    const nombre = i.nombre.trim()
    if (!nombre) throw new Error('El insumo necesita un nombre')
    const precio = i.precioCompra == null ? null : entero(i.precioCompra, 'Precio')
    const cantidad = i.cantidadPorCompra == null || Number(i.cantidadPorCompra) <= 0 ? null : Number(i.cantidadPorCompra)
    let id = i.id
    if (id) {
      db.prepare(
        'UPDATE insumos SET nombre=?, unidad=?, presentacion=?, precio_compra=?, cantidad_por_compra=? WHERE id=?'
      ).run(nombre, i.unidad, i.presentacion.trim(), precio, cantidad, id)
    } else {
      id = Number(
        db.prepare(
          'INSERT INTO insumos (nombre, unidad, presentacion, precio_compra, cantidad_por_compra) VALUES (?, ?, ?, ?, ?)'
        ).run(nombre, i.unidad, i.presentacion.trim(), precio, cantidad).lastInsertRowid
      )
    }
    return listarInsumos().find((x) => x.id === id)!
  }

  // ---------- Compras ----------
  function listarCompras(limite = 50): Compra[] {
    return db
      .prepare(
        `SELECT c.id, c.fecha, c.insumo_id AS insumoId, i.nombre AS insumo, i.presentacion,
                c.cantidad, c.precio_por_presentacion AS precioPorPresentacion, c.total, c.proveedor
         FROM compras c JOIN insumos i ON i.id = c.insumo_id
         ORDER BY c.fecha DESC, c.id DESC LIMIT ?`
      )
      .all(limite) as Compra[]
  }

  /** Registra una compra (por ejemplo 5 paquetes de palos a $6.000) y actualiza el precio del insumo. */
  function registrarCompra(c: { insumoId: number; cantidad: number; precioPorPresentacion: number; proveedor?: string }): Compra {
    const cantidad = Number(c.cantidad)
    if (!(cantidad > 0)) throw new Error('La cantidad debe ser mayor que cero')
    const precio = entero(c.precioPorPresentacion, 'Precio')
    const id = db.transaction(() => {
      const r = db
        .prepare(
          'INSERT INTO compras (fecha, insumo_id, cantidad, precio_por_presentacion, total, proveedor) VALUES (?, ?, ?, ?, ?, ?)'
        )
        .run(ahora(reloj()), c.insumoId, cantidad, precio, Math.round(precio * cantidad), c.proveedor?.trim() || null)
      db.prepare('UPDATE insumos SET precio_compra = ? WHERE id = ?').run(precio, c.insumoId)
      return Number(r.lastInsertRowid)
    })()
    return listarCompras(1000).find((x) => x.id === id)!
  }

  // ---------- Productos ----------
  function listarProductos(): ProductoConReceta[] {
    const productos = db
      .prepare('SELECT id, nombre, precio_local AS precioLocal FROM productos WHERE activo = 1 ORDER BY nombre')
      .all() as Omit<ProductoConReceta, 'receta'>[]
    const lineas = db
      .prepare('SELECT producto_id AS productoId, insumo_id AS insumoId, cantidad FROM recetas')
      .all() as { productoId: number; insumoId: number; cantidad: number }[]
    return productos.map((p) => ({
      ...p,
      receta: lineas.filter((l) => l.productoId === p.id).map(({ insumoId, cantidad }) => ({ insumoId, cantidad }))
    }))
  }

  function guardarProducto(p: Omit<ProductoConReceta, 'id'> & { id?: number }): ProductoConReceta {
    const nombre = p.nombre.trim()
    if (!nombre) throw new Error('El producto necesita un nombre')
    const precio = p.precioLocal == null ? null : entero(p.precioLocal, 'Precio')
    const id = db.transaction(() => {
      let id = p.id
      if (id) db.prepare('UPDATE productos SET nombre = ?, precio_local = ? WHERE id = ?').run(nombre, precio, id)
      else id = Number(db.prepare('INSERT INTO productos (nombre, precio_local) VALUES (?, ?)').run(nombre, precio).lastInsertRowid)
      db.prepare('DELETE FROM recetas WHERE producto_id = ?').run(id)
      const ins = db.prepare('INSERT INTO recetas (producto_id, insumo_id, cantidad) VALUES (?, ?, ?)')
      for (const l of p.receta) if (Number(l.cantidad) > 0) ins.run(id, l.insumoId, Number(l.cantidad))
      return id
    })()
    return listarProductos().find((x) => x.id === id)!
  }

  function archivarProducto(id: number) {
    db.prepare('UPDATE productos SET activo = 0 WHERE id = ?').run(id)
  }

  function costeo() {
    const cfg = obtenerConfig()
    const insumos = new Map(listarInsumos().map((i) => [i.id, i]))
    return listarProductos().map((p) => costearProducto(p, insumos, cfg))
  }

  // ---------- Caja ----------
  function leerTurno(id: number): Turno {
    return db
      .prepare(
        `SELECT id, abierta_en AS abiertaEn, efectivo_inicial AS efectivoInicial,
                cerrada_en AS cerradaEn, efectivo_contado AS efectivoContado
         FROM caja_turnos WHERE id = ?`
      )
      .get(id) as Turno
  }

  function resumenTurno(id: number): ResumenTurno {
    const turno = leerTurno(id)
    const { s } = db
      .prepare(
        `SELECT COALESCE(SUM(total), 0) AS s FROM ventas
         WHERE turno_id = ? AND anulada = 0 AND canal = 'local' AND forma_pago = 'Efectivo'`
      )
      .get(id) as { s: number }
    const esperado = turno.efectivoInicial + s
    return {
      turno,
      ventasEfectivo: s,
      efectivoEsperado: esperado,
      diferencia: turno.efectivoContado == null ? null : turno.efectivoContado - esperado
    }
  }

  function idTurnoAbierto(): number | null {
    const r = db.prepare('SELECT id FROM caja_turnos WHERE cerrada_en IS NULL ORDER BY id DESC LIMIT 1').get() as
      | { id: number }
      | undefined
    return r?.id ?? null
  }

  function turnoAbierto(): ResumenTurno | null {
    const id = idTurnoAbierto()
    return id == null ? null : resumenTurno(id)
  }

  function abrirCaja(efectivoInicial: number): ResumenTurno {
    if (idTurnoAbierto() != null) throw new Error('Ya hay una caja abierta')
    const id = Number(
      db.prepare('INSERT INTO caja_turnos (abierta_en, efectivo_inicial) VALUES (?, ?)').run(
        ahora(reloj()),
        entero(efectivoInicial, 'Efectivo inicial')
      ).lastInsertRowid
    )
    return resumenTurno(id)
  }

  function cerrarCaja(efectivoContado: number): ResumenTurno {
    const id = idTurnoAbierto()
    if (id == null) throw new Error('No hay una caja abierta')
    db.prepare('UPDATE caja_turnos SET cerrada_en = ?, efectivo_contado = ? WHERE id = ?').run(
      ahora(reloj()),
      entero(efectivoContado, 'Efectivo contado'),
      id
    )
    return resumenTurno(id)
  }

  // ---------- Ventas ----------
  const SQL_VENTAS = `
    SELECT v.id, v.fecha, v.canal, v.forma_pago AS formaPago, v.total, v.comision, v.costo, v.anulada,
           (SELECT group_concat(vi.cantidad || ' × ' || p.nombre, ', ')
              FROM venta_items vi JOIN productos p ON p.id = vi.producto_id WHERE vi.venta_id = v.id) AS detalle
    FROM ventas v`

  function aVenta(f: Record<string, unknown>): Venta {
    return { ...(f as unknown as Venta), anulada: Boolean(f.anulada), detalle: String(f.detalle ?? '') }
  }

  function registrarVenta(v: { canal: Canal; formaPago: string; items: { productoId: number; cantidad: number }[] }): Venta {
    const items = v.items.filter((i) => Number(i.cantidad) > 0)
    if (items.length === 0) throw new Error('La venta no tiene productos')
    if (v.canal !== 'local' && v.canal !== 'rappi') throw new Error('Canal no válido')
    const cfg = obtenerConfig()
    const costos = new Map(costeo().map((c) => [c.productoId, c]))

    const id = db.transaction(() => {
      let total = 0
      let comision = 0
      let costo = 0
      const filas = items.map((i) => {
        const c = costos.get(i.productoId)
        if (!c || c.precioLocal == null) throw new Error('Hay un producto sin precio')
        const cantidad = Math.round(Number(i.cantidad))
        let precio = c.precioLocal
        if (v.canal === 'rappi') {
          const r = precioRappi(c.precioLocal, cfg)
          precio = r.precio
          comision += r.comision * cantidad
        }
        total += precio * cantidad
        costo += c.costo * cantidad
        return { productoId: i.productoId, cantidad, precio, costo: c.costo }
      })
      const formaPago = v.canal === 'rappi' ? 'Rappi' : v.formaPago
      const vid = Number(
        db.prepare(
          'INSERT INTO ventas (fecha, turno_id, canal, forma_pago, total, comision, costo) VALUES (?, ?, ?, ?, ?, ?, ?)'
        ).run(ahora(reloj()), idTurnoAbierto(), v.canal, formaPago, total, comision, costo).lastInsertRowid
      )
      const ins = db.prepare(
        'INSERT INTO venta_items (venta_id, producto_id, cantidad, precio_unitario, costo_unitario) VALUES (?, ?, ?, ?, ?)'
      )
      for (const f of filas) ins.run(vid, f.productoId, f.cantidad, f.precio, f.costo)
      return vid
    })()
    return aVenta(db.prepare(`${SQL_VENTAS} WHERE v.id = ?`).get(id) as Record<string, unknown>)
  }

  function ventasDelDia(fecha = hoy(reloj())): Venta[] {
    return (db.prepare(`${SQL_VENTAS} WHERE substr(v.fecha, 1, 10) = ? ORDER BY v.fecha DESC, v.id DESC`).all(fecha) as Record<
      string,
      unknown
    >[]).map(aVenta)
  }

  function anularVenta(id: number) {
    db.prepare('UPDATE ventas SET anulada = 1 WHERE id = ?').run(id)
  }

  // ---------- Gastos ----------
  function registrarGasto(g: Omit<Gasto, 'id' | 'fecha'> & { fecha?: string }): Gasto {
    if (!g.categoria) throw new Error('Elige una categoría')
    const monto = entero(g.monto, 'Monto')
    if (monto <= 0) throw new Error('El monto debe ser mayor que cero')
    const fecha = g.fecha ? `${g.fecha.slice(0, 10)} 12:00:00` : ahora(reloj())
    const id = Number(
      db.prepare('INSERT INTO gastos (fecha, categoria, tipo, descripcion, monto) VALUES (?, ?, ?, ?, ?)').run(
        fecha, g.categoria, g.tipo, g.descripcion?.trim() || null, monto
      ).lastInsertRowid
    )
    return db.prepare('SELECT * FROM gastos WHERE id = ?').get(id) as Gasto
  }

  /** mes en formato 'YYYY-MM'. */
  function listarGastos(mes: string): Gasto[] {
    return db.prepare('SELECT * FROM gastos WHERE substr(fecha, 1, 7) = ? ORDER BY fecha DESC, id DESC').all(mes) as Gasto[]
  }

  function eliminarGasto(id: number) {
    db.prepare('DELETE FROM gastos WHERE id = ?').run(id)
  }

  // ---------- Resumen ----------
  /** Fechas 'YYYY-MM-DD', ambas incluidas. */
  function resumenPeriodo(desde: string, hasta: string): ResumenPeriodo {
    const v = db
      .prepare(
        `SELECT
           COALESCE(SUM(CASE WHEN canal = 'local' THEN total END), 0) AS ventasLocal,
           COALESCE(SUM(CASE WHEN canal = 'rappi' THEN total END), 0) AS ventasRappi,
           COALESCE(SUM(comision), 0) AS comisionesRappi,
           COALESCE(SUM(costo), 0) AS costoInsumos,
           COUNT(*) AS numeroVentas
         FROM ventas WHERE anulada = 0 AND substr(fecha, 1, 10) BETWEEN ? AND ?`
      )
      .get(desde, hasta) as Omit<ResumenPeriodo, 'desde' | 'hasta' | 'gastos' | 'ganancia'>
    const { gastos } = db
      .prepare('SELECT COALESCE(SUM(monto), 0) AS gastos FROM gastos WHERE substr(fecha, 1, 10) BETWEEN ? AND ?')
      .get(desde, hasta) as { gastos: number }
    const ganancia = v.ventasLocal + v.ventasRappi - v.comisionesRappi - v.costoInsumos - gastos
    return { desde, hasta, ...v, gastos, ganancia }
  }

  return {
    config: { obtener: obtenerConfig, guardar: guardarConfig },
    insumos: { listar: listarInsumos, guardar: guardarInsumo },
    compras: { registrar: registrarCompra, listar: listarCompras },
    productos: { listar: listarProductos, guardar: guardarProducto, archivar: archivarProducto, costeo },
    caja: { turnoAbierto, abrir: abrirCaja, cerrar: cerrarCaja },
    ventas: { registrar: registrarVenta, delDia: ventasDelDia, anular: anularVenta },
    gastos: { registrar: registrarGasto, listar: listarGastos, eliminar: eliminarGasto },
    resumen: { periodo: resumenPeriodo }
  }
}

export type Repositorio = ReturnType<typeof crearRepositorio>
