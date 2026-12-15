import { describe, expect, it } from 'vitest'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { abrirBase, abrirBaseEnMemoria } from '../src/main/db/schema'
import { cargarDatosIniciales } from '../src/main/db/datosIniciales'
import { crearRepositorio } from '../src/main/db/repositorio'

function nuevo() {
  const db = abrirBaseEnMemoria()
  cargarDatosIniciales(db)
  return crearRepositorio(db, () => new Date(2026, 11, 14, 13, 0, 0))
}

const porNombre = (repo: ReturnType<typeof nuevo>, n: string) => repo.productos.costeo().find((c) => c.nombre === n)!

describe('costeo con los datos iniciales', () => {
  it('calcula el costo de la proteína y marca el palo como pendiente', () => {
    const repo = nuevo()
    const res = porNombre(repo, 'Pincho de res')
    expect(res.costo).toBe(2940)
    expect(res.faltantes).toEqual(['Palo'])
    expect(res.gananciaLocal).toBe(5060)
    expect(res.precioRappi).toBe(10400)
    expect(res.comisionRappi).toBe(3120)
    expect(res.recibeRappi).toBe(7280)
    expect(res.gananciaRappi).toBe(4340)

    expect(porNombre(repo, 'Mixto de res, pechuga y chorizo').costo).toBe(2627)
    expect(porNombre(repo, 'Mixto de res y pechuga').costo).toBe(2350)
    expect(porNombre(repo, 'Pincho de chunchulla').faltantes).toContain('Chunchulla')
  })

  it('suma el palo cuando se sabe cuántos trae el paquete', () => {
    const repo = nuevo()
    const palo = repo.insumos.listar().find((i) => i.nombre === 'Palo')!
    repo.insumos.guardar({ ...palo, cantidadPorCompra: 100 })
    const res = porNombre(repo, 'Pincho de res')
    expect(res.costo).toBe(3000)
    expect(res.faltantes).toEqual([])
  })

  it('una compra actualiza el precio del insumo y el costo', () => {
    const repo = nuevo()
    const res = repo.insumos.listar().find((i) => i.nombre === 'Carne de res')!
    const compra = repo.compras.registrar({ insumoId: res.id, cantidad: 12, precioPorPresentacion: 30000, proveedor: 'Carnes X' })
    expect(compra.total).toBe(360000)
    expect(porNombre(repo, 'Pincho de res').costo).toBe(3150)
  })

  it('los porcentajes de Rappi se pueden cambiar', () => {
    const repo = nuevo()
    repo.config.guardar({ recargoPct: 43 })
    expect(porNombre(repo, 'Pincho de res').recibeRappi).toBe(8008)
  })
})

describe('ventas, caja y gastos', () => {
  it('registra ventas del local y de Rappi y cuadra la caja', () => {
    const repo = nuevo()
    const id = (n: string) => repo.productos.listar().find((p) => p.nombre === n)!.id
    repo.caja.abrir(50000)
    repo.ventas.registrar({ canal: 'local', formaPago: 'Efectivo', items: [{ productoId: id('Pincho de res'), cantidad: 2 }] })
    repo.ventas.registrar({ canal: 'local', formaPago: 'Nequi', items: [{ productoId: id('Chorizo'), cantidad: 1 }] })
    const rappi = repo.ventas.registrar({
      canal: 'rappi', formaPago: 'Efectivo', items: [{ productoId: id('Pincho de res'), cantidad: 1 }]
    })
    expect(rappi.formaPago).toBe('Rappi')
    expect(rappi.total).toBe(10400)
    expect(rappi.comision).toBe(3120)

    const t = repo.caja.turnoAbierto()!
    expect(t.efectivoEsperado).toBe(66000)
    const cierre = repo.caja.cerrar(65000)
    expect(cierre.diferencia).toBe(-1000)

    repo.gastos.registrar({ categoria: 'Carbón', tipo: 'variable', descripcion: 'Bulto', monto: 20000 })
    const r = repo.resumen.periodo('2026-12-14', '2026-12-14')
    expect(r.ventasLocal).toBe(24000)
    expect(r.ventasRappi).toBe(10400)
    expect(r.comisionesRappi).toBe(3120)
    expect(r.costoInsumos).toBe(2940 * 3 + 2900)
    expect(r.ganancia).toBe(24000 + 10400 - 3120 - (2940 * 3 + 2900) - 20000)
  })

  it('una venta anulada no cuenta', () => {
    const repo = nuevo()
    const pid = repo.productos.listar()[0].id
    const v = repo.ventas.registrar({ canal: 'local', formaPago: 'Tarjeta', items: [{ productoId: pid, cantidad: 1 }] })
    repo.ventas.anular(v.id)
    expect(repo.resumen.periodo('2026-12-14', '2026-12-14').numeroVentas).toBe(0)
  })
})

describe('base cifrada', () => {
  it('abre con la clave correcta y rechaza una incorrecta', () => {
    const ruta = join(mkdtempSync(join(tmpdir(), 'sfr-')), 'datos.db')
    const db = abrirBase(ruta, "clave's")
    cargarDatosIniciales(db)
    db.close()
    expect(() => abrirBase(ruta, 'otra')).toThrow('CLAVE_INCORRECTA')
    const otra = abrirBase(ruta, "clave's")
    expect(crearRepositorio(otra).insumos.listar().length).toBe(9) // 6 iniciales + papa y arepas
    otra.close()
  })
})
