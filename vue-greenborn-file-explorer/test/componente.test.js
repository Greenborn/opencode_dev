// Regresiones de interacción sobre el componente compilado, en jsdom.
// En la mayoría GbTreeView se reemplaza por un doble que registra lo que el explorador le pide;
// las últimas pruebas usan el árbol real.
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { rm } from 'node:fs/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { JSDOM } from 'jsdom'

const raiz = fileURLToPath(new URL('..', import.meta.url))
const salida = `${raiz}node_modules/.test-componente`
let GbFileExplorerConArbol
const llamadas = []
let vue
let GbFileExplorer

before(async () => {
  const { window } = new JSDOM('<!doctype html><body></body>', { pretendToBeVisual: true })
  for (const k of ['window', 'document', 'Node', 'Element', 'HTMLElement', 'SVGElement', 'MutationObserver']) globalThis[k] = window[k] ?? window
  globalThis.__llamadasArbol = llamadas
  // Vite y el plugin cargan `vue`, que toma `document` al importarse: van después de jsdom.
  const { build } = await import('vite')
  const { default: vue3 } = await import('@vitejs/plugin-vue')
  const doble = '\0arbol-doble'
  const compilar = (nombre, conDoble) => build({
    root: raiz,
    logLevel: 'error',
    configFile: false,
    plugins: [vue3(), conDoble && {
      name: 'arbol-doble',
      enforce: 'pre',
      resolveId: (id) => (id.startsWith('@greenborn/vue-greenborn-tree-view') ? (id.endsWith('.css') ? `${doble}.css` : doble) : null),
      load(id) {
        if (id === `${doble}.css`) return ''
        if (id !== doble) return null
        return `import { h } from 'vue'
          export const GbTreeView = {
            props: ['cargarNodos', 'idSeleccionado', 'textoCargando', 'textoVacio'],
            setup(props, { expose }) {
              expose({
                refrescar: () => globalThis.__llamadasArbol.push(['refrescar']),
                expandir: (ids) => globalThis.__llamadasArbol.push(['expandir', ids]),
              })
              globalThis.__llamadasArbol.push(['montar'])
              return () => h('div', { 'data-seleccionado': String(props.idSeleccionado), 'data-vacio': props.textoVacio })
            },
          }`
      },
    }],
    build: {
      outDir: `${salida}/${nombre}`, sourcemap: false, minify: false,
      lib: { formats: ['es'], entry: `${raiz}src/index.js`, fileName: () => 'fe.mjs' },
      rollupOptions: { external: conDoble ? ['vue'] : ['vue', '@greenborn/vue-greenborn-tree-view'] },
    },
  })
  await compilar('doble', true)
  await compilar('real', false)
  vue = await import('vue')
  const cargar = async (nombre) => (await import(pathToFileURL(`${salida}/${nombre}/fe.mjs`).href)).GbFileExplorer
  GbFileExplorer = await cargar('doble')
  GbFileExplorerConArbol = await cargar('real')
})
after(() => rm(salida, { recursive: true, force: true }))

const CARPETAS = [
  { id: 1, padre_id: null, nombre: 'Uno' },
  { id: 2, padre_id: 1, nombre: 'Dos' },
  { id: 3, padre_id: 2, nombre: 'Tres' },
]
const ARCHIVOS = [{ id: 9, nombre: 'a.txt' }]
const pausa = () => new Promise((r) => setTimeout(r, 10))

// `datos` es reactivo: cambiarlo equivale a que el consumidor actualice las props.
async function montar(t, iniciales = {}, componente = GbFileExplorer) {
  llamadas.length = 0
  const datos = vue.reactive({ carpetas: CARPETAS, archivos: ARCHIVOS, carpetaActual: null, ...iniciales })
  const eventos = []
  const anotar = (nombre) => (...args) => eventos.push([nombre, ...args])
  const destino = document.body.appendChild(document.createElement('div'))
  const app = vue.createApp({
    render: () => vue.h(componente, {
      ...datos,
      onNavegar: (id) => { eventos.push(['navegar', id]); datos.carpetaActual = id },
      onSeleccionar: anotar('seleccionar'), onAbrir: anotar('abrir'), onAccion: anotar('accion'), 'onUpdate:orden': anotar('orden'),
    }),
  })
  app.mount(destino)
  t.after(() => { app.unmount(); destino.remove() })
  await pausa()
  const $ = (s) => destino.querySelector(s)
  const $$ = (s) => [...destino.querySelectorAll(s)]
  const nombres = () => $$('[data-clave]').map((e) => e.textContent.trim())
  return { datos, eventos, $, $$, nombres, grilla: $('.gb-fe__grilla') }
}
const tecla = async (el, key) => {
  const e = new window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
  el.dispatchEvent(e)
  await pausa()
  return e
}
const clic = async (el, tipo = 'click') => {
  el.dispatchEvent(new window.MouseEvent(tipo, { bubbles: true, cancelable: true }))
  await pausa()
}

