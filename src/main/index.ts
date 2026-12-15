import { app, BrowserWindow, dialog, ipcMain, nativeImage } from 'electron'
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { extname, join } from 'node:path'
import { reporteACsv } from './domain/reporteCsv'
import { abrirBase, type DB } from './db/schema'
import { cargarDatosIniciales } from './db/datosIniciales'
import { crearRepositorio, type Repositorio } from './db/repositorio'

const rutaBase = () => join(app.getPath('userData'), 'datos.db')
const carpetaRespaldosAuto = () => join(app.getPath('documents'), 'Respaldos Sistema Financiero')

// Carpeta fija de los datos, para que el programa instalado y "npm run dev" usen la misma base.
app.setPath('userData', process.env.SFR_CARPETA_DATOS || join(app.getPath('appData'), 'sistema-financiero-restaurante'))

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

  ipcMain.handle('config:elegirLogo', async () => {
    const r = await dialog.showOpenDialog({
      title: 'Elige el logo',
      properties: ['openFile'],
      filters: [{ name: 'Imágenes', extensions: ['png', 'jpg', 'jpeg', 'webp', 'svg'] }]
    })
    if (r.canceled || !r.filePaths[0]) return null
    const ruta = r.filePaths[0]
    if (statSync(ruta).size > 2 * 1024 * 1024) throw new Error('La imagen pesa más de 2 MB')
    const tipo = { '.png': 'png', '.jpg': 'jpeg', '.jpeg': 'jpeg', '.webp': 'webp', '.svg': 'svg+xml' }[extname(ruta).toLowerCase()]
    if (!tipo) throw new Error('Formato de imagen no admitido')
    const logo = `data:image/${tipo};base64,${readFileSync(ruta).toString('base64')}`
    return conRepo((repo) => repo.config.guardar({ logo }))
  })
  // Foto de un producto: se reduce a 480 px de ancho y se guarda como JPG dentro de la base.
  ipcMain.handle('productos:elegirImagen', async () => {
    const r = await dialog.showOpenDialog({
      title: 'Elige la foto del producto',
      properties: ['openFile'],
      filters: [{ name: 'Imágenes', extensions: ['png', 'jpg', 'jpeg', 'webp'] }]
    })
    if (r.canceled || !r.filePaths[0]) return null
    let img = nativeImage.createFromPath(r.filePaths[0])
    if (img.isEmpty()) throw new Error('No se pudo leer la imagen')
    if (img.getSize().width > 480) img = img.resize({ width: 480, quality: 'good' })
    return `data:image/jpeg;base64,${img.toJPEG(82).toString('base64')}`
  })
  ipcMain.handle('reportes:exportar', async (_e, desde: string, hasta: string) => {
    const r = await dialog.showSaveDialog({
      title: 'Guardar reporte para Excel',
      defaultPath: join(app.getPath('documents'), `reporte-${desde}-a-${hasta}.csv`),
      filters: [{ name: 'Excel (CSV)', extensions: ['csv'] }]
    })
    if (r.canceled || !r.filePath) return { ok: false, error: 'Cancelado' }
    try {
      const csv = conRepo((repo) => reporteACsv(repo.reportes.periodo(desde, hasta), repo.config.obtener().nombreRestaurante))
      writeFileSync(r.filePath, csv, 'utf8')
      return { ok: true, ruta: r.filePath }
    } catch (e) {
      return { ok: false, error: (e as Error).message }
    }
  })

  // Todas las demás funciones vienen del repositorio: canal "grupo:accion".
  const grupos = ['config', 'insumos', 'inventario', 'acompanantes', 'compras', 'productos', 'caja', 'ventas', 'gastos', 'resumen', 'reportes'] as const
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
    icon: join(__dirname, '../../build/icon.png'),
    title: 'Solo Pinchos de Casa',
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
