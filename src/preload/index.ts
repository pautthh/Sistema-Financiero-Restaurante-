import { contextBridge, ipcRenderer } from 'electron'

const grupos: Record<string, string[]> = {
  sesion: ['estado', 'abrir', 'crear'],
  config: ['obtener', 'guardar'],
  insumos: ['listar', 'guardar'],
  compras: ['registrar', 'listar'],
  productos: ['listar', 'guardar', 'archivar', 'costeo'],
  caja: ['turnoAbierto', 'abrir', 'cerrar'],
  ventas: ['registrar', 'delDia', 'anular'],
  gastos: ['registrar', 'listar', 'eliminar'],
  resumen: ['periodo'],
  respaldo: ['crear']
}

const api: Record<string, Record<string, (...a: unknown[]) => Promise<unknown>>> = {}
for (const [g, acciones] of Object.entries(grupos)) {
  api[g] = {}
  for (const a of acciones) api[g][a] = (...args: unknown[]) => ipcRenderer.invoke(`${g}:${a}`, ...args)
}

contextBridge.exposeInMainWorld('api', api)
