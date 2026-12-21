import { describe, it, expect } from 'vitest'
import { defineComponent, h, reactive, nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { crearGrafo } from '../../src/core/index.js'
import { useLienzo } from '../../src/vue/useLienzo.js'

describe('useLienzo: historial con carga externa', () => {
  it('al cambiar modelValue desde fuera emite historial con puedeDeshacer true', async () => {
    const grafoInicial = crearGrafo()
    grafoInicial.agregarNodo({ id: 'a', tipo: 't', x: 0, y: 0 })
    const grafoNuevo = crearGrafo()
    grafoNuevo.agregarNodo({ id: 'b', tipo: 't', x: 5, y: 5 })

    const props = reactive({ modelValue: grafoInicial.serializar(), soloLectura: false })
    const emitidos = []
    const grafo = crearGrafo()
    const C = defineComponent({
      setup() {
        useLienzo({ grafo, props, emit: (n, p) => emitidos.push([n, p]) })
        return () => h('div')
      },
    })
    mount(C)
    emitidos.length = 0

    props.modelValue = grafoNuevo.serializar()
    await nextTick()

    const historiales = emitidos.filter((e) => e[0] === 'historial')
    expect(historiales.length).toBeGreaterThan(0)
    expect(historiales.at(-1)[1].puedeDeshacer).toBe(true)
  })
})
