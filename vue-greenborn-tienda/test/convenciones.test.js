import { describe, expect, it } from 'vitest'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'

const src = resolve(process.cwd(), 'src')
const archivos = readdirSync(src, { recursive: true }).filter((f) => /\.(js|vue)$/.test(f)).map((f) => join(src, f))

/** Todo lo alcanzable desde una entrada; con `dinamicos: false`, solo por import estático. */
function alcanzables(entrada, { dinamicos }) {
  const patron = dinamicos
    ? /(?:from\s+|import\s*\(\s*|import\s+)'([^']+)'/g
    : /(?:from\s+|import\s+)'([^']+)'/g
  const vistos = new Set()
  const paquetes = new Set()
  const recorrer = (archivo) => {
    if (vistos.has(archivo)) return
    vistos.add(archivo)
    for (const [, destino] of readFileSync(archivo, 'utf8').matchAll(patron)) {
      if (!destino.startsWith('.')) paquetes.add(destino)
      else {
        const ruta = resolve(dirname(archivo), destino)
        expect(existsSync(ruta), `${relative(src, archivo)} importa ${destino}`).toBe(true)
        if (/\.(js|vue)$/.test(ruta)) recorrer(ruta)
      }
    }
  }
  recorrer(join(src, entrada))
  return { vistos: [...vistos].map((f) => relative(src, f)), paquetes: [...paquetes] }
}

const ENTRADAS_PUBLICAS = ['index.js', 'tienda/index.js']

describe('convenciones', () => {
  it('la tienda pública no alcanza el código del panel', () => {
    const soloPanel = /vue-greenborn-(crud|tree-view|dashboard-cards|line-chart)|vue-side-menu/
    for (const entrada of ENTRADAS_PUBLICAS) {
      const { vistos, paquetes } = alcanzables(entrada, { dinamicos: true })
      expect(vistos.filter((f) => f.startsWith('admin'))).toEqual([])
      expect(paquetes.filter((p) => soloPanel.test(p))).toEqual([])
    }
  })

  it('la tienda pública solo carga vue-table-editor de forma diferida', () => {
    for (const entrada of ENTRADAS_PUBLICAS) {
      const { paquetes } = alcanzables(entrada, { dinamicos: false })
      expect(paquetes.filter((p) => p.includes('vue-table-editor'))).toEqual([])
    }
  })

  it('todo TableEditor activa escapar-html', () => {
    const sinEscape = archivos.filter((f) => {
      const etiquetas = readFileSync(f, 'utf8').match(/<TableEditor\b(?:"[^"]*"|'[^']*'|[^'">])*>/g)
      return etiquetas !== null && etiquetas.some((e) => !/\sescapar-html(?=[\s/>])/.test(e))
    })
    expect(sinEscape.map((f) => relative(src, f))).toEqual([])
  })

  it.each([
    ['alert()', /(?<![\w.])(window\.)?alert\s*\(/],
    ['v-html', /v-html/],
    ['|| como valor por defecto', /\|\|\s*(['"`[{]|\d|null\b)/],
    ['catch vacío', /catch\s*(\([^)]*\))?\s*\{\s*\}/],
    ['TypeScript', /lang="ts"/],
  ])('sin %s', (_nombre, patron) => {
    expect(archivos.filter((f) => patron.test(readFileSync(f, 'utf8'))).map((f) => relative(src, f))).toEqual([])
  })
})
