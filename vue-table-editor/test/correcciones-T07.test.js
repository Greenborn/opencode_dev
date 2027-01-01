import { describe, it, expect, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { montar, desmontar, datos, columna, filas, veces, ultimo, capturarConsola } from './util.js'

function diferido() {
  let resolve, reject
  const promise = new Promise((ok, mal) => { resolve = ok; reject = mal })
  return { promise, resolve, reject }
}
function lista() {
  const pedidos = []
  const list = vi.fn(() => { const p = diferido(); pedidos.push(p); return p.promise })
  return { list, pedidos }
}
const resp = (...nombres) => ({ status: true, data: { ...datos(nombres.map((name, i) => ({ id: i + 1, name }))), totalRecords: nombres.length } })
const cargando = (w) => w.find('.te-loading-overlay').exists()

describe('T07: respuestas viejas', () => {
  it('sin lazy: la primera respuesta que llega última se descarta', async () => {
    const { list, pedidos } = lista()
    const w = await montar({ api: { list } })
    w.vm.refresh()
    pedidos[1].resolve(resp('nueva'))
    await flushPromises()
    pedidos[0].resolve(resp('vieja'))
    await flushPromises()
    expect(columna(w, 'name')).toEqual(['nueva'])
    expect(cargando(w)).toBe(false)
  })

  it('lazy: data reasignada con una carga en vuelo', async () => {
    const { list, pedidos } = lista()
    const w = await montar({ api: { list }, config: { lazy: true } })
    await w.setProps({ data: datos([{ id: 9, name: 'viva' }]) })
    await flushPromises()
    expect(list.mock.calls.length).toBe(1)
    expect(cargando(w)).toBe(false)
    pedidos[0].resolve(resp('tarde'))
    await flushPromises()
    expect(columna(w, 'name')).toEqual(['viva'])
  })

  it('sin lazy: conserva la selección hecha durante la recarga y avisa vacío antes de pedir', async () => {
    const { list, pedidos } = lista()
    const w = await montar({ api: { list } })
    expect(veces(w, 'rowSelected')).toBe(1)
    pedidos[0].resolve(resp('a'))
    await flushPromises()
    w.vm.loadData()
    await flushPromises()
    await filas(w)[0].trigger('click')
    pedidos[1].resolve(resp('a'))
    await flushPromises()
    expect(ultimo(w, 'rowSelected')).toMatchObject({ name: 'a' })
    expect(filas(w)[0].classes().join(' ')).toContain('selected')
  })

  it('no emite errores tras desmontar', async () => {
    capturarConsola()
    const { list, pedidos } = lista()
    const w = await montar({ api: { list } })
    desmontar(w)
    pedidos[0].reject(new Error('tarde'))
    await flushPromises()
    expect(w.emitted('error')).toBeUndefined()
  })
})
