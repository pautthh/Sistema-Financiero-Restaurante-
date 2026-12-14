import type { DB } from './schema'
import { costearProducto, precioRappi, type Insumo } from '../domain/costeo'
import type {
  Canal, Compra, Config, FilaGrupoReporte, FilaProductoReporte, Gasto, InsumoInventario, Movimiento, ProductoConReceta,
  Reporte, ResumenPeriodo, ResumenTurno, TipoMovimiento, Turno, Venta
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
      logo: m.get('logo') ?? '',
      recargoPct: Number(m.get('rappi_recargo_pct') ?? 0),
      comisionPct: Number(m.get('rappi_comision_pct') ?? 0)
    }
  }

  function guardarConfig(c: Partial<Config>): Config {
    const up = db.prepare('INSERT INTO config (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor')
    db.transaction(() => {
      if (c.nombreRestaurante !== undefined) up.run('nombre_restaurante', c.nombreRestaurante.trim())
      if (c.logo !== undefined) {
        if (c.logo && !/^data:image\/(png|jpeg|webp|svg\+xml);base64,/.test(c.logo)) throw new Error('El logo debe ser una imagen')
        up.run('logo', c.logo)
      }
      if (c.recargoPct !== undefined) up.run('rappi_recargo_pct', String(Number(c.recargoPct)))
      if (c.comisionPct !== undefined) up.run('rappi_comision_pct', String(Number(c.comisionPct)))
    })()
    return obtenerConfig()
  }

  // ---------- Insumos ----------
  function listarInsumos(): InsumoInventario[] {
    const filas = db
      .prepare(
        `SELECT i.id, i.nombre, i.unidad, i.presentacion, i.precio_compra AS precioCompra,
                i.cantidad_por_compra AS cantidadPorCompra, i.stock_minimo AS stockMinimo,
                COALESCE((SELECT SUM(m.cantidad) FROM movimientos m WHERE m.insumo_id = i.id), 0) AS existencia
         FROM insumos i WHERE i.activo = 1 ORDER BY i.nombre`
      )
      .all() as Omit<InsumoInventario, 'bajo'>[]
    return filas.map((f) => ({ ...f, bajo: f.stockMinimo != null && f.existencia <= f.stockMinimo }))
  }

  function movimiento(insumoId: number, tipo: TipoMovimiento, cantidad: number, extra: { nota?: string | null; compraId?: number; ventaId?: number } = {}) {
    if (!cantidad) return
    db.prepare(
      'INSERT INTO movimientos (fecha, insumo_id, tipo, cantidad, nota, compra_id, venta_id) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(ahora(reloj()), insumoId, tipo, cantidad, extra.nota?.trim() || null, extra.compraId ?? null, extra.ventaId ?? null)
  }

  function insumo(id: number): InsumoInventario {
    const i = listarInsumos().find((x) => x.id === id)
    if (!i) throw new Error('Insumo no encontrado')
    return i
  }

  /** Conteo físico: deja la existencia en lo que se contó. */
  function contar(insumoId: number, existenciaContada: number, nota?: string): InsumoInventario {
    const contado = Number(existenciaContada)
    if (!Number.isFinite(contado) || contado < 0) throw new Error('La cantidad contada no es válida')
    db.transaction(() => movimiento(insumoId, 'conteo', contado - insumo(insumoId).existencia, { nota }))()
    return insumo(insumoId)
  }

  /** Lo que se tira, se daña o se pierde. */
  function merma(insumoId: number, cantidad: number, nota?: string): InsumoInventario {
    const c = Number(cantidad)
    if (!(c > 0)) throw new Error('La cantidad debe ser mayor que cero')
    movimiento(insumoId, 'merma', -c, { nota })
    return insumo(insumoId)
  }

  function listarMovimientos(insumoId?: number, limite = 100): Movimiento[] {
    return db
      .prepare(
        `SELECT m.id, m.fecha, m.insumo_id AS insumoId, i.nombre AS insumo, m.tipo, m.cantidad, m.nota
         FROM movimientos m JOIN insumos i ON i.id = m.insumo_id
         WHERE (? IS NULL OR m.insumo_id = ?) ORDER BY m.fecha DESC, m.id DESC LIMIT ?`
      )
      .all(insumoId ?? null, insumoId ?? null, limite) as Movimiento[]
  }

  function guardarInsumo(i: Omit<Insumo, 'id'> & { id?: number; stockMinimo?: number | null }): InsumoInventario {
    const nombre = i.nombre.trim()
    if (!nombre) throw new Error('El insumo necesita un nombre')
    const precio = i.precioCompra == null ? null : entero(i.precioCompra, 'Precio')
    const cantidad = i.cantidadPorCompra == null || Number(i.cantidadPorCompra) <= 0 ? null : Number(i.cantidadPorCompra)
    // Sin stockMinimo en la petición se conserva el que había.
    const anterior = i.id ? (db.prepare('SELECT stock_minimo AS m FROM insumos WHERE id = ?').get(i.id) as { m: number | null } | undefined)?.m ?? null : null
    const minimo =
      i.stockMinimo === undefined ? anterior : i.stockMinimo == null || Number(i.stockMinimo) < 0 ? null : Number(i.stockMinimo)
    let id = i.id
    if (id) {
      db.prepare(
        'UPDATE insumos SET nombre=?, unidad=?, presentacion=?, precio_compra=?, cantidad_por_compra=?, stock_minimo=? WHERE id=?'
      ).run(nombre, i.unidad, i.presentacion.trim(), precio, cantidad, minimo, id)
    } else {
      id = Number(
        db.prepare(
          'INSERT INTO insumos (nombre, unidad, presentacion, precio_compra, cantidad_por_compra, stock_minimo) VALUES (?, ?, ?, ?, ?, ?)'
        ).run(nombre, i.unidad, i.presentacion.trim(), precio, cantidad, minimo).lastInsertRowid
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
      const compraId = Number(r.lastInsertRowid)
      // Suma al inventario si se sabe cuánto trae cada presentación (gramos por kilo, palos por paquete).
      const porCompra = insumo(c.insumoId).cantidadPorCompra
      if (porCompra) movimiento(c.insumoId, 'compra', cantidad * porCompra, { compraId })
      return compraId
    })()
    return listarCompras(1000).find((x) => x.id === id)!
  }

  // ---------- Productos ----------
  function listarProductos(): ProductoConReceta[] {
    const productos = db
      .prepare('SELECT id, nombre, precio_local AS precioLocal, imagen FROM productos WHERE activo = 1 ORDER BY nombre')
      .all() as Omit<ProductoConReceta, 'receta'>[]
    const lineas = db
      .prepare('SELECT producto_id AS productoId, insumo_id AS insumoId, cantidad FROM recetas')
      .all() as { productoId: number; insumoId: number; cantidad: number }[]
    return productos.map((p) => ({
      ...p,
      receta: lineas.filter((l) => l.productoId === p.id).map(({ insumoId, cantidad }) => ({ insumoId, cantidad }))
    }))
  }

  function guardarProducto(p: Omit<ProductoConReceta, 'id' | 'imagen'> & { id?: number; imagen?: string | null }): ProductoConReceta {
    const nombre = p.nombre.trim()
    if (!nombre) throw new Error('El producto necesita un nombre')
    if (p.imagen && !/^(data:image\/(png|jpeg|webp);base64,|predeterminada:[a-z]+$)/.test(p.imagen)) throw new Error('La foto no es válida')
    const precio = p.precioLocal == null ? null : entero(p.precioLocal, 'Precio')
    const id = db.transaction(() => {
      let id = p.id
      if (id) db.prepare('UPDATE productos SET nombre = ?, precio_local = ? WHERE id = ?').run(nombre, precio, id)
      else id = Number(db.prepare('INSERT INTO productos (nombre, precio_local) VALUES (?, ?)').run(nombre, precio).lastInsertRowid)
      // Sin imagen en la petición se conserva la que había.
      if (p.imagen !== undefined) db.prepare('UPDATE productos SET imagen = ? WHERE id = ?').run(p.imagen || null, id)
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
      // Descuenta del inventario lo que lleva cada producto según su receta.
      const recetas = new Map(listarProductos().map((p) => [p.id, p.receta]))
      for (const f of filas) {
        for (const l of recetas.get(f.productoId) ?? []) movimiento(l.insumoId, 'venta', -l.cantidad * f.cantidad, { ventaId: vid })
      }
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
    db.transaction(() => {
      const r = db.prepare('UPDATE ventas SET anulada = 1 WHERE id = ? AND anulada = 0').run(id)
      if (r.changes === 0) return
      // Devuelve al inventario lo que la venta había descontado.
      const movs = db
        .prepare(`SELECT insumo_id AS insumoId, SUM(cantidad) AS cantidad FROM movimientos WHERE venta_id = ? AND tipo = 'venta' GROUP BY insumo_id`)
        .all(id) as { insumoId: number; cantidad: number }[]
      for (const m of movs) movimiento(m.insumoId, 'anulacion', -m.cantidad, { ventaId: id })
    })()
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

  // ---------- Reportes ----------
  function reporte(desde: string, hasta: string): Reporte {
    const filtro = `v.anulada = 0 AND substr(v.fecha, 1, 10) BETWEEN @desde AND @hasta`
    const p = { desde, hasta }
    // La comisión de Rappi se reparte entre los productos según lo que pesa cada uno en la venta.
    const productos = db
      .prepare(
        `SELECT vi.producto_id AS productoId, pr.nombre,
                SUM(vi.cantidad) AS unidades,
                SUM(vi.cantidad * vi.precio_unitario) AS ventas,
                ROUND(SUM(CASE WHEN v.total > 0 THEN v.comision * vi.cantidad * vi.precio_unitario * 1.0 / v.total ELSE 0 END)) AS comisiones,
                SUM(vi.cantidad * vi.costo_unitario) AS costo
         FROM venta_items vi JOIN ventas v ON v.id = vi.venta_id JOIN productos pr ON pr.id = vi.producto_id
         WHERE ${filtro} GROUP BY vi.producto_id`
      )
      .all(p) as Omit<FilaProductoReporte, 'ganancia'>[]
    const conGanancia = <T extends { ventas: number; comisiones: number; costo: number }>(f: T) => ({
      ...f,
      ganancia: f.ventas - f.comisiones - f.costo
    })
    const agrupar = (expr: string, orden: string): FilaGrupoReporte[] =>
      (db
        .prepare(
          `SELECT ${expr} AS grupo, COUNT(*) AS numeroVentas, SUM(v.total) AS ventas, SUM(v.comision) AS comisiones, SUM(v.costo) AS costo
           FROM ventas v WHERE ${filtro} GROUP BY grupo ORDER BY ${orden}`
        )
        .all(p) as Omit<FilaGrupoReporte, 'ganancia'>[]).map(conGanancia)

    return {
      desde,
      hasta,
      resumen: resumenPeriodo(desde, hasta),
      productos: productos.map(conGanancia).sort((a, b) => b.ganancia - a.ganancia),
      canales: agrupar(`CASE v.canal WHEN 'rappi' THEN 'Rappi' ELSE 'Local' END`, 'ventas DESC'),
      formasPago: agrupar('v.forma_pago', 'ventas DESC'),
      dias: agrupar('substr(v.fecha, 1, 10)', 'grupo'),
      horas: agrupar(`substr(v.fecha, 12, 2) || ':00'`, 'grupo'),
      gastos: db
        .prepare(
          `SELECT categoria, SUM(monto) AS monto FROM gastos WHERE substr(fecha, 1, 10) BETWEEN ? AND ?
           GROUP BY categoria ORDER BY monto DESC`
        )
        .all(desde, hasta) as { categoria: string; monto: number }[]
    }
  }

  return {
    config: { obtener: obtenerConfig, guardar: guardarConfig },
    insumos: { listar: listarInsumos, guardar: guardarInsumo },
    inventario: { contar, merma, movimientos: listarMovimientos },
    reportes: { periodo: reporte },
    compras: { registrar: registrarCompra, listar: listarCompras },
    productos: { listar: listarProductos, guardar: guardarProducto, archivar: archivarProducto, costeo },
    caja: { turnoAbierto, abrir: abrirCaja, cerrar: cerrarCaja },
    ventas: { registrar: registrarVenta, delDia: ventasDelDia, anular: anularVenta },
    gastos: { registrar: registrarGasto, listar: listarGastos, eliminar: eliminarGasto },
    resumen: { periodo: resumenPeriodo }
  }
}

export type Repositorio = ReturnType<typeof crearRepositorio>
