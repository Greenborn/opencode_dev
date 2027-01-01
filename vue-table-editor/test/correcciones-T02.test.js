import { describe, it, expect, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { montar, datos, filas, llegarAlFinal, capturarConsola } from './util.js'

const bien = { status: true, data: { ...datos([{ id: 1, name: 'a' }]), totalRecords: 3 } }

describe('T02: fallo en la primera página del scroll infinito', () => {
  it.each([
    ['status false', async () => ({ status: false })],
    ['excepción', async () => { throw new Error('sin red') }],
  ])('%s: no pide la página 2 y refresh() lo restablece', async (_n, falla) => {
    capturarConsola()
    const list = vi.fn(falla)
    const w = await montar({ api: { list }, config: { lazy: true, pageSize: 1 } })
    await llegarAlFinal()
    expect(list).toHaveBeenCalledTimes(1)
    expect(w.find('.te-load-error').exists()).toBe(true)
    list.mockImplementation(async () => bien)
    w.vm.refresh()
    await flushPromises()
    expect(filas(w)).toHaveLength(1)
    await llegarAlFinal()
    expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }), expect.any(AbortSignal))
  })
})