test('con una carpeta inexistente, «Inicio» y «Subir» vuelven a la raíz', async (t) => {
  for (const selector of ['.gb-fe__subir', '.gb-fe__miga']) {
    const { $, eventos } = await montar(t, { carpetaActual: 99 })
    assert.equal($(selector).disabled, false)
    await clic($(selector))
    assert.deepEqual(eventos.at(-1), ['navegar', null])
  }
})

test('Enter entra a la carpeta y Backspace sale, sin perder el foco (también en carpeta vacía)', async (t) => {
  const { datos, grilla, $, nombres } = await montar(t, { archivos: [], carpetaActual: 2 })
  $('[data-clave="carpeta-3"]').focus()
  await tecla(document.activeElement, 'Enter')
  assert.equal(datos.carpetaActual, 3)
  assert.equal(nombres().length, 0)
  assert.equal(grilla.tabIndex, 0)
  assert.equal(document.activeElement, grilla)
  await tecla(grilla, 'Backspace')
  assert.equal(datos.carpetaActual, 2)
  assert.equal(document.activeElement, $('[data-clave="carpeta-3"]'))
})

test('el foco pasa al primer elemento aunque el contenido llegue después', async (t) => {
  const { datos, grilla, $ } = await montar(t, { archivos: [], carpetaActual: 2 })
  $('[data-clave="carpeta-3"]').focus()
  await tecla(document.activeElement, 'Enter')
  datos.archivos = ARCHIVOS
  await pausa()
  assert.equal(document.activeElement, $('[data-clave="archivo-9"]'))
  assert.ok(grilla.contains(document.activeElement))
})

test('Enter sobre un encabezado no abre el elemento seleccionado', async (t) => {
  const { $, eventos } = await montar(t, { vista: 'lista', carpetas: [] })
  await clic($('[data-clave="archivo-9"]'))
  const e = await tecla($('.gb-fe__th'), 'Enter')
  assert.equal(e.defaultPrevented, false)
  assert.ok(!eventos.some(([n]) => n === 'abrir'))
})

test('ARIA: aria-sort en la columna, listbox con nombre y sin encabezados', async (t) => {
  const { $, $$ } = await montar(t, { vista: 'lista' })
  assert.equal($('[role="columnheader"]').getAttribute('aria-sort'), 'ascending')
  assert.equal($('.gb-fe__th').hasAttribute('aria-sort'), false)
  assert.equal($$('[role="listbox"]').length, 1)
  assert.ok($('[role="listbox"]').getAttribute('aria-label'))
  assert.equal($('[role="listbox"] .gb-fe__fila--cabecera'), null)
})

test('el árbol no se remonta al cambiar las carpetas y sigue a carpetaActual', async (t) => {
  const { datos, $ } = await montar(t, { carpetaActual: 3 })
  assert.deepEqual(llamadas, [['montar'], ['expandir', [1, 2]]])
  llamadas.length = 0
  datos.carpetas = [...CARPETAS, { id: 4, padre_id: null, nombre: 'Cuatro' }]
  await pausa()
  assert.deepEqual(llamadas, [['refrescar']])
  assert.equal($('[data-seleccionado]').dataset.seleccionado, '3')
  datos.carpetaActual = null
  await pausa()
  assert.equal($('[data-seleccionado]').dataset.seleccionado, 'null')
})

test('los ids se comparan como texto', async (t) => {
  const { nombres, $, $$ } = await montar(t, { carpetaActual: '1', archivos: [] })
  assert.equal(nombres().length, 1)
  assert.deepEqual($$('.gb-fe__miga').map((e) => e.textContent), ['Inicio', 'Uno'])
  assert.equal($('[data-seleccionado]').dataset.seleccionado, '1')
})

