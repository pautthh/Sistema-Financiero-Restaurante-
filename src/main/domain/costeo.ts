// Cálculos de costeo. Todo el dinero está en pesos colombianos enteros.
// Ningún precio está fijo aquí: todos llegan desde la base de datos.

export interface Insumo {
  id: number
  nombre: string
  /** Unidad en la que se usa en las recetas: 'g' o 'unidad'. */
  unidad: 'g' | 'unidad'
  /** Lo que se paga por una compra de referencia (un kilo, un paquete, un chorizo). Null = por definir. */
  precioCompra: number | null
  /** Cuántas unidades de uso trae esa compra (1000 g en un kilo, N palos en un paquete). Null = por definir. */
  cantidadPorCompra: number | null
  /** Cómo se describe la compra: "kilo", "paquete", "unidad". */
  presentacion: string
}

export interface LineaReceta {
  insumoId: number
  cantidad: number
}

export interface Producto {
  id: number
  nombre: string
  precioLocal: number | null
  receta: LineaReceta[]
}

export interface ConfigRappi {
  /** Porcentaje que se suma al precio del local (30 = 30%). */
  recargoPct: number
  /** Porcentaje que Rappi cobra sobre el precio que ve el cliente. */
  comisionPct: number
}

/** Costo de una unidad de uso (un gramo, un palo). Null si falta el precio o la cantidad. */
export function costoUnitario(insumo: Insumo): number | null {
  if (insumo.precioCompra == null || !insumo.cantidadPorCompra) return null
  return insumo.precioCompra / insumo.cantidadPorCompra
}

export interface CosteoProducto {
  productoId: number
  nombre: string
  /** Costo con los insumos que tienen precio. */
  costo: number
  /** Insumos de la receta a los que les falta precio o cantidad. */
  faltantes: string[]
  precioLocal: number | null
  gananciaLocal: number | null
  margenLocal: number | null
  precioRappi: number | null
  comisionRappi: number | null
  recibeRappi: number | null
  gananciaRappi: number | null
}

export function precioRappi(precioLocal: number, cfg: ConfigRappi) {
  const precio = Math.round(precioLocal * (1 + cfg.recargoPct / 100))
  const comision = Math.round(precio * (cfg.comisionPct / 100))
  return { precio, comision, recibe: precio - comision }
}

export function costearProducto(
  producto: Producto,
  insumos: Map<number, Insumo>,
  cfg: ConfigRappi
): CosteoProducto {
  let costo = 0
  const faltantes: string[] = []
  for (const linea of producto.receta) {
    const insumo = insumos.get(linea.insumoId)
    if (!insumo) continue
    const unitario = costoUnitario(insumo)
    if (unitario == null) faltantes.push(insumo.nombre)
    else costo += unitario * linea.cantidad
  }
  costo = Math.round(costo)
  const p = producto.precioLocal
  if (p == null) {
    return {
      productoId: producto.id, nombre: producto.nombre, costo, faltantes, precioLocal: null,
      gananciaLocal: null, margenLocal: null, precioRappi: null, comisionRappi: null,
      recibeRappi: null, gananciaRappi: null
    }
  }
  const r = precioRappi(p, cfg)
  return {
    productoId: producto.id,
    nombre: producto.nombre,
    costo,
    faltantes,
    precioLocal: p,
    gananciaLocal: p - costo,
    margenLocal: p > 0 ? (p - costo) / p : null,
    precioRappi: r.precio,
    comisionRappi: r.comision,
    recibeRappi: r.recibe,
    gananciaRappi: r.recibe - costo
  }
}
