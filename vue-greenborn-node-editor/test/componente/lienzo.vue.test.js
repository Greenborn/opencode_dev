import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import { crearGrafo, trazoBezier, buscarPuerto, configPorDefecto } from '../../src/core/index.js'
import { useLienzo } from '../../src/vue/useLienzo.js'
import GrafoLienzo from '../../src/vue/GrafoLienzo.vue'

function grafoBase() {
  const g = crearGrafo()
  g.agregarNodo({ id: 'a', tipo: 'inicio', x: 0, y: 0, salidas: [{ id: 's', nombre: 'Salida' }] })
  g.agregarNodo({ id: 'b', tipo: 'fin', x: 300, y: 50, entradas: [{ id: 'e', nombre: 'Entrada' }] })
  g.conectar({ id: 'c1', origen: { nodo: 'a', puerto: 's' }, destino: { nodo: 'b', puerto: 'e' } })
  return g
}

function montarComposable(grafo) {
  let api
  const emitidos = []
  const C = defineComponent({
    setup() {
      api = useLienzo({ grafo, emit: (n, p) => emitidos.push([n, p]) })
      return () => h('div')
    },
  })
  mount(C)
  return { api, emitidos }
}

describe('useLienzo', () => {
  it('lanza sin grafo', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(() => useLienzo({ emit() {} })).toThrow()
  })
  it('ejecutar actualiza nodos y emite', () => {
    const g = crearGrafo()
    const { api, emitidos } = montarComposable(g)
    expect(api.ejecutar((x) => x.agregarNodo({ id: 'n', tipo: 't', x: 1, y: 2 }), 'nodo-agregado')).toBe(true)
    expect(api.nodos.value).toHaveLength(1)
    expect(emitidos.map((e) => e[0])).toEqual(['cambio', 'update:modelValue', 'historial'])
    expect(emitidos[0][1].tipo).toBe('nodo-agregado')
  })
  it('error no altera el grafo y emite error-validacion', () => {
    const g = grafoBase()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { api, emitidos } = montarComposable(g)
    const antes = JSON.stringify(g.serializar())
    const ok = api.ejecutar((x) => { x.agregarNodo({ id: 'z', tipo: 't', x: 0, y: 0 }); x.desconectar('nope') }, 'x')
    expect(ok).toBe(false)
    expect(JSON.stringify(g.serializar())).toBe(antes)
    expect(emitidos.at(-1)[0]).toBe('error-validacion')
  })
  it('deshacer y rehacer actualizan nodos', () => {
    const g = crearGrafo()
    const { api } = montarComposable(g)
    api.ejecutar((x) => x.agregarNodo({ id: 'n', tipo: 't', x: 0, y: 0 }), 'a')
    expect(api.puedeDeshacer.value).toBe(true)
    api.deshacer()
    expect(api.nodos.value).toHaveLength(0)
    expect(api.puedeRehacer.value).toBe(true)
    api.rehacer()
    expect(api.nodos.value).toHaveLength(1)
  })
})

describe('GrafoLienzo', () => {
  it('grafo vacío sin errores', () => {
    const w = mount(GrafoLienzo, { props: { grafo: crearGrafo() } })
    expect(w.findAll('.gb-ne-nodo')).toHaveLength(0)
  })
  it('renderiza nodos, conexiones y slot', () => {
    const g = grafoBase()
    const w = mount(GrafoLienzo, {
      props: { grafo: g },
      slots: { nodo: '<span class="mi-slot">hola</span>' },
    })
    expect(w.findAll('.gb-ne-nodo')).toHaveLength(g.listarNodos().length)
    const cfg = configPorDefecto()
    const esperado = trazoBezier(
      buscarPuerto(g.obtener('a'), 'salida', 's', cfg),
      buscarPuerto(g.obtener('b'), 'entrada', 'e', cfg),
    )
    expect(w.find('path.gb-ne-conexion').attributes('d')).toBe(esperado)
    expect(w.findAll('.mi-slot')).toHaveLength(2)
    expect(w.find('[aria-label="Nodo inicio a"]').exists()).toBe(true)
  })
  it('rueda cambia k y mantiene el punto bajo el cursor', async () => {
    const w = mount(GrafoLienzo, { props: { grafo: grafoBase() }, attachTo: document.body })
    const ev = new WheelEvent('wheel', { deltaY: -100, clientX: 100, clientY: 50, cancelable: true })
    w.find('svg').element.dispatchEvent(ev)
    await w.vm.$nextTick()
    expect(ev.defaultPrevented).toBe(true)
    expect(w.vm.vista.k).toBeCloseTo(1.1)
    expect(w.find('.gb-ne-mundo').attributes('transform')).toContain('scale(1.1')
    // punto mundo (100,50) sigue en pantalla (100,50)
    expect(100 * w.vm.vista.k + w.vm.vista.x).toBeCloseTo(100)
    expect(w.emitted('vista')).toHaveLength(1)
    w.unmount()
  })
  it('arrastrar el fondo cambia x/y', async () => {
    const w = mount(GrafoLienzo, { props: { grafo: grafoBase() } })
    const fondo = w.find('.gb-ne-fondo')
    await fondo.trigger('pointerdown', { clientX: 10, clientY: 10, button: 0 })
    await fondo.trigger('pointermove', { clientX: 40, clientY: 25 })
    await fondo.trigger('pointerup', { clientX: 40, clientY: 25 })
    expect(w.vm.vista.x).toBe(30)
    expect(w.vm.vista.y).toBe(15)
  })
})

