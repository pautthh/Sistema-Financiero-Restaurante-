import { contextBridge, ipcRenderer } from 'electron'

const grupos: Record<string, string[]> = {
  sesion: ['estado', 'abrir', 'crear'],
  config: ['obtener', 'guardar', 'elegirLogo'],
  insumos: ['listar', 'guardar'],
  inventario: ['contar', 'merma', 'movimientos', 'pinchos', 'contarPinchos', 'mermaPincho', 'movimientosPinchos'],
  acompanantes: ['listar', 'guardar', 'archivar'],
  compras: ['registrar', 'listar'],
  productos: ['listar', 'guardar', 'archivar', 'costeo', 'elegirImagen'],
  caja: ['turnoAbierto', 'abrir', 'cerrar'],
  ventas: ['registrar', 'delDia', 'anular'],
  gastos: ['registrar', 'listar', 'eliminar'],
  resumen: ['periodo'],
  reportes: ['periodo', 'exportar'],
  respaldo: ['crear']
}

const api: Record<string, Record<string, (...a: unknown[]) => Promise<unknown>>> = {}
for (const [g, acciones] of Object.entries(grupos)) {
  api[g] = {}
  for (const a of acciones) api[g][a] = (...args: unknown[]) => ipcRenderer.invoke(`${g}:${a}`, ...args)
}

contextBridge.exposeInMainWorld('api', api)
