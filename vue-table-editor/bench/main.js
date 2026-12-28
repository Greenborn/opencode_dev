// Escenarios del benchmark. Se ejecutan en Chromium; run.mjs compila, sirve y recoge el resultado.
import { createApp, h, nextTick } from 'vue'
import TableEditor from '../src/components/TableEditor.vue'
import '../src/styles/table-editor.css'

const COLS = 12
const campos = Array.from({ length: COLS }, (_, i) => `c${i}`)
const fieldsDef = campos.map((f) => ({ field: f, headerName: f.toUpperCase() }))

// Datos deterministas y desordenados. c1 es numérica; el resto, texto que empieza con "alfa".
const filas = (n) => Array.from({ length: n }, (_, i) => {
  const k = (i * 7919) % n
  const row = { id: i + 1 }
  campos.forEach((f, c) => { row[f] = c === 1 ? k : `alfa ${String(k).padStart(5, '0')} ${c}` })
  return row
})

const prefs = { valor: () => null, guardarValores: async () => {} }
// Solo la última columna contiene estos textos: la búsqueda recorre las 12 columnas de cada fila.
const TERMINOS = [' 11', ' 1']
const config = (extra) => ({
  preferencesStore: prefs,
  selectionMode: 'multiple',
  scrollHeight: '600px',
  inlineEditing: { campos: Object.fromEntries(campos.map((f) => [f, {}])), debounce_ms: 0 },
  buttons: { rowActions: ['ver', 'editar', 'borrar'].map((key) => ({ key, icon: 'pencil' })) },
  ...extra,
})

const $ = (s) => document.querySelector(s)
const $$ = (s) => document.querySelectorAll(s)
// Un cuadro completo: el navegador pinta fuera de las mediciones.
const cuadro = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)))
// Deja terminar el render, los nextTick encadenados (medición de acciones) y las preferencias.
// Solo microtareas: con un setTimeout el navegador podría pintar y sumar ese layout al script.
const asentar = async () => { for (let i = 0; i < 10; i++) await nextTick() }

// El componente fuerza layout al leer scrollWidth (columna de acciones) y al enfocar el editor:
// ese tiempo se descuenta del script y se suma al layout.
let forzado = 0
const cronometrar = (f) => function (...args) {
  const t = performance.now()
  try { return f.apply(this, args) } finally { forzado += performance.now() - t }
}
const sw = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollWidth')
Object.defineProperty(Element.prototype, 'scrollWidth', { ...sw, get: cronometrar(sw.get) })
HTMLElement.prototype.focus = cronometrar(HTMLElement.prototype.focus)
const layout = () => { document.body.offsetHeight; $('.te-table')?.getBoundingClientRect() }

// [script, layout] en ms. Se fuerza layout antes para no cargarle trabajo pendiente a la acción.
async function medir(accion) {
  await cuadro()
  layout()
  forzado = 0
  const t0 = performance.now()
  accion()
  await asentar()
  const t1 = performance.now()
  const dentro = forzado
  layout()
  return [t1 - t0 - dentro, performance.now() - t1 + dentro]
}

async function montar(props) {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const app = createApp({ render: () => h(TableEditor, props) })
  const t = await medir(() => app.mount(host))
  return { t, cerrar: () => { app.unmount(); host.remove() } }
}
const mediana = (v) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)]
const resumen = (muestras) => ({
  script: mediana(muestras.map((m) => m[0])),
  layout: mediana(muestras.map((m) => m[1])),
})

const click = (el) => el.dispatchEvent(new MouseEvent('click', { bubbles: true }))
function escribir(el, valor) {
  el.value = valor
  el.dispatchEvent(new Event('input', { bubbles: true }))
}
const tecla = (el, key) => el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
const punto = (tipo, el, x) => el.dispatchEvent(new PointerEvent(tipo, { bubbles: true, button: 0, pointerId: 1, clientX: x }))

// El filtro se aplica al vencer el debounce (300 ms): se intercepta ese timer para medir solo su trabajo.
let vencimiento = null
const setTimeoutReal = window.setTimeout.bind(window)
window.setTimeout = (fn, ms, ...args) => {
  if (ms !== 300) return setTimeoutReal(fn, ms, ...args)
  vencimiento = fn
  return setTimeoutReal(() => {}, 0)
}

async function aplicarFiltro(reps) {
  const muestras = []
  for (let i = 0; i <= reps; i++) {
    vencimiento = null
    escribir($('.te-search-input'), TERMINOS[i % 2])
    await asentar()
    if (!vencimiento) throw new Error('No se capturó el timer del filtro')
    const m = await medir(vencimiento)
    if (i) muestras.push(m)
  }
  return resumen(muestras)
}

async function repetir(reps, accion, despues) {
  const muestras = []
  // La primera pasada calienta el JIT y se descarta.
  for (let i = 0; i <= reps; i++) {
    const m = await medir(() => accion(i))
    if (i) muestras.push(m)
    if (despues) { despues(i); await asentar() }
  }
  return resumen(muestras)
}

