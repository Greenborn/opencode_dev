// Render en servidor del componente con Vite (ya presente): cubre la plantilla de la barra sin DOM.
// Los eventos (clic, teclado, foco) no se prueban aquí.
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'

let vite
let GbFileExplorer
before(async () => {
  vite = await createServer({
    root: fileURLToPath(new URL('..', import.meta.url)),
    appType: 'custom',
    logLevel: 'error',
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
  })
  GbFileExplorer = (await vite.ssrLoadModule('/src/components/GbFileExplorer.vue')).default
})
after(() => vite?.close())

const render = (props, slots) => renderToString(createSSRApp({ render: () => h(GbFileExplorer, { mostrarArbol: false, ...props }, slots) }))
const boton = (html, clase) => html.match(new RegExp(`<button[^>]*${clase}[^>]*>`))?.[0]

test('sin botones ni slot `acciones` no se dibuja el contenedor', async () => {
  assert.doesNotMatch(await render({}), /gb-fe__acciones/)
  assert.doesNotMatch(await render({ botones: [{ id: 'a', visible: false }] }), /gb-fe__acciones/)
})

test('dibuja atributos y estados de los botones', async () => {
  const html = await render({
    botones: [
      { id: 'icono', icono: '+', titulo: 'Crear', clase: 'c-icono', ayuda: 'h1', deshabilitado: ({ seleccionado }) => !seleccionado },
      { separador: true },
      { id: 'texto', texto: 'Alternar', clase: 'c-texto', peligro: true, presionado: ({ carpetaActual }) => carpetaActual === null },
    ],
  })
  const icono = boton(html, 'c-icono')
  assert.match(icono, /title="Crear"/)
  assert.match(icono, /aria-label="Crear"/)
  assert.match(icono, /data-help="h1"/)
  assert.match(icono, / disabled/)
  assert.doesNotMatch(icono, /aria-pressed/)
  const texto = boton(html, 'c-texto')
  assert.match(texto, /gb-fe__boton--peligro/)
  assert.match(texto, /aria-pressed="true"/)
  assert.doesNotMatch(texto, /aria-label| disabled/)
  assert.equal(html.match(/gb-fe__barra-sep/g).length, 1)
  assert.match(html, /<span>Alternar<\/span>/)
})

test('el slot `acciones` va después de los botones propios', async () => {
  const html = await render({ botones: [{ id: 'a', texto: 'Propio' }] }, { acciones: () => h('i', 'del-slot') })
  assert.ok(html.indexOf('Propio') > 0 && html.indexOf('Propio') < html.indexOf('del-slot'))
})
