import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import GrafoLienzo from '../../src/vue/GrafoLienzo.vue'
import { crearGrafo } from '../../src/core/grafo.js'

function puntero(el, tipo, datos) {
  const e = new Event(tipo, { bubbles: true })
  Object.assign(e, { pointerType: 'touch', button: 0, ...datos })
  el.dispatchEvent(e)
}

function montar() {
  const grafo = crearGrafo()
  grafo.agregarNodo({ id: 'a', tipo: 't', x: 0, y: 0, salidas: [{ id: 's', nombre: 'S' }] })
  grafo.agregarNodo({ id: 'b', tipo: 't', x: 400, y: 0, entradas: [{ id: 'e', nombre: 'E' }] })
  const w = mount(GrafoLienzo, { props: { grafo } })
  return { grafo, w, svg: w.find('svg').element, fondo: w.find('.gb-ne-fondo').element }
}

describe('gestos táctiles', () => {
  it('separar dos dedos acerca la vista', () => {
    const { w, fondo, svg } = montar()
    puntero(fondo, 'pointerdown', { pointerId: 1, isPrimary: true, clientX: 100, clientY: 100 })
    puntero(fondo, 'pointerdown', { pointerId: 2, isPrimary: false, clientX: 200, clientY: 100 })
    puntero(svg, 'pointermove', { pointerId: 2, clientX: 300, clientY: 100 })
    expect(w.vm.vista.k).toBeCloseTo(2)
  })

  it('conecta aunque el dedo caiga cerca de los puertos y no encima', () => {
    const { grafo, fondo, svg } = montar()
    // Salida de "a" en (200, 46) y entrada de "b" en (400, 46).
    puntero(fondo, 'pointerdown', { pointerId: 1, isPrimary: true, clientX: 214, clientY: 56 })
    puntero(svg, 'pointermove', { pointerId: 1, clientX: 300, clientY: 50 })
    puntero(svg, 'pointerup', { pointerId: 1, clientX: 386, clientY: 52 })
    expect(grafo.listarConexiones()).toHaveLength(1)
  })
})