describe('interacción I-11..I-14', () => {
  function montar(extra = {}) {
    const g = crearGrafo()
    g.agregarNodo({ id: 'a', tipo: 't', x: 0, y: 0, salidas: [{ id: 's', nombre: 'S' }] })
    g.agregarNodo({ id: 'b', tipo: 't', x: 300, y: 0, entradas: [{ id: 'e', nombre: 'E' }] })
    g.agregarNodo({ id: 'c', tipo: 't', x: 300, y: 200, entradas: [{ id: 'e', nombre: 'E' }] })
    const w = mount(GrafoLienzo, { props: { grafo: g, cuadricula: false, ...extra } })
    w.element.getBoundingClientRect = () => ({ left: 0, top: 0, width: 800, height: 600 })
    return { g, w }
  }
  const ev = (w, sel, tipo, x, y, extra = {}) =>
    w.find(sel).trigger(tipo, { clientX: x, clientY: y, button: 0, pointerId: 1, pointerType: 'touch', ...extra })

  it('arrastre multi-nodo en un solo paso, deshacer revierte', async () => {
    const { g, w } = montar()
    await ev(w, '[data-nodo-id="a"].gb-ne-nodo', 'pointerdown', 10, 10)
    await ev(w, '[data-nodo-id="b"].gb-ne-nodo', 'pointerdown', 310, 10, { shiftKey: true })
    expect(w.vm.seleccion.nodos.size).toBe(2)
    await ev(w, '[data-nodo-id="b"].gb-ne-nodo', 'pointerdown', 310, 10)
    await ev(w, 'svg', 'pointermove', 360, 40)
    await ev(w, 'svg', 'pointerup', 360, 40)
    expect(g.obtener('a').x).toBe(50)
    expect(g.obtener('b').y).toBe(30)
    w.vm.deshacer()
    expect(g.obtener('a').x).toBe(0)
    expect(g.obtener('b').x).toBe(300)
  })
  it('clic sin movimiento no crea historial', async () => {
    const { w } = montar()
    await ev(w, '[data-nodo-id="a"].gb-ne-nodo', 'pointerdown', 10, 10)
    await ev(w, 'svg', 'pointerup', 10, 10)
    expect(w.vm.puedeDeshacer).toBe(false)
  })
  it('conexión válida y errores', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { g, w } = montar({ generarId: () => 'nueva' })
    const sal = '[data-nodo-id="a"][data-lado="salida"]'
    await ev(w, sal, 'pointerdown', 200, 46)
    await ev(w, 'svg', 'pointermove', 300, 46)
    await ev(w, 'svg', 'pointerup', 300, 46)
    expect(g.listarConexiones()).toHaveLength(1)
    expect(w.emitted('conexion-creada')).toHaveLength(1)
    // entrada ocupada
    let n = 0
    const w2 = w
    await ev(w2, sal, 'pointerdown', 200, 46)
    await ev(w2, 'svg', 'pointerup', 300, 46)
    expect(g.listarConexiones()).toHaveLength(1)
    expect(w.emitted('error-validacion')).toBeTruthy()
    expect(w.find('[role="alert"]').exists()).toBe(true)
    // soltar en vacío no emite más errores
    n = w.emitted('error-validacion').length
    await ev(w, sal, 'pointerdown', 200, 46)
    await ev(w, 'svg', 'pointerup', 700, 500)
    expect(w.emitted('error-validacion')).toHaveLength(n)
  })
  it('borrarSeleccion con nodo y conexión no lanza', async () => {
    const { g, w } = montar({ generarId: () => 'k' })
    w.vm.ejecutar((x) => x.conectar({ id: 'k1', origen: { nodo: 'a', puerto: 's' }, destino: { nodo: 'b', puerto: 'e' } }), 'conectar')
    await ev(w, '[data-nodo-id="b"].gb-ne-nodo', 'pointerdown', 310, 10)
    await w.vm.seleccion.conexiones.add('k1')
    expect(w.vm.borrarSeleccion()).toBe(true)
    expect(g.listarNodos()).toHaveLength(2)
    expect(g.listarConexiones()).toHaveLength(0)
  })
})

