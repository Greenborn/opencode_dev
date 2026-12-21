import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { ref, h } from 'vue'
import { crearGrafo } from '../../src/core/index.js'
import GrafoLienzo from '../../src/vue/GrafoLienzo.vue'
import { grafoEjemplo } from '../../demo/ejemplo.js'

describe('GrafoLienzo con el grafo de ejemplo de la demo', () => {
  it('renderiza nodos y conexiones desde modelValue (con slot nodo)', () => {
    const modelo = ref(grafoEjemplo())
    const w = mount(GrafoLienzo, {
      props: { grafo: crearGrafo(), modelValue: modelo.value },
      slots: { nodo: () => h('div', 'x') },
    })
    expect(w.findAll('.gb-ne-nodo')).toHaveLength(7)
    expect(w.findAll('.gb-ne-conexion').length).toBeGreaterThan(0)
  })
})
