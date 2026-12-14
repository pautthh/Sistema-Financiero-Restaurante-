import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { crearRepositorio } from '../src/main/db/repositorio'
import type { DB } from '../src/main/db/schema'

describe('canales entre la ventana y el programa', () => {
  it('el preload expone exactamente las acciones del repositorio', () => {
    const repo = crearRepositorio({} as DB)
    const preload = readFileSync('src/preload/index.ts', 'utf8')
    for (const [grupo, acciones] of Object.entries(repo)) {
      const linea = preload.match(new RegExp(`${grupo}: \\[([^\\]]*)\\]`))
      expect(linea, grupo).not.toBeNull()
      const enPreload = linea![1].split(',').map((s) => s.trim().replace(/'/g, '')).sort()
      expect(enPreload, grupo).toEqual(Object.keys(acciones).sort())
    }
  })
})
