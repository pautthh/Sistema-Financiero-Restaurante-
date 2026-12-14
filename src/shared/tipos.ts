// Tipos que comparten la ventana y el proceso principal.
import type { CosteoProducto, Insumo } from '../main/domain/costeo'

export type { CosteoProducto, Insumo }

export interface Config {
  nombreRestaurante: string
  recargoPct: number
  comisionPct: number
}

export interface ProductoConReceta {
  id: number
  nombre: string
  precioLocal: number | null
  receta: { insumoId: number; cantidad: number }[]
}

export interface Compra {
  id: number
  fecha: string
  insumoId: number
  insumo: string
  presentacion: string
  cantidad: number
  precioPorPresentacion: number
  total: number
  proveedor: string | null
}

export type Canal = 'local' | 'rappi'
export const FORMAS_PAGO = ['Efectivo', 'Tarjeta', 'Nequi', 'Daviplata', 'Transferencia'] as const

export interface Venta {
  id: number
  fecha: string
  canal: Canal
  formaPago: string
  total: number
  comision: number
  costo: number
  anulada: boolean
  detalle: string
}

export interface Turno {
  id: number
  abiertaEn: string
  efectivoInicial: number
  cerradaEn: string | null
  efectivoContado: number | null
}

export interface ResumenTurno {
  turno: Turno
  ventasEfectivo: number
  efectivoEsperado: number
  diferencia: number | null
}

export interface Gasto {
  id: number
  fecha: string
  categoria: string
  tipo: 'fijo' | 'variable'
  descripcion: string | null
  monto: number
}

export const CATEGORIAS_GASTO = [
  'Arriendo', 'Servicios (luz, agua, gas)', 'Internet y teléfono', 'Carbón', 'Desechables',
  'Limpieza', 'Mantenimiento', 'Publicidad', 'Otros'
] as const

export interface ResumenPeriodo {
  desde: string
  hasta: string
  ventasLocal: number
  ventasRappi: number
  comisionesRappi: number
  costoInsumos: number
  gastos: number
  ganancia: number
  numeroVentas: number
}

/** Lo que la ventana puede pedirle al proceso principal. */
export interface Api {
  sesion: {
    estado(): Promise<{ existeBase: boolean; abierta: boolean }>
    abrir(clave: string): Promise<{ ok: true } | { ok: false; error: string }>
    crear(clave: string): Promise<{ ok: true } | { ok: false; error: string }>
  }
  config: {
    obtener(): Promise<Config>
    guardar(c: Partial<Config>): Promise<Config>
  }
  insumos: {
    listar(): Promise<Insumo[]>
    guardar(i: Omit<Insumo, 'id'> & { id?: number }): Promise<Insumo>
  }
  compras: {
    registrar(c: { insumoId: number; cantidad: number; precioPorPresentacion: number; proveedor?: string }): Promise<Compra>
    listar(limite?: number): Promise<Compra[]>
  }
  productos: {
    listar(): Promise<ProductoConReceta[]>
    guardar(p: Omit<ProductoConReceta, 'id'> & { id?: number }): Promise<ProductoConReceta>
    archivar(id: number): Promise<void>
    costeo(): Promise<CosteoProducto[]>
  }
  caja: {
    turnoAbierto(): Promise<ResumenTurno | null>
    abrir(efectivoInicial: number): Promise<ResumenTurno>
    cerrar(efectivoContado: number): Promise<ResumenTurno>
  }
  ventas: {
    registrar(v: { canal: Canal; formaPago: string; items: { productoId: number; cantidad: number }[] }): Promise<Venta>
    delDia(fecha?: string): Promise<Venta[]>
    anular(id: number): Promise<void>
  }
  gastos: {
    registrar(g: Omit<Gasto, 'id' | 'fecha'> & { fecha?: string }): Promise<Gasto>
    listar(mes: string): Promise<Gasto[]>
    eliminar(id: number): Promise<void>
  }
  resumen: {
    periodo(desde: string, hasta: string): Promise<ResumenPeriodo>
  }
  respaldo: {
    crear(): Promise<{ ok: true; ruta: string } | { ok: false; error: string }>
  }
}
