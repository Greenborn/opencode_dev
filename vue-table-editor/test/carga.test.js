// Preferencias y datos en paralelo, y cancelación de los pedidos lazy obsoletos.
import { describe, it, expect, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { montar, desmontar, almacen, datos, defs, filas, encabezados, columna, llegarAlFinal, capturarConsola, veces } from './util.js'

const d = datos([{ id: 1, a: '1', b: '2' }], defs('a', 'b'))
const respuesta = () => ({ status: true, data: { ...d, totalRecords: 1 } })
function diferido() {
  let resolve, reject
  const promise = new Promise((ok, mal) => { resolve = ok; reject = mal })
  return { promise, resolve, reject }
}
function lentas() {
  const espera = diferido()
  const store = almacen({ te_cfg_t: JSON.stringify({ hiddenFields: ['a'], columnWidths: { b: '200px' } }) })
  store.fetchMisPreferencias = vi.fn(() => espera.promise)
  return { store, espera }
}
const tabla = (store, props) => montar({ id: 't', ...props, config: { preferencesStore: store, ...props.config } })

describe('preferencias y datos en paralelo', () => {
  const modos = {
    lazy: (list) => ({ api: { list }, config: { lazy: true } }),
    api: (list) => ({ api: { list } }),
  }
  for (const [modo, props] of Object.entries(modos)) {
    it(`${modo}: pide los datos sin esperar y aplica las columnas ya con las preferencias`, async () => {
      const { store, espera } = lentas()
      const list = vi.fn(async () => respuesta())
      const w = await tabla(store, props(list))
      expect(list).toHaveBeenCalledTimes(1)
      expect(encabezados(w)).toEqual([])
      expect(filas(w)).toHaveLength(0)
      expect(w.find('.te-loading-overlay').exists()).toBe(true)
      espera.resolve()
      await flushPromises()
      expect(encabezados(w)).toEqual(['b'])
      expect(filas(w)).toHaveLength(1)
      expect(w.find('col[data-field=b]').attributes('style')).toContain('200px')
      expect(w.find('.te-loading-overlay').exists()).toBe(false)
      expect(veces(w, 'loaded')).toBe(1)
    })
  }

  it('con data: espera las preferencias y se queda con los datos más nuevos', async () => {
    const { store, espera } = lentas()
    const w = await tabla(store, { data: d })
    await w.setProps({ data: datos([...d.rows, { id: 2, a: '3', b: '4' }], d.fields_def) })
    expect(encabezados(w)).toEqual([])
    espera.resolve()
    await flushPromises()
    expect(encabezados(w)).toEqual(['b'])
    expect(filas(w)).toHaveLength(2)
  })

  it('no guarda nada antes de tenerlas, tampoco al desmontar', async () => {
    const { store, espera } = lentas()
    const w = await tabla(store, { data: d })
    await w.find('button[title=Columnas]').trigger('click')
    window.dispatchEvent(new Event('beforeunload'))
    desmontar(w)
    espera.resolve()
    await flushPromises()
    expect(store.guardarValores).not.toHaveBeenCalled()
    expect(veces(w, 'loaded')).toBe(0)
  })

  it('si fallan, lo registra y muestra los datos igual', async () => {
    const consola = capturarConsola()
    const store = almacen()
    store.fetchMisPreferencias = async () => { throw new Error('sin red') }
    const w = await tabla(store, { data: d })
    expect(filas(w)).toHaveLength(1)
    store.fetchMisPreferencias = async () => ({ status: false })
    await tabla(store, { data: d })
    expect(consola.error.mock.calls.map((c) => c[0])).toEqual(Array(2).fill('[TableEditor] no se pudieron cargar las preferencias:'))
  })
})

describe('AbortSignal en list', () => {
  // Cada pedido queda pendiente y rechaza si se cancela, como fetch.
  function pendientes() {
    const pedidos = []
    const list = vi.fn((params, signal) => {
      const p = { ...diferido(), signal }
      signal.addEventListener('abort', () => p.reject(new DOMException('cancelado', 'AbortError')))
      pedidos.push(p)
      return p.promise
    })
    return { list, pedidos }
  }

  it('cancela la carga obsoleta sin mostrar error', async () => {
    const consola = capturarConsola()
    const { list, pedidos } = pendientes()
    const w = await montar({ api: { list }, config: { lazy: true } })
    w.vm.refresh()
    await flushPromises()
    expect(pedidos.map((p) => p.signal.aborted)).toEqual([true, false])
    expect(w.find('.te-load-error').exists()).toBe(false)
    expect(w.emitted('error')).toBeUndefined()
    expect(consola.error).not.toHaveBeenCalled()
    expect(consola.log).toHaveBeenCalled()
    pedidos[1].resolve(respuesta())
    await flushPromises()
    expect(filas(w)).toHaveLength(1)
  })

  it('cancela "cargar más" al recargar y la carga en vuelo al desmontar', async () => {
    const consola = capturarConsola()
    const { list, pedidos } = pendientes()
    const w = await montar({ api: { list }, config: { lazy: true } })
    pedidos[0].resolve({ status: true, data: { ...d, totalRecords: 5 } })
    await flushPromises()
    await llegarAlFinal()
    w.vm.refresh()
    await flushPromises()
    expect(pedidos[1].signal.aborted).toBe(true)
    desmontar(w)
    await flushPromises()
    expect(pedidos[2].signal.aborted).toBe(true)
    expect(w.emitted('error')).toBeUndefined()
    expect(consola.error).not.toHaveBeenCalled()
  })
})

describe('lazy con data inicial y scroll infinito', () => {
  it('pide la página 2 al llegar al final', async () => {
    const consola = capturarConsola()
    const api = { list: vi.fn(async () => ({ status: true, data: { rows: [{ id: 2, name: 'Bruno' }], totalRecords: 2, fields_def: defs('name') } })) }
    const w = await montar({ api, data: datos([{ id: 1, name: 'Ana' }]), config: { lazy: true, pageSize: 1 } })
    await llegarAlFinal()
    expect(api.list).toHaveBeenCalledWith(expect.objectContaining({ page: 2 }), expect.any(AbortSignal))
    expect(columna(w, 'name')).toEqual(['Ana', 'Bruno'])
    expect(consola.error).not.toHaveBeenCalled()
  })
})
