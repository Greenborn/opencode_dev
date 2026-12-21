import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { crearGrafo } from '../../src/core/index.js'
import { useLienzo } from '../../src/vue/useLienzo.js'
import GrafoLienzo from '../../src/vue/GrafoLienzo.vue'
import ControlesLienzo from '../../src/vue/ControlesLienzo.vue'

function montar() {
  const g = crearGrafo()
  g.agregarNodo({ id: 'a', tipo: 't', x: 0, y: 0 })
  const lienzo = useLienzo({ grafo: g, emit: () => {} })
  const w = mount(ControlesLienzo, { props: { controlesDe: lienzo } })
  return { w, lienzo }
}

describe('ControlesLienzo', () => {
  it('botones con aria-label y title', () => {
    const { w } = montar()
    const bs = w.findAll('button')
    expect(bs).toHaveLength(4)
    for (const b of bs) {
      expect(b.attributes('aria-label')).toBeTruthy()
      expect(b.attributes('title')).toBeTruthy()
    }
  })
  it('acercar y alejar cambian el zoom y emiten', async () => {
    const { w, lienzo } = montar()
    await w.find('[data-accion="acercar"]').trigger('click')
    const k1 = lienzo.vista.value.k
    expect(k1).toBeGreaterThan(1)
    expect(w.emitted('acercar')).toHaveLength(1)
    await w.find('[data-accion="alejar"]').trigger('click')
    expect(lienzo.vista.value.k).toBeLessThan(k1)
    expect(w.emitted('alejar')).toHaveLength(1)
  })
  it('restablecer vuelve a la vista inicial y emite', async () => {
    const { w, lienzo } = montar()
    await w.find('[data-accion="acercar"]').trigger('click')
    await w.find('[data-accion="restablecer"]').trigger('click')
    expect(lienzo.vista.value.k).toBe(1)
    expect(w.emitted('restablecer')).toHaveLength(1)
  })
  it('ajustar invoca ajustarVista y emite', async () => {
    const controlesDe = { zoomRueda: vi.fn(), ajustarVista: vi.fn(), restablecerVista: vi.fn() }
    const w = mount(ControlesLienzo, { props: { controlesDe } })
    await w.find('[data-accion="ajustar"]').trigger('click')
    expect(controlesDe.ajustarVista).toHaveBeenCalledTimes(1)
    expect(w.emitted('ajustar')).toHaveLength(1)
  })
  it('GrafoLienzo con mostrarControles acerca manteniendo el centro de la vista', async () => {
    const g = crearGrafo()
    const w = mount(GrafoLienzo, { props: { grafo: g, mostrarControles: true }, attachTo: document.body })
    const svg = w.find('svg').element
    svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 400, height: 200 })
    expect(w.findAll('.gb-ne-controles button')).toHaveLength(4)
    const antes = { ...w.vm.vista }
    const mundoAntes = { x: (200 - antes.x) / antes.k, y: (100 - antes.y) / antes.k }
    await w.find('[data-accion="acercar"]').trigger('click')
    const d = w.vm.vista
    expect(d.k).toBeGreaterThan(antes.k)
    expect((200 - d.x) / d.k).toBeCloseTo(mundoAntes.x)
    expect((100 - d.y) / d.k).toBeCloseTo(mundoAntes.y)
    w.unmount()
  })
})
