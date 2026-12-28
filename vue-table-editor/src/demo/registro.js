// Visor de eventos compartido por los escenarios, y aviso en la propia página (sin diálogos nativos).
import { reactive, ref } from 'vue'

export const eventos = reactive([])
let n = 0

export function registrar(origen, nombre, detalle = '') {
  eventos.unshift({ n: ++n, hora: new Date().toLocaleTimeString(), origen, nombre, detalle })
  if (eventos.length > 200) eventos.pop()
}

export function resumen(valor) {
  if (valor === undefined) return ''
  const fila = (f) => (f && typeof f === 'object' ? `#${f.id ?? f.codigo ?? '(sin id)'} ${f.nombre ?? ''}`.trim() : String(f))
  if (Array.isArray(valor)) return `[${valor.length}] ${valor.slice(0, 6).map(fila).join(' | ')}${valor.length > 6 ? ' …' : ''}`
  return fila(valor)
}

export const aviso = ref(null)
export function cerrarAviso(ok) {
  const resolver = aviso.value?.resolver
  aviso.value = null
  resolver?.(ok)
}
export function avisar(texto) {
  cerrarAviso(false)
  aviso.value = { texto }
}
export function confirmar(texto) {
  cerrarAviso(false)
  return new Promise((resolver) => { aviso.value = { texto, resolver } })
}

export const espera = (ms) => new Promise((r) => setTimeout(r, ms))
