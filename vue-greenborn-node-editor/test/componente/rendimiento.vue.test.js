import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { crearGrafo } from '../../src/core/index.js'
import GrafoLienzo from '../../src/vue/GrafoLienzo.vue'
import { grafoCarga } from '../../demo/ejemplo.js'

// Mide: (1) que durante un arrastre los nodos no arrastrados conserven la misma referencia
// y (2) que las llamadas a JSON.stringify por movimiento sean proporcionales a los nodos
// arrastrados y no a los 200 nodos totales.
describe('rendimiento del arrastre', () => {
  it('no recalcula los nodos quietos al arrastrar uno', async () => {
    const carga = grafoCarga(200)
    const g = crearGrafo()
    for (const n of carga.nodos) g.agregarNodo(n)
    for (const c of carga.conexiones) g.conectar(c)
    const w = mount(GrafoLienzo, { props: { grafo: g }, attachTo: document.body })
    await nextTick()
    const svg = w.find('svg')
    svg.element.getBoundingClientRect = () => ({ left: 0, top: 0, width: 800, height: 600 })
    const nodoEl = w.find('[data-nodo-id="carga-5"]')
    expect(nodoEl.exists()).toBe(true)
    await nodoEl.trigger('pointerdown', { clientX: 10, clientY: 10, button: 0 })
    await svg.trigger('pointermove', { clientX: 30, clientY: 30 })
    await nextTick()
    const vistos = () => w.findAllComponents({ name: 'NodoVista' }).map((c) => c.props('nodo'))
    const antes = vistos()
    expect(antes.length).toBeGreaterThan(0)
    const espia = vi.spyOn(globalThis.JSON, 'stringify')
    await svg.trigger('pointermove', { clientX: 50, clientY: 60 })
    await nextTick()
    const llamadas = espia.mock.calls.length
    espia.mockRestore()
    const despues = vistos()
    let iguales = 0
    for (const n of despues) {
      const previo = antes.find((a) => a.id === n.id)
      if (n.id === 'carga-5') expect(n).not.toBe(previo)
      else if (n === previo) iguales++
    }
    expect(iguales).toBe(despues.length - 1)
    expect(llamadas).toBeLessThan(20)
    w.unmount()
  })
})