test('otra referencia con el mismo contenido conserva selección y menú', async (t) => {
  const acciones = [{ id: 'ver', texto: 'Ver' }]
  const { datos, eventos, $ } = await montar(t, { menuContextual: acciones })
  await clic($('[data-clave="archivo-9"]'), 'contextmenu')
  const nuevos = ARCHIVOS.map((a) => ({ ...a }))
  datos.archivos = nuevos
  datos.carpetas = [...CARPETAS]
  await pausa()
  assert.ok($('[role="menu"]'))
  assert.equal($('[data-clave="archivo-9"]').getAttribute('aria-selected'), 'true')
  await clic($('[role="menuitem"]'))
  assert.equal(vue.toRaw(eventos.at(-1)[1].item.dato), nuevos[0])
  datos.archivos = [{ id: 9, nombre: 'otro.txt' }]
  await pausa()
  assert.equal($('[data-clave="archivo-9"]').getAttribute('aria-selected'), 'false')
})

test('tras cerrar un menú abierto con ratón o táctil el foco vuelve al elemento', async (t) => {
  const { $ } = await montar(t, { menuContextual: [{ id: 'ver', texto: 'Ver' }] })
  const item = $('[data-clave="archivo-9"]')
  await clic(item, 'contextmenu')
  await tecla($('[role="menu"]'), 'Escape')
  assert.equal(document.activeElement, item)
  item.blur()
  const pulsar = new window.MouseEvent('pointerdown', { bubbles: true })
  Object.defineProperty(pulsar, 'pointerType', { value: 'touch' })
  item.dispatchEvent(pulsar)
  await new Promise((r) => setTimeout(r, 600))
  await clic($('[role="menuitem"]'))
  assert.equal(document.activeElement, item)
})

test('los textos se pueden configurar', async (t) => {
  const { datos, $ } = await montar(t, { archivos: [], carpetas: [], textoBuscar: 'Find', textoSinResultados: 'Nada', textoCargando: 'Loading', textoArbolVacio: 'Empty' })
  assert.equal($('.gb-fe__buscar').placeholder, 'Find')
  assert.equal($('.gb-fe__buscar').getAttribute('aria-label'), 'Find')
  assert.equal($('[data-vacio]').dataset.vacio, 'Empty')
  $('.gb-fe__buscar').value = 'zz'
  $('.gb-fe__buscar').dispatchEvent(new window.Event('input'))
  await pausa()
  assert.equal($('.gb-fe__aviso').textContent, 'Nada')
  datos.cargando = true
  await pausa()
  assert.equal($('.gb-fe__aviso').textContent, 'Loading')
})

const filas = ($$) => $$('[role="treeitem"] > .gb-tree-view__fila').map((e) => e.textContent.trim())
const seleccionadas = ($$) => $$('[role="treeitem"][aria-selected="true"] > .gb-tree-view__fila').map((e) => e.textContent.trim())

test('árbol real: se expande hasta la carpeta, la resalta y no colapsa al cambiar las carpetas', async (t) => {
  const { datos, $$ } = await montar(t, { carpetaActual: 3 }, GbFileExplorerConArbol)
  assert.deepEqual(filas($$), ['Uno', 'Dos', 'Tres'])
  assert.deepEqual(seleccionadas($$), ['Tres'])
  datos.carpetas = [...CARPETAS.map((c) => (c.id === 2 ? { ...c, nombre: 'Dos bis' } : c)), { id: 4, padre_id: null, nombre: 'Cuatro' }]
  await pausa()
  assert.deepEqual(filas($$), ['Uno', 'Dos bis', 'Tres', 'Cuatro'])
  datos.carpetaActual = null
  await pausa()
  assert.deepEqual(seleccionadas($$), [])
})

test('árbol real: Shift+F10 sobre el nodo enfocado abre su menú y devuelve el foco', async (t) => {
  const { $, $$, eventos } = await montar(t, { carpetaActual: 2, menuContextual: [{ id: 'ver', texto: 'Ver' }] }, GbFileExplorerConArbol)
  const nodo = $$('[role="treeitem"]')[1]
  nodo.focus()
  // El navegador convierte Shift+F10 y la tecla Menú en `contextmenu` sobre el elemento enfocado.
  await clic(nodo, 'contextmenu')
  await clic($('[role="menuitem"]'))
  assert.equal(eventos.at(-1)[1].item.nombre, 'Dos')
  assert.equal(document.activeElement, nodo)
})