// Todas las filas renderizadas (pageSize = n).
async function todasVisibles(n, reps) {
  const res = {}
  const props = () => ({ data: { rows: filas(n), fields_def: fieldsDef }, config: config({ pageSize: n }) })
  const montajes = []
  for (let i = 0; i <= reps; i++) {
    const { t, cerrar } = await montar(props())
    if (i) montajes.push(t)
    cerrar()
    await cuadro()
  }
  res['Montaje'] = resumen(montajes)

  const { cerrar } = await montar(props())
  await asentar()
  res.elementos = $$('.te-wrapper *').length
  const fila = (i) => $$('tbody tr.te-tr')[i]
  res['Seleccionar fila'] = await repetir(reps, () => click(fila(1).children[3]))
  res['Marcar todo'] = await repetir(reps, () => $('thead .te-checkbox').click(), () => $('thead .te-checkbox').click())
  res['Abrir edición inline'] = await repetir(reps,
    () => fila(2).querySelector('.te-inline-edit-btn').click(),
    () => tecla($('.te-editing-input'), 'Escape'))
  fila(2).querySelector('.te-inline-edit-btn').click()
  await asentar()
  res['Tecla en la edición inline'] = await repetir(reps, (i) => escribir($('.te-editing-input'), `x${i}`))
  tecla($('.te-editing-input'), 'Escape')
  await asentar()
  // Confirmar necesita reabrir el editor y cambiar el texto antes de cada muestra.
  const confirmar = []
  for (let i = 0; i <= reps; i++) {
    fila(2).querySelector('.te-inline-edit-btn').click()
    await asentar()
    escribir($('.te-editing-input'), `valor ${i}`)
    await asentar()
    const m = await medir(() => tecla($('.te-editing-input'), 'Enter'))
    if (i) confirmar.push(m)
  }
  res['Confirmar edición inline'] = resumen(confirmar)

  const th = (f) => $(`thead th[data-field=${f}]`)
  const asa = th('c2').querySelector('.te-resize-handle')
  const x0 = th('c2').getBoundingClientRect().right - 3
  punto('pointerdown', asa, x0)
  await asentar()
  // El ancho se aplica en requestAnimationFrame: se captura el callback para medirlo dentro de la muestra.
  res['pointermove al redimensionar'] = await repetir(reps, (i) => {
    const real = window.requestAnimationFrame
    let pendiente = null
    window.requestAnimationFrame = (fn) => { pendiente = fn; return real.call(window, () => {}) }
    punto('pointermove', document, x0 + 5 + (i % 2) * 20)
    window.requestAnimationFrame = real
    pendiente?.()
  })
  punto('pointerup', document, x0)
  await asentar()

  const arrastre = new DataTransfer()
  const dnd = (tipo, el, x) => el.dispatchEvent(new DragEvent(tipo, { bubbles: true, cancelable: true, dataTransfer: arrastre, clientX: x }))
  dnd('dragstart', th('c2'), 0)
  dnd('dragenter', th('c4'), 0)
  await asentar()
  res['dragover al reordenar'] = await repetir(reps, (i) => {
    const r = th('c4').getBoundingClientRect()
    dnd('dragover', th('c4'), i % 2 ? r.left + 5 : r.right - 5)
  })
  dnd('dragend', th('c2'), 0)
  await asentar()

  const columnas = () => $('button[title=Columnas]')
  res['Abrir selector de columnas'] = await repetir(reps, () => click(columnas()), () => click(columnas()))
  res['Ordenar texto'] = await repetir(reps, () => click(th('c0').querySelector('.te-th-label')))
  res['Ordenar número'] = await repetir(reps, () => click(th('c1').querySelector('.te-th-label')))
  res['Tecla en la búsqueda global'] = await repetir(reps, (i) => escribir($('.te-search-input'), TERMINOS[i % 2]))
  res['Aplicar el filtro al vencer el timer'] = await aplicarFiltro(reps)
  cerrar()
  return res
}

// config.virtualScroll: las mismas filas "visibles", pero sólo se dibuja la ventana.
async function virtualizadas(n, reps) {
  const res = {}
  const data = { rows: filas(n), fields_def: fieldsDef }
  const props = { data, config: config({ pageSize: n, virtualScroll: true }) }
  const montajes = []
  for (let i = 0; i <= reps; i++) {
    const { t, cerrar } = await montar(props)
    if (i) montajes.push(t)
    cerrar()
    await cuadro()
  }
  res['Montaje'] = resumen(montajes)
  const { cerrar } = await montar(props)
  await asentar()
  res.elementos = $$('.te-wrapper *').length
  const wrap = $('.te-scroll-wrap')
  const scrollear = (top) => { wrap.scrollTop = top; wrap.dispatchEvent(new Event('scroll')) }
  res['Scroll de una fila'] = await repetir(reps, (i) => scrollear(1000 + i * 46))
  res['Scroll a otra pantalla'] = await repetir(reps, (i) => scrollear(5000 + i * 2000))
  const primera = $('tbody tr.te-tr').textContent
  // Si la ventana no se movió, las muestras no miden nada.
  if (primera.includes('alfa 00000 0')) throw new Error(`virtualScroll: la ventana no se movió (scrollTop ${wrap.scrollTop}, alto ${wrap.clientHeight}/${wrap.scrollHeight})`)
  scrollear(0)
  await asentar()
  const fila = (i) => $$('tbody tr.te-tr')[i]
  res['Seleccionar fila'] = await repetir(reps, () => click(fila(1).children[3]))
  fila(2).querySelector('.te-inline-edit-btn').click()
  await asentar()
  res['Tecla en la edición inline'] = await repetir(reps, (i) => escribir($('.te-editing-input'), `x${i}`))
  tecla($('.te-editing-input'), 'Escape')
  await asentar()
  res['Ordenar texto'] = await repetir(reps, () => click($('thead th[data-field=c0] .te-th-label')))
  cerrar()
  return res
}

