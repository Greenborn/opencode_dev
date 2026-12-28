import { mount, flushPromises } from '@vue/test-utils'
import { vi, afterEach } from 'vitest'
import TableEditor from '../src/components/TableEditor.vue'

const montados = []

// jsdom no implementa IntersectionObserver: se simula para disparar a mano el scroll infinito.
const observadores = new Set()
globalThis.IntersectionObserver = class {
  constructor(cb) { this.cb = cb }
  observe() { observadores.add(this) }
  unobserve() { observadores.delete(this) }
  disconnect() { observadores.delete(this) }
}
export async function llegarAlFinal() {
  for (const o of [...observadores]) o.cb([{ isIntersecting: true }])
  await flushPromises()
}

afterEach(() => {
  while (montados.length) montados.pop().unmount()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

/** Adaptador de preferencias en memoria. */
export function almacen(inicial = {}) {
  const valores = { ...inicial }
  return {
    valores,
    valor: (k) => valores[k] ?? null,
    guardarValores: vi.fn(async (d) => { Object.assign(valores, d) }),
  }
}

export async function montar(props) {
  const config = { preferencesStore: almacen(), ...props.config }
  const w = mount(TableEditor, { props: { ...props, config }, attachTo: document.body })
  montados.push(w)
  await flushPromises()
  return w
}

export function desmontar(w) {
  montados.splice(montados.indexOf(w), 1)
  w.unmount()
}

/** Escribe en un filtro y deja vencer el debounce (búsqueda 300 ms, columna 400 ms). */
export async function filtrar(w, selector, valor) {
  vi.useFakeTimers()
  await w.find(selector).setValue(valor)
  await vi.advanceTimersByTimeAsync(400)
  vi.useRealTimers()
}

/** jsdom no implementa URL.createObjectURL: devuelve los Blob descargados. */
export function simularDescarga() {
  const blobs = []
  URL.createObjectURL = vi.fn((blob) => { blobs.push(blob); return `blob:test/${blobs.length}` })
  URL.revokeObjectURL = vi.fn()
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  return blobs
}
// Blob.text() de jsdom no existe; readAsArrayBuffer conserva el BOM.
export const textoDe = (blob) => new Promise((resolve, reject) => {
  const lector = new FileReader()
  lector.onload = () => resolve(new TextDecoder('utf-8', { ignoreBOM: true }).decode(lector.result))
  lector.onerror = () => reject(lector.error)
  lector.readAsArrayBuffer(blob)
})

export const defs = (...campos) => campos.map((f) => ({ field: f, headerName: f.toUpperCase() }))
export const datos = (rows, fields_def = defs('name')) => ({ rows, fields_def })

export const filas = (w) => w.findAll('tbody tr.te-tr')
/** Texto de las celdas de una columna. */
export function columna(w, field) {
  const i = w.findAll('colgroup col').findIndex((c) => c.attributes('data-field') === field)
  return filas(w).map((r) => r.findAll('td')[i].text())
}
export const encabezados = (w) => w.findAll('colgroup col[data-field]').map((c) => c.attributes('data-field'))
export const boton = (w, titulo) => w.find(`button[title="${titulo}"]`)
export const ultimo = (w, evento) => w.emitted(evento)?.at(-1)[0]
export const veces = (w, evento) => w.emitted(evento)?.length ?? 0

export async function editar(w, texto, { fila = 0, enter = true } = {}) {
  await w.findAll('tbody td.te-td-inline-edit .te-cell-wrap > span')[fila].trigger('dblclick')
  const input = w.find('.te-editing-input')
  const abierto = input.element.value
  await input.setValue(texto)
  if (enter) await input.trigger('keydown.enter')
  await flushPromises()
  return abierto
}

/** Silencia y registra los avisos de consola que el componente emite a propósito. */
export function capturarConsola() {
  return {
    error: vi.spyOn(console, 'error').mockImplementation(() => {}),
    warn: vi.spyOn(console, 'warn').mockImplementation(() => {}),
    log: vi.spyOn(console, 'log').mockImplementation(() => {}),
  }
}
