import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { crearBibliotecaFuentes, cssFamilia, elegirVariante } from '../src/utils/biblioteca.js'

const variante = (id, familia, peso = 400, estilo = 'normal') =>
  ({ id, fuente_id: id, familia, peso, estilo, variante: 'Regular', formato: 'ttf' })
const CATALOGO = [variante(1, 'Uno'), variante(2, 'Uno', 700), variante(3, 'Rota')]
let pedidos
let fallar

beforeEach(() => {
  pedidos = []
  fallar = false
  const caras = new Set()
  globalThis.document = { fonts: caras }
  globalThis.FontFace = class {
    constructor(familia, datos, descriptores) { Object.assign(this, { familia, datos, ...descriptores }) }
    async load() { if (this.familia === 'Rota') throw new Error('OTS') }
  }
  globalThis.fetch = async (url, init) => {
    pedidos.push({ url, init })
    if (fallar) return new Response(JSON.stringify({ success: false, message: 'Acceso denegado' }), { status: 403 })
    if (url.endsWith('/archivo')) return new Response('datos')
    const familias = new URL(url, 'http://x').searchParams.getAll('familia')
    return Response.json({ status: true, data: CATALOGO.filter((v) => familias.includes(v.familia)) })
  }
})
const crear = () => crearBibliotecaFuentes({ apiBase: '/api/fuentes/', obtenerHeaders: () => ({ Authorization: 'Bearer x' }) })

test('cssFamilia escapa y elegirVariante busca la más parecida', () => {
  assert.equal(cssFamilia('A"; color: red \\'), '"A\\"; color: red \\\\"')
  const v = [variante(1, 'A', 300), variante(2, 'A', 700), variante(3, 'A', 400, 'italic')]
  assert.equal(elegirVariante(v).id, 1)
  assert.equal(elegirVariante(v, { peso: 900 }).id, 2)
  assert.equal(elegirVariante(v, { peso: 900, estilo: 'italic' }).id, 3)
  assert.equal(elegirVariante([]), null)
})

test('cargar: una sola bajada, con cabeceras de sesión, y forma que esperan los editores', async () => {
  const b = crear()
  const [f] = await Promise.all([b.cargar(CATALOGO[0]), b.cargar(CATALOGO[0])])
  assert.equal(pedidos.length, 1)
  assert.equal(pedidos[0].url, '/api/fuentes/variantes/1/archivo')
  assert.equal(pedidos[0].init.headers.Authorization, 'Bearer x')
  assert.deepEqual([f.familia, f.peso, f.estilo], ['Uno', 400, 'normal'])
  assert.match(f.url, /^blob:/)
  assert.equal(document.fonts.size, 1)
  b.liberar()
  assert.equal(document.fonts.size, 0)
})

test('cargar: un fallo se puede reintentar', async () => {
  const b = crear()
  fallar = true
  await assert.rejects(b.cargar(CATALOGO[0]), { http: 403, message: 'Acceso denegado' })
  fallar = false
  await b.cargar(CATALOGO[0])
})

test('cargar: descarta muestras viejas y conserva las elegidas', async () => {
  const b = crear()
  await b.cargar(variante(1000, 'Elegida'))
  for (let i = 0; i < 160; i += 1) await b.cargar(variante(i, `F${i}`), { retener: false })
  assert.equal(document.fonts.size, 151)
  assert.ok([...document.fonts].some((c) => c.familia === 'Elegida'))
})

test('resolver: carga lo que usa un documento e informa lo que falta', async () => {
  const { fuentes, faltantes } = await crear().resolver([
    { familia: 'Uno', peso: 700, estilo: 'normal' }, { familia: 'Inexistente' }, { familia: 'Rota' },
  ])
  assert.deepEqual(fuentes.map((f) => f.id), [2])
  assert.deepEqual(faltantes.map((f) => f.familia).sort(), ['Inexistente', 'Rota'])
})