// Muchos datos en cliente, 25 filas visibles: pesa el filtro y el orden.
async function paginada(n, reps) {
  const res = {}
  const data = { rows: filas(n), fields_def: fieldsDef }
  const montajes = []
  for (let i = 0; i <= reps; i++) {
    const { t, cerrar } = await montar({ data, config: config({ pageSize: 25 }) })
    if (i) montajes.push(t)
    cerrar()
    await cuadro()
  }
  res['Montaje'] = resumen(montajes)
  const { cerrar } = await montar({ data, config: config({ pageSize: 25 }) })
  await asentar()
  const th = (f) => $(`thead th[data-field=${f}] .te-th-label`)
  res['Tecla en la búsqueda global'] = await repetir(reps, (i) => escribir($('.te-search-input'), TERMINOS[i % 2]))
  res['Aplicar el filtro al vencer el timer'] = await aplicarFiltro(reps)
  escribir($('.te-search-input'), '')
  res['Ordenar texto'] = await repetir(reps, () => click(th('c0')))
  res['Ordenar número'] = await repetir(reps, () => click(th('c1')))
  cerrar()
  return res
}

// Búsqueda global en modo lazy: la tecla no filtra, pero hoy vuelve a renderizar las filas.
async function lazy(n, reps) {
  const rows = filas(n)
  const api = { list: async () => ({ status: true, data: { rows, totalRecords: n, fields_def: fieldsDef } }) }
  const { cerrar } = await montar({ api, config: config({ lazy: true, infiniteScroll: false, pageSize: n }) })
  await asentar()
  const r = await repetir(reps, (i) => escribir($('.te-search-input'), `q${i}`))
  cerrar()
  return { 'Tecla en la búsqueda global (lazy)': r }
}

// ms desde el montaje hasta la primera fila, con adaptador de preferencias y api lentos (25 filas, lazy).
const esperar = (ms) => new Promise((r) => setTimeoutReal(r, ms))
async function primeraFila(demoraPrefs, demoraApi) {
  const rows = filas(25)
  const api = { list: async () => { await esperar(demoraApi); return { status: true, data: { rows, totalRecords: 25, fields_def: fieldsDef } } } }
  const preferencesStore = { ...prefs, fetchMisPreferencias: () => esperar(demoraPrefs) }
  const host = document.createElement('div')
  document.body.appendChild(host)
  const app = createApp({ render: () => h(TableEditor, { api, config: config({ lazy: true, preferencesStore }) }) })
  const vista = new Promise((ok) => {
    const observador = new MutationObserver(() => {
      if (!host.querySelector('tbody tr.te-tr')) return
      observador.disconnect()
      ok(performance.now())
    })
    observador.observe(host, { childList: true, subtree: true })
  })
  const t0 = performance.now()
  app.mount(host)
  const t = await vista - t0
  app.unmount()
  host.remove()
  return t
}
async function primerasFilas(reps) {
  const res = {}
  for (const [p, a] of [[0, 50], [300, 0], [300, 50], [300, 300]]) {
    const muestras = []
    for (let i = 0; i <= reps; i++) {
      const t = await primeraFila(p, a)
      if (i) muestras.push(t)
    }
    res[`preferencias ${p} ms, api ${a} ms`] = mediana(muestras)
  }
  return res
}

async function correr() {
  const salida = { userAgent: navigator.userAgent, resolucionMs: null, grupos: {} }
  let a = performance.now(), b = a
  while (b === a) b = performance.now()
  salida.resolucionMs = b - a
  salida.grupos['Primera fila (ms desde el montaje)'] = await primerasFilas(7)
  if (location.search === '?primera') return salida
  for (const [n, reps] of [[25, 15], [200, 15], [1000, 7]]) {
    salida.grupos[`${n} filas visibles`] = { ...(await todasVisibles(n, reps)), ...(await lazy(n, reps)) }
  }
  for (const [n, reps] of [[1000, 9], [20000, 9]]) {
    salida.grupos[`${n} filas, virtualScroll`] = await virtualizadas(n, reps)
    salida.grupos[`${n} filas, página de 25`] = await paginada(n, reps)
  }
  return salida
}

const enviar = (cuerpo) => fetch('/resultado', { method: 'POST', body: JSON.stringify(cuerpo) })
window.addEventListener('error', (e) => enviar({ error: String(e.message) }))
correr().then(enviar, (err) => {
  console.error(err)
  enviar({ error: String(err?.stack || err) })
})
