import type { DB } from './schema'

// Datos con los que arranca el sistema la primera vez, para no tener que escribirlos.
// Se guardan en la base de datos y desde ahí se editan; el programa no los vuelve a usar.

const INSUMOS = [
  { nombre: 'Carne de res', unidad: 'g', presentacion: 'kilo', precio: 28000, cantidad: 1000 },
  { nombre: 'Pechuga', unidad: 'g', presentacion: 'kilo', precio: 13500, cantidad: 1000 },
  { nombre: 'Cerdo', unidad: 'g', presentacion: 'kilo', precio: 15000, cantidad: 1000 },
  { nombre: 'Chunchulla', unidad: 'g', presentacion: 'kilo', precio: null, cantidad: 1000 },
  { nombre: 'Chorizo', unidad: 'unidad', presentacion: 'unidad', precio: 2900, cantidad: 1 },
  { nombre: 'Palo', unidad: 'unidad', presentacion: 'paquete', precio: 6000, cantidad: null }
] as const

const PRODUCTOS: { nombre: string; precio: number; imagen: string | null; receta: [string, number][] }[] = [
  { nombre: 'Pincho de res', precio: 8000, imagen: 'predeterminada:res', receta: [['Carne de res', 105], ['Palo', 1]] },
  { nombre: 'Pincho de pechuga', precio: 8000, imagen: 'predeterminada:pechuga', receta: [['Pechuga', 115], ['Palo', 1]] },
  { nombre: 'Pincho de cerdo', precio: 8000, imagen: null, receta: [['Cerdo', 115], ['Palo', 1]] },
  { nombre: 'Pincho de chunchulla', precio: 8000, imagen: 'predeterminada:chunchulla', receta: [['Chunchulla', 115], ['Palo', 1]] },
  { nombre: 'Mixto de res y pechuga', precio: 8000, imagen: 'predeterminada:mixto', receta: [['Carne de res', 55], ['Pechuga', 60], ['Palo', 1]] },
  {
    nombre: 'Mixto de res, pechuga y chorizo',
    precio: 10000,
    imagen: 'predeterminada:mixto',
    receta: [['Carne de res', 40], ['Pechuga', 40], ['Chorizo', 1 / 3], ['Palo', 1]]
  },
  { nombre: 'Chorizo', precio: 8000, imagen: 'predeterminada:chorizo', receta: [['Chorizo', 1], ['Palo', 1]] }
]

const CONFIG: Record<string, string> = {
  nombre_restaurante: 'Solo Pinchos de Casa',
  rappi_recargo_pct: '30',
  rappi_comision_pct: '30'
}

export function cargarDatosIniciales(db: DB) {
  // Se mira productos y no insumos: la migración 4 ya crea los insumos de los acompañantes.
  const yaHay = db.prepare('SELECT count(*) AS n FROM productos').get() as { n: number }
  if (yaHay.n > 0) return

  db.transaction(() => {
    const insConfig = db.prepare('INSERT OR IGNORE INTO config (clave, valor) VALUES (?, ?)')
    for (const [k, v] of Object.entries(CONFIG)) insConfig.run(k, v)

    const insInsumo = db.prepare(
      'INSERT INTO insumos (nombre, unidad, presentacion, precio_compra, cantidad_por_compra) VALUES (?, ?, ?, ?, ?)'
    )
    const ids = new Map<string, number>()
    for (const i of INSUMOS) {
      const r = insInsumo.run(i.nombre, i.unidad, i.presentacion, i.precio, i.cantidad)
      ids.set(i.nombre, Number(r.lastInsertRowid))
    }

    const insProducto = db.prepare('INSERT INTO productos (nombre, precio_local, imagen) VALUES (?, ?, ?)')
    const insReceta = db.prepare('INSERT INTO recetas (producto_id, insumo_id, cantidad) VALUES (?, ?, ?)')
    for (const p of PRODUCTOS) {
      const pid = Number(insProducto.run(p.nombre, p.precio, p.imagen).lastInsertRowid)
      for (const [insumo, cantidad] of p.receta) insReceta.run(pid, ids.get(insumo), cantidad)
    }
  })()
}
