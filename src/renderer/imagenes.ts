import logo from './assets/logo.png'
import res from './assets/productos/res.jpg'
import pechuga from './assets/productos/pechuga.jpg'
import chunchulla from './assets/productos/chunchulla.jpg'
import mixto from './assets/productos/mixto.jpg'
import chorizo from './assets/productos/chorizo.jpg'

export const LOGO_PREDETERMINADO = logo

const PREDETERMINADAS: Record<string, string> = { res, pechuga, chunchulla, mixto, chorizo }

/** Ruta de la foto de un producto, o null si no tiene. */
export function srcImagen(imagen: string | null | undefined): string | null {
  if (!imagen) return null
  if (imagen.startsWith('predeterminada:')) return PREDETERMINADAS[imagen.slice('predeterminada:'.length)] ?? null
  return imagen
}
