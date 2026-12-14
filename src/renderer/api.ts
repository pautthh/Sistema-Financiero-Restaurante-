import type { Api } from '../shared/tipos'

declare global {
  interface Window { api: Api }
}

export const api = window.api

const formato = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 })
export const pesos = (n: number | null | undefined) => (n == null ? '—' : formato.format(n))
export const pct = (n: number | null | undefined) => (n == null ? '—' : `${Math.round(n * 100)}%`)
export const hoyISO = () => {
  const d = new Date()
  const p = (x: number) => String(x).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}
/** Convierte lo que se escribe ("8.000", "8000") en número; vacío = null. */
export function leerNumero(texto: string): number | null {
  const limpio = texto.replace(/\$/g, '').replace(/\s/g, '').replace(/\./g, '').replace(',', '.')
  if (limpio === '') return null
  const n = Number(limpio)
  return Number.isFinite(n) ? n : null
}
export const mensajeError = (e: unknown) => String((e as Error)?.message ?? e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
/** Para cantidades con decimales (gramos, 1/3 de chorizo): acepta punto o coma y fracciones "1/3". */
export function leerDecimal(texto: string): number | null {
  const t = texto.trim().replace(',', '.')
  if (t === '') return null
  const frac = t.match(/^(\d+)\s*\/\s*(\d+)$/)
  if (frac) return Number(frac[2]) ? Number(frac[1]) / Number(frac[2]) : null
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}
