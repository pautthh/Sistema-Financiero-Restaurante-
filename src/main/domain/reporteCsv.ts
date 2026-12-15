import type { FilaGrupoReporte, Reporte } from '../../shared/tipos'

// Archivo CSV para abrir en Excel en español: separador punto y coma y marca BOM para las tildes.

function celda(v: string | number): string {
  const t = String(v)
  return /[;"\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t
}

function linea(...valores: (string | number)[]) {
  return valores.map(celda).join(';')
}

function grupo(titulo: string, filas: FilaGrupoReporte[]) {
  return [
    '',
    titulo,
    linea('', 'Ventas (número)', 'Ventas ($)', 'Comisiones Rappi ($)', 'Costo insumos ($)', 'Ganancia bruta ($)'),
    ...filas.map((f) => linea(f.grupo, f.numeroVentas, f.ventas, f.comisiones, f.costo, f.ganancia))
  ]
}

export function reporteACsv(r: Reporte, nombreRestaurante: string): string {
  const s = r.resumen
  const lineas = [
    linea(`Reporte ${nombreRestaurante}`.trim()),
    linea('Desde', r.desde, 'Hasta', r.hasta),
    '',
    'Resumen',
    linea('Ventas local', s.ventasLocal),
    linea('Ventas Rappi', s.ventasRappi),
    linea('Comisiones Rappi', s.comisionesRappi),
    linea('Costo de insumos', s.costoInsumos),
    linea('Gastos', s.gastos),
    linea('Ganancia', s.ganancia),
    '',
    'Productos',
    linea('Producto', 'Unidades', 'Ventas ($)', 'Comisiones Rappi ($)', 'Costo insumos ($)', 'Ganancia ($)'),
    ...r.productos.map((p) => linea(p.nombre, p.unidades, p.ventas, p.comisiones, p.costo, p.ganancia)),
    ...grupo('Por canal', r.canales),
    ...grupo('Por forma de pago', r.formasPago),
    ...grupo('Por día', r.dias),
    ...grupo('Por hora', r.horas),
    '',
    'Gastos por categoría',
    ...r.gastos.map((g) => linea(g.categoria, g.monto)),
    '',
    'Acompañantes',
    ...r.acompanantes.map((a) => linea(a.nombre, a.unidades))
  ]
  return '﻿' + lineas.join('\r\n') + '\r\n'
}
