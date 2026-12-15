import { describe, expect, it } from 'vitest'
import Database from 'better-sqlite3-multiple-ciphers'
import { abrirBaseEnMemoria, migrar } from '../src/main/db/schema'
import { cargarDatosIniciales } from '../src/main/db/datosIniciales'
import { crearRepositorio } from '../src/main/db/repositorio'

function nuevo() {
  const db = abrirBaseEnMemoria()
  cargarDatosIniciales(db)
  const repo = crearRepositorio(db, () => new Date(2026, 11, 15, 18, 0, 0))
  const insumo = (n: string) => repo.insumos.listar().find((i) => i.nombre === n)!
  const producto = (n: string) => repo.productos.listar().find((p) => p.nombre === n)!.id
  const pincho = (n: string) => repo.inventario.pinchos().find((p) => p.nombre === n)!
  const acomp = (n: string) => repo.acompanantes.listar().find((a) => a.nombre === n)!
  return { db, repo, insumo, producto, pincho, acomp }
}

describe('acompañantes', () => {
  it('arrancan papa salada, arepa pequeña y arepa grande, ligados a sus insumos', () => {
    const { repo } = nuevo()
    expect(repo.acompanantes.listar().map((a) => a.nombre)).toEqual(['Papa salada', 'Arepa pequeña', 'Arepa grande'])
    expect(repo.acompanantes.listar().every((a) => a.insumoId != null)).toBe(true)
    expect(repo.productos.listar().every((p) => p.llevaAcompanante && p.porUnidades)).toBe(true)
  })

  it('la venta guarda el acompañante, lo descuenta del inventario y suma su costo', () => {
    const { repo, insumo, producto, acomp } = nuevo()
    const arepa = insumo('Arepa grande')
    repo.insumos.guardar({ ...arepa, precioCompra: 1000 })
    repo.inventario.contar(arepa.id, 10)

    const v = repo.ventas.registrar({
      canal: 'local', formaPago: 'Efectivo',
      items: [
        { productoId: producto('Pincho de res'), cantidad: 2, acompananteId: acomp('Arepa grande').id },
        { productoId: producto('Chorizo'), cantidad: 1, acompananteId: acomp('Papa salada').id },
        { productoId: producto('Pincho de cerdo'), cantidad: 1 }
      ]
    })
    expect(v.detalle).toContain('2 × Pincho de res (Arepa grande)')
    expect(v.detalle).toContain('1 × Chorizo (Papa salada)')
    expect(v.costo).toBe((2940 + 1000) * 2 + 2900 + 1725)
    expect(insumo('Arepa grande').existencia).toBe(8)
    expect(insumo('Papa salada').existencia).toBe(-1)

    const r = repo.reportes.periodo('2026-12-15', '2026-12-15')
    expect(r.acompanantes).toEqual([
      { nombre: 'Arepa grande', unidades: 2 },
      { nombre: 'Papa salada', unidades: 1 },
      { nombre: 'Sin acompañante', unidades: 1 }
    ])

    repo.ventas.anular(v.id)
    expect(insumo('Arepa grande').existencia).toBe(10)
  })

  it('se pueden agregar, renombrar y quitar', () => {
    const { repo, insumo } = nuevo()
    let lista = repo.acompanantes.guardar({ nombre: 'Yuca', insumoId: null })
    expect(lista.at(-1)!.nombre).toBe('Yuca')
    const yuca = lista.at(-1)!
    lista = repo.acompanantes.guardar({ ...yuca, nombre: 'Yuca frita', insumoId: insumo('Papa salada').id })
    expect(lista.find((a) => a.id === yuca.id)!.nombre).toBe('Yuca frita')
    lista = repo.acompanantes.archivar(yuca.id)
    expect(lista.some((a) => a.id === yuca.id)).toBe(false)
  })
})

describe('pinchos listos por unidades', () => {
  it('al abrir caja se cuentan; lo nuevo cuenta como preparado y descuenta carne y palos', () => {
    const { repo, insumo, producto, pincho } = nuevo()
    repo.compras.registrar({ insumoId: insumo('Carne de res').id, cantidad: 5, precioPorPresentacion: 28000 })
    expect(insumo('Carne de res').existencia).toBe(5000)

    repo.caja.abrir(50000, [{ productoId: producto('Pincho de res'), cantidad: 20 }, { productoId: producto('Pincho de pechuga'), cantidad: 15 }])
    expect(pincho('Pincho de res').existencia).toBe(20)
    expect(pincho('Pincho de pechuga').existencia).toBe(15)
    expect(insumo('Carne de res').existencia).toBe(5000 - 20 * 105)
    expect(insumo('Palo').existencia).toBe(-35)

    // La venta descuenta pinchos, no carne.
    const v = repo.ventas.registrar({ canal: 'local', formaPago: 'Efectivo', items: [{ productoId: producto('Pincho de res'), cantidad: 3 }] })
    expect(pincho('Pincho de res').existencia).toBe(17)
    expect(insumo('Carne de res').existencia).toBe(5000 - 20 * 105)

    repo.ventas.anular(v.id)
    expect(pincho('Pincho de res').existencia).toBe(20)
  })

  it('si se cuentan menos de los esperados queda un ajuste y no se toca la carne', () => {
    const { repo, insumo, producto, pincho } = nuevo()
    repo.inventario.contarPinchos([{ productoId: producto('Chorizo'), cantidad: 10 }])
    const chorizoInsumo = insumo('Chorizo').existencia
    repo.inventario.contarPinchos([{ productoId: producto('Chorizo'), cantidad: 8 }], 'Cierre')
    expect(pincho('Chorizo').existencia).toBe(8)
    expect(insumo('Chorizo').existencia).toBe(chorizoInsumo)
    repo.inventario.mermaPincho(producto('Chorizo'), 1, 'Se quemó')
    expect(pincho('Chorizo').existencia).toBe(7)
    expect(repo.inventario.movimientosPinchos().map((m) => m.tipo)).toEqual(['merma', 'conteo', 'preparacion'])
  })
})

describe('actualización de una base de la versión 0.2', () => {
  it('la migración 4 conserva movimientos y ventas, y agrega los acompañantes', () => {
    const db = new Database(':memory:')
    db.pragma('foreign_keys = ON')
    migrar(db, 3)
    cargarDatosIniciales(db)
    db.prepare("INSERT INTO movimientos (fecha, insumo_id, tipo, cantidad) VALUES ('2026-12-14 10:00:00', 1, 'compra', 3000)").run()
    db.prepare("INSERT INTO ventas (fecha, canal, forma_pago, total, costo) VALUES ('2026-12-14 12:00:00', 'local', 'Efectivo', 8000, 2940)").run()
    db.prepare('INSERT INTO venta_items (venta_id, producto_id, cantidad, precio_unitario, costo_unitario) VALUES (1, 1, 1, 8000, 2940)').run()

    migrar(db)
    const repo = crearRepositorio(db)
    expect(repo.insumos.listar().find((i) => i.id === 1)!.existencia).toBe(3000)
    expect(repo.ventas.delDia('2026-12-14')[0].detalle).toBe('1 × ' + repo.productos.listar().find((p) => p.id === 1)!.nombre)
    expect(repo.acompanantes.listar()).toHaveLength(3)
    expect(repo.productos.listar().every((p) => p.porUnidades && p.llevaAcompanante)).toBe(true)
  })
})
