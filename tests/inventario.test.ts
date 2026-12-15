import { describe, expect, it } from 'vitest'
import { abrirBaseEnMemoria } from '../src/main/db/schema'
import { cargarDatosIniciales } from '../src/main/db/datosIniciales'
import { crearRepositorio } from '../src/main/db/repositorio'
import { reporteACsv } from '../src/main/domain/reporteCsv'

function nuevo() {
  const db = abrirBaseEnMemoria()
  cargarDatosIniciales(db)
  const repo = crearRepositorio(db, () => new Date(2026, 11, 14, 19, 30, 0))
  const insumo = (n: string) => repo.insumos.listar().find((i) => i.nombre === n)!
  const producto = (n: string) => repo.productos.listar().find((p) => p.nombre === n)!.id
  return { repo, insumo, producto }
}

describe('inventario', () => {
  it('arranca con el nombre del restaurante', () => {
    expect(nuevo().repo.config.obtener().nombreRestaurante).toBe('Solo Pinchos de Casa')
  })

  it('un producto que no es por unidades descuenta su receta al venderse', () => {
    const { repo, insumo, producto } = nuevo()
    const id = producto('Pincho de res')
    const p = repo.productos.listar().find((x) => x.id === id)!
    repo.productos.guardar({ ...p, porUnidades: false })
    repo.compras.registrar({ insumoId: insumo('Carne de res').id, cantidad: 2, precioPorPresentacion: 28000 })
    expect(insumo('Carne de res').existencia).toBe(2000)

    const v = repo.ventas.registrar({ canal: 'local', formaPago: 'Efectivo', items: [{ productoId: id, cantidad: 3 }] })
    expect(insumo('Carne de res').existencia).toBe(2000 - 315)
    expect(insumo('Palo').existencia).toBe(-3)

    repo.ventas.anular(v.id)
    repo.ventas.anular(v.id) // anular dos veces no devuelve dos veces
    expect(insumo('Carne de res').existencia).toBe(2000)
    expect(insumo('Palo').existencia).toBe(0)
  })

  it('una compra sin cantidad por presentación no mueve el inventario hasta definirla', () => {
    const { repo, insumo } = nuevo()
    repo.compras.registrar({ insumoId: insumo('Palo').id, cantidad: 5, precioPorPresentacion: 6000 })
    expect(insumo('Palo').existencia).toBe(0)
    repo.insumos.guardar({ ...insumo('Palo'), cantidadPorCompra: 100 })
    repo.compras.registrar({ insumoId: insumo('Palo').id, cantidad: 5, precioPorPresentacion: 6000 })
    expect(insumo('Palo').existencia).toBe(500)
  })

  it('conteo, merma y stock mínimo', () => {
    const { repo, insumo } = nuevo()
    const res = insumo('Carne de res')
    repo.insumos.guardar({ ...res, stockMinimo: 1000 })
    repo.inventario.contar(res.id, 3000, 'Conteo inicial')
    expect(insumo('Carne de res').existencia).toBe(3000)
    expect(insumo('Carne de res').bajo).toBe(false)
    repo.inventario.merma(res.id, 2100, 'Se dañó')
    expect(insumo('Carne de res').existencia).toBe(900)
    expect(insumo('Carne de res').bajo).toBe(true)
    // Editar el insumo sin decir nada del mínimo lo conserva.
    const { stockMinimo: _sin, ...sinMinimo } = insumo('Carne de res')
    repo.insumos.guardar(sinMinimo)
    expect(insumo('Carne de res').stockMinimo).toBe(1000)
    const movs = repo.inventario.movimientos(res.id)
    expect(movs.map((m) => m.tipo)).toEqual(['merma', 'conteo'])
  })
})

describe('reportes', () => {
  it('agrupa por producto, canal, forma de pago, día y hora', () => {
    const { repo, producto } = nuevo()
    repo.ventas.registrar({ canal: 'local', formaPago: 'Nequi', items: [{ productoId: producto('Pincho de res'), cantidad: 2 }] })
    repo.ventas.registrar({
      canal: 'rappi', formaPago: 'Efectivo',
      items: [{ productoId: producto('Pincho de res'), cantidad: 1 }, { productoId: producto('Chorizo'), cantidad: 1 }]
    })
    repo.gastos.registrar({ categoria: 'Carbón', tipo: 'variable', descripcion: null, monto: 20000 })

    const r = repo.reportes.periodo('2026-12-14', '2026-12-14')
    const res = r.productos.find((p) => p.nombre === 'Pincho de res')!
    expect(res.unidades).toBe(3)
    expect(res.ventas).toBe(16000 + 10400)
    expect(res.comisiones).toBe(3120)
    expect(res.costo).toBe(2940 * 3)
    expect(res.ganancia).toBe(16000 + 10400 - 3120 - 2940 * 3)

    expect(r.canales.map((c) => c.grupo).sort()).toEqual(['Local', 'Rappi'])
    expect(r.formasPago.find((f) => f.grupo === 'Rappi')!.ventas).toBe(20800)
    expect(r.dias).toHaveLength(1)
    expect(r.horas[0].grupo).toBe('19:00')
    expect(r.gastos).toEqual([{ categoria: 'Carbón', monto: 20000 }])

    const csv = reporteACsv(r, 'Solo Pinchos de Casa')
    expect(csv.startsWith('﻿Reporte Solo Pinchos de Casa')).toBe(true)
    expect(csv).toContain('Pincho de res;3;26400;3120;8820;14460')
  })
})

describe('fotos de productos', () => {
  it('los productos iniciales traen su foto y editar sin foto la conserva', () => {
    const { repo } = nuevo()
    const res = repo.productos.listar().find((p) => p.nombre === 'Pincho de res')!
    expect(res.imagen).toBe('predeterminada:res')
    const { imagen: _i, ...sinImagen } = res
    repo.productos.guardar({ ...sinImagen, precioLocal: 9000 })
    expect(repo.productos.listar().find((p) => p.id === res.id)!.imagen).toBe('predeterminada:res')
    repo.productos.guardar({ ...sinImagen, imagen: null })
    expect(repo.productos.listar().find((p) => p.id === res.id)!.imagen).toBeNull()
    expect(() => repo.productos.guardar({ ...sinImagen, imagen: 'http://x' })).toThrow()
  })
})