describe('GrafoLienzo teclado e integración', () => {
  async function montar(extra = {}) {
    const g = grafoBase()
    const w = mount(GrafoLienzo, { props: { grafo: g, ...extra }, attachTo: document.body })
    return { g, w }
  }
  const nombres = (w, n) => (w.emitted(n) === undefined ? 0 : w.emitted(n).length)

  it('Supr borra la selección y emite un solo cambio', async () => {
    const { g, w } = await montar()
    w.vm.seleccion.nodos.add('a')
    await w.find('svg').trigger('keydown', { key: 'Delete' })
    expect(g.listarNodos().map((n) => n.id)).toEqual(['b'])
    expect(nombres(w, 'cambio')).toBe(1)
    expect(nombres(w, 'update:modelValue')).toBe(1)
    expect(w.emitted('historial').at(-1)[0]).toEqual({ puedeDeshacer: true, puedeRehacer: false })
    w.unmount()
  })
  it('Ctrl+Z deshace y Ctrl+Y / Ctrl+Shift+Z rehacen', async () => {
    const { g, w } = await montar()
    w.vm.seleccion.nodos.add('a')
    const svg = w.find('svg')
    await svg.trigger('keydown', { key: 'Delete' })
    await svg.trigger('keydown', { key: 'z', ctrlKey: true })
    expect(g.listarNodos()).toHaveLength(2)
    expect(w.emitted('historial').at(-1)[0].puedeRehacer).toBe(true)
    await svg.trigger('keydown', { key: 'y', ctrlKey: true })
    expect(g.listarNodos()).toHaveLength(1)
    await svg.trigger('keydown', { key: 'z', ctrlKey: true })
    await svg.trigger('keydown', { key: 'z', ctrlKey: true, shiftKey: true })
    expect(g.listarNodos()).toHaveLength(1)
    expect(w.emitted('cambio').map((c) => c[0].tipo)).toEqual(['eliminar', 'deshacer', 'rehacer', 'deshacer', 'rehacer'])
    w.unmount()
  })
  it('tecla dentro de un input no borra', async () => {
    const { g, w } = await montar()
    w.vm.seleccion.nodos.add('a')
    const input = document.createElement('input')
    w.element.appendChild(input)
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }))
    expect(g.listarNodos()).toHaveLength(2)
    w.unmount()
  })
  it('v-model externo actualiza sin bucle', async () => {
    const { g, w } = await montar({ modelValue: grafoBase().serializar() })
    const otro = crearGrafo()
    otro.agregarNodo({ id: 'q', tipo: 't', x: 0, y: 0 })
    await w.setProps({ modelValue: otro.serializar() })
    expect(g.listarNodos().map((n) => n.id)).toEqual(['q'])
    expect(nombres(w, 'update:modelValue')).toBe(0)
    w.unmount()
  })
  it('cargarJSON inválido no altera el grafo y emite error-validacion', async () => {
    const { g, w } = await montar()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const antes = JSON.stringify(g.serializar())
    expect(w.vm.cargarJSON({ nodos: 'x' })).toBe(false)
    expect(JSON.stringify(g.serializar())).toBe(antes)
    expect(nombres(w, 'error-validacion')).toBe(1)
    const json = w.vm.obtenerJSON()
    expect(w.vm.cargarJSON(json)).toBe(true)
    expect(JSON.stringify(w.vm.obtenerJSON())).toBe(antes)
    w.unmount()
  })
  it('agregarNodo emite tipo agregar', async () => {
    const { g, w } = await montar()
    w.vm.agregarNodo({ id: 'n', tipo: 't', x: 0, y: 0 })
    expect(w.emitted('cambio')[0][0].tipo).toBe('agregar')
    expect(g.listarNodos()).toHaveLength(3)
    w.unmount()
  })
})
