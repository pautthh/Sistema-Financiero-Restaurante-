import { app, BrowserWindow, dialog, ipcMain } from 'electron'
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { abrirBase, type DB } from './db/schema'
import { cargarDatosIniciales } from './db/datosIniciales'
import { crearRepositorio, type Repositorio } from './db/repositorio'

const rutaBase = () => join(app.getPath('userData'), 'datos.db')
const carpetaRespaldosAuto = () => join(app.getPath('documents'), 'Respaldos Sistema Financiero')

if (process.env.SFR_CARPETA_DATOS) app.setPath('userData', process.env.SFR_CARPETA_DATOS)

let db: DB | null = null
let repo: Repositorio | null = null

function abrir(clave: string) {
  db = abrirBase(rutaBase(), clave)
  cargarDatosIniciales(db)
  repo = crearRepositorio(db)
}

function marcaDeTiempo() {
  return new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19)
}

/** Copia el archivo cifrado de la base. La copia solo se abre con la misma contraseña. */
function respaldarEn(carpeta: string): string {
  if (!db) throw new Error('La base no está abierta')
  db.pragma('wal_checkpoint(TRUNCATE)')
  mkdirSync(carpeta, { recursive: true })
  const destino = join(carpeta, `respaldo-${marcaDeTiempo()}.db`)
  copyFileSync(rutaBase(), destino)
  return destino
}

function respaldoAutomatico() {
  try {
    const carpeta = carpetaRespaldosAuto()
    respaldarEn(carpeta)
    const viejos = readdirSync(carpeta).filter((f) => f.startsWith('respaldo-')).sort()
    for (const f of viejos.slice(0, Math.max(0, viejos.length - 30))) rmSync(join(carpeta, f))
  } catch (e) {
    console.error('No se pudo hacer el respaldo automático', e)
  }
}

function conRepo<T>(fn: (r: Repositorio) => T): T {
  if (!repo) throw new Error('Primero hay que entrar con la contraseña')
  return fn(repo)
}

function registrarIpc() {
  ipcMain.handle('sesion:estado', () => ({ existeBase: existsSync(rutaBase()), abierta: repo != null }))
  ipcMain.handle('sesion:crear', (_e, clave: string) => {
    if (existsSync(rutaBase())) return { ok: false, error: 'Ya existe una base de datos' }
    if (!clave || clave.length < 6) return { ok: false, error: 'La contraseña debe tener al menos 6 caracteres' }
    abrir(clave)
    return { ok: true }
  })
  ipcMain.handle('sesion:abrir', (_e, clave: string) => {
    try {
      abrir(clave)
      return { ok: true }
    } catch (e) {
      return { ok: false, error: (e as Error).message === 'CLAVE_INCORRECTA' ? 'Contraseña incorrecta' : String(e) }
    }
  })
  ipcMain.handle('respaldo:crear', async () => {
    const r = await dialog.showOpenDialog({ title: 'Elige dónde guardar el respaldo', properties: ['openDirectory', 'createDirectory'] })
    if (r.canceled || !r.filePaths[0]) return { ok: false, error: 'Cancelado' }
    try {
      return { ok: true, ruta: respaldarEn(r.filePaths[0]) }
    } catch (e) {
      return { ok: false, error: (e as Error).message }
    }
  })

  // Todas las demás funciones vienen del repositorio: canal "grupo:accion".
  const grupos = ['config', 'insumos', 'compras', 'productos', 'caja', 'ventas', 'gastos', 'resumen'] as const
  for (const g of grupos) {
    const acciones = Object.keys(crearRepositorioVacio()[g])
    for (const a of acciones) {
      ipcMain.handle(`${g}:${a}`, (_e, ...args: unknown[]) =>
        conRepo((r) => (r[g] as Record<string, (...x: unknown[]) => unknown>)[a](...args))
      )
    }
  }
}

// Solo para conocer los nombres de las acciones sin abrir la base.
function crearRepositorioVacio() {
  return crearRepositorio({} as DB)
}

function crearVentana() {
  const win = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    title: 'Sistema Financiero',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })
  if (process.env.ELECTRON_RENDERER_URL) win.loadURL(process.env.ELECTRON_RENDERER_URL)
  else win.loadFile(join(__dirname, '../renderer/index.html'))
}

app.whenReady().then(() => {
  registrarIpc()
  crearVentana()
})

app.on('before-quit', () => {
  if (db) {
    respaldoAutomatico()
    db.close()
    db = null
  }
})

app.on('window-all-closed', () => app.quit())
