import { describe, it, expect, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { montar, desmontar, datos, editar, columna, veces, ultimo, capturarConsola } from './util.js'

const montarCon = (api, extra = {}) => montar({ data: datos([{ id: 1, name: 'uno' }]), config: { inlineEditing: { campos: { name: {} }, debounce_ms: 0, api, ...extra } } })
const esperar = () => new Promise((r) => setTimeout(r, 5))

describe('T09: guardado inline fallido', () => {
  it.each([
    ['status false', async () => ({ status: false }), 'response'],
    ['excepción', async () => { throw new Error('boom') }, 'error'],
  ])('%s: un evento, un aviso y la celda revertida', async (_n, api, detalle) => {
    capturarConsola()
    const w = await montarCon(api)
    await editar(w, 'nuevo')
    await esperar()
    expect(veces(w, 'error')).toBe(1)
    expect(ultimo(w, 'error')).toMatchObject({ type: 'save', field: 'name', value: 'nuevo', row: { id: 1 } })
    expect(ultimo(w, 'error')[detalle]).toBeDefined()
    expect(w.findAll('.te-inline-error')).toHaveLength(1)
    expect(columna(w, 'name')).toEqual(['uno'])
  })

  it('correcto: sin evento', async () => {
    const onSave = vi.fn()
    const w = await montarCon(async () => ({ status: true }), { onSave })
    await editar(w, 'nuevo')
    await esperar()
    expect(onSave).toHaveBeenCalled()
    expect(veces(w, 'error')).toBe(0)
  })

  it('desmontada: sin evento', async () => {
    capturarConsola()
    const w = await montarCon(async () => ({ status: false }), { debounce_ms: 10000 })
    await editar(w, 'nuevo')
    desmontar(w)
    await flushPromises()
    expect(w.emitted('error')).toBeUndefined()
  })
})
