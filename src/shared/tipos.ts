// Tipos que comparten la ventana y el proceso principal.
import type { CosteoProducto, Insumo } from '../main/domain/costeo'

export type { CosteoProducto, Insumo }

export interface Config {
  nombreRestaurante: string
  /** Logo como data URL (imagen), o cadena vacía. */
  logo: string
  recargoPct: number
  comisionPct: number
}

export interface ProductoConReceta {
  id: number
  nombre: string
  precioLocal: number | null
  /** Data URL de una foto, 'predeterminada:<clave>' para una de las fotos incluidas, o null. */
  imagen: string | null
  /** Se cuenta en el inventario por unidades ya preparadas (pinchos listos). */
  porUnidades: boolean
  /** Al venderlo se escoge un acompañante (papa salada, arepa…). */
  llevaAcompanante: boolean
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

export interface InsumoInventario extends Insumo {
  stockMinimo: number | null
  /** En la unidad de uso: gramos o unidades. */
  existencia: number
  bajo: boolean
}

export type TipoMovimiento = 'compra' | 'venta' | 'anulacion' | 'conteo' | 'merma' | 'preparacion'

export interface Acompanante {
  id: number
  nombre: string
  insumoId: number | null
  orden: number
}

export interface ProductoInventario {
  id: number
  nombre: string
  imagen: string | null
  existencia: number
}

export type TipoMovimientoProducto = 'conteo' | 'preparacion' | 'venta' | 'anulacion' | 'merma'

export interface MovimientoProducto {
  id: number
  fecha: string
  productoId: number
  producto: string
  tipo: TipoMovimientoProducto
  cantidad: number
  nota: string | null
}

export interface ItemVenta {
  productoId: number
  cantidad: number
  acompananteId?: number | null
}

export interface Movimiento {
  id: number
  fecha: string
  insumoId: number
  insumo: string
  tipo: TipoMovimiento
  cantidad: number
  nota: string | null
}

export interface FilaProductoReporte {
  productoId: number
  nombre: string
  unidades: number
  ventas: number
  comisiones: number
  costo: number
  ganancia: number
}

export interface FilaGrupoReporte {
  grupo: string
  numeroVentas: number
  ventas: number
  comisiones: number
  costo: number
  ganancia: number
}

export interface Reporte {
  desde: string
  hasta: string
  resumen: ResumenPeriodo
  productos: FilaProductoReporte[]
  canales: FilaGrupoReporte[]
  formasPago: FilaGrupoReporte[]
  dias: FilaGrupoReporte[]
  horas: FilaGrupoReporte[]
  gastos: { categoria: string; monto: number }[]
  acompanantes: { nombre: string; unidades: number }[]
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
    elegirLogo(): Promise<Config | null>
  }
  insumos: {
    listar(): Promise<InsumoInventario[]>
    guardar(i: Omit<Insumo, 'id'> & { id?: number; stockMinimo?: number | null }): Promise<InsumoInventario>
  }
  inventario: {
    contar(insumoId: number, existenciaContada: number, nota?: string): Promise<InsumoInventario>
    merma(insumoId: number, cantidad: number, nota?: string): Promise<InsumoInventario>
    movimientos(insumoId?: number, limite?: number): Promise<Movimiento[]>
    pinchos(): Promise<ProductoInventario[]>
    contarPinchos(conteo: { productoId: number; cantidad: number }[], nota?: string): Promise<ProductoInventario[]>
    mermaPincho(productoId: number, cantidad: number, nota?: string): Promise<ProductoInventario[]>
    movimientosPinchos(limite?: number): Promise<MovimientoProducto[]>
  }
  acompanantes: {
    listar(): Promise<Acompanante[]>
    guardar(a: { id?: number; nombre: string; insumoId: number | null; orden?: number }): Promise<Acompanante[]>
    archivar(id: number): Promise<Acompanante[]>
  }
  compras: {
    registrar(c: { insumoId: number; cantidad: number; precioPorPresentacion: number; proveedor?: string }): Promise<Compra>
    listar(limite?: number): Promise<Compra[]>
  }
  productos: {
    listar(): Promise<ProductoConReceta[]>
    guardar(
      p: Omit<ProductoConReceta, 'id' | 'imagen' | 'porUnidades' | 'llevaAcompanante'> &
        { id?: number; imagen?: string | null; porUnidades?: boolean; llevaAcompanante?: boolean }
    ): Promise<ProductoConReceta>
    elegirImagen(): Promise<string | null>
    archivar(id: number): Promise<void>
    costeo(): Promise<CosteoProducto[]>
  }
  caja: {
    turnoAbierto(): Promise<ResumenTurno | null>
    abrir(efectivoInicial: number, conteoPinchos?: { productoId: number; cantidad: number }[]): Promise<ResumenTurno>
    cerrar(efectivoContado: number): Promise<ResumenTurno>
  }
  ventas: {
    registrar(v: { canal: Canal; formaPago: string; items: ItemVenta[] }): Promise<Venta>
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
  reportes: {
    periodo(desde: string, hasta: string): Promise<Reporte>
    exportar(desde: string, hasta: string): Promise<{ ok: true; ruta: string } | { ok: false; error: string }>
  }
  respaldo: {
    crear(): Promise<{ ok: true; ruta: string } | { ok: false; error: string }>
  }
}
