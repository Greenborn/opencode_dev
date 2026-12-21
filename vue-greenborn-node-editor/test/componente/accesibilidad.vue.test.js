import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { crearGrafo } from '../../src/core/index.js'
import GrafoLienzo from '../../src/vue/GrafoLienzo.vue'

function montar(props = {}) {
  const g = crearGrafo()
  g.agregarNodo({ id: 'a', tipo: 'inicio', x: 0, y: 0, salidas: [{ id: 's', nombre: 'Salida' }] })
  g.agregarNodo({ id: 'b', tipo: 'fin', x: 300, y: 50, entradas: [{ id: 'e', nombre: 'Entrada' }] })
  const w = mount(GrafoLienzo, { props: { grafo: g, generarId: () => 'cx', ...props }, attachTo: document.body })
  return { g, w }
}
const puerto = (w, id) => w.find(`[data-puerto-id="${id}"]`)
const nodo = (w, id) => w.find(`g[data-nodo-id="${id}"]`)

describe('accesibilidad', () => {
  it('nodos y puertos son enfocables y tienen ARIA', () => {
    const { w } = montar()
    expect(nodo(w, 'a').attributes('tabindex')).toBe('0')
    expect(nodo(w, 'a').attributes('role')).toBe('group')
    expect(nodo(w, 'a').attributes('aria-label')).toBe('Nodo inicio a')
    expect(nodo(w, 'a').attributes('aria-selected')).toBe('false')
    expect(puerto(w, 's').attributes('tabindex')).toBe('0')
    expect(puerto(w, 's').attributes('role')).toBe('button')
    expect(puerto(w, 's').attributes('aria-label')).toBe('Salida Salida del nodo a')
    expect(puerto(w, 'e').attributes('aria-label')).toBe('Entrada Entrada del nodo b')
    expect(w.find('svg').attributes('role')).toBe('application')
    expect(w.find('[aria-live="polite"]').exists()).toBe(true)
    w.unmount()
  })
  it('flecha mueve 10 px con un solo paso de historial; Shift 50', async () => {
    const { g, w } = montar()
    await nodo(w, 'a').trigger('keydown', { key: 'ArrowRight' })
    expect(g.listarNodos().find((n) => n.id === 'a').x).toBe(10)
    await nodo(w, 'a').trigger('keydown', { key: 'ArrowDown', shiftKey: true })
    expect(g.listarNodos().find((n) => n.id === 'a').y).toBe(50)
    w.vm.deshacer()
    const a = g.listarNodos().find((n) => n.id === 'a')
    expect(a.y).toBe(0)
    expect(a.x).toBe(10)
    expect(w.vm.anuncio).toContain('Nodo a movido')
    w.unmount()
  })
  it('Enter selecciona el nodo', async () => {
    const { w } = montar()
    await nodo(w, 'b').trigger('keydown', { key: 'Enter' })
    expect(nodo(w, 'b').attributes('aria-selected')).toBe('true')
    w.unmount()
  })
  it('Enter en salida y luego en entrada crea la conexión y anuncia', async () => {
    const { g, w } = montar()
    await puerto(w, 's').trigger('keydown', { key: 'Enter' })
    expect(w.vm.conexionTeclado).not.toBeNull()
    await puerto(w, 'e').trigger('keydown', { key: 'Enter' })
    expect(g.listarConexiones()).toHaveLength(1)
    expect(w.vm.conexionTeclado).toBeNull()
    expect(w.find('[aria-live="polite"]').text()).toContain('Conexión creada')
    await w.vm.$nextTick()
    expect(w.find('path[data-conexion-id="cx"]').attributes('aria-label')).toBe('Conexión de a.s a b.e')
    w.unmount()
  })
  it('Escape cancela el modo conexión', async () => {
    const { g, w } = montar()
    await puerto(w, 's').trigger('keydown', { key: 'Enter' })
    await puerto(w, 's').trigger('keydown', { key: 'Escape' })
    expect(w.vm.conexionTeclado).toBeNull()
    await puerto(w, 'e').trigger('keydown', { key: 'Enter' })
    expect(g.listarConexiones()).toHaveLength(0)
    w.unmount()
  })
  it('etiquetas traducibles', () => {
    const { w } = montar({ etiquetas: { nodo: 'Node {tipo} {titulo}' } })
    expect(nodo(w, 'a').attributes('aria-label')).toBe('Node inicio a')
    w.unmount()
  })
})
