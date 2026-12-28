import { describe, it, expect, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { montar, desmontar, datos, editar, columna, filas, boton, ultimo, veces, capturarConsola } from './util.js'

function montarInline(rows, extra = {}) {
  const guardar = vi.fn(async () => ({ status: true }))
  const borrar = vi.fn(async () => ({ status: true }))
  const config = { inlineEditing: { campos: { name: {} }, debounce_ms: 0, api: guardar }, crud: { confirmDelete: () => true }, ...extra }
  return montar({ data: datos(rows), api: { delete: borrar }, permisos: {}, config }).then((w) => ({ w, guardar, borrar }))
}
const esperar = () => new Promise((r) => setTimeout(r, 5))

describe('identificador de fila', () => {
  it('sin id ni trackBy no aplica el valor, avisa y no borra', async () => {
    capturarConsola()
    const { w, guardar, borrar } = await montarInline([{ name: 'uno' }])
    await editar(w, 'nuevo')
    await esperar()
    expect(guardar).not.toHaveBeenCalled()
    expect(columna(w, 'name')).toEqual(['uno'])
    expect(veces(w, 'inlineEditRejected')).toBe(1)
    await filas(w)[0].trigger('click')
    await boton(w, 'Borrar').trigger('click')
    await flushPromises()
    expect(borrar).not.toHaveBeenCalled()
    expect(ultimo(w, 'error')).toMatchObject({ type: 'delete', ids: [] })
    expect(w.find('.te-delete-error').exists()).toBe(true)
  })

  it('usa el campo de trackBy para guardar y borrar', async () => {
    const { w, guardar, borrar } = await montarInline([{ pid: 7, name: 'uno' }], { trackBy: 'pid' })
    await editar(w, 'nuevo')
    await esperar()
    expect(guardar).toHaveBeenCalledWith({ id: 7, field: 'name', value: 'nuevo' })
    await filas(w)[0].trigger('click')
    await boton(w, 'Borrar').trigger('click')
    await flushPromises()
    expect(borrar).toHaveBeenCalledWith({ id: 7 })
  })

  it.each([
    ['respuesta fallida', async () => ({ status: false })],
    ['excepción', async () => { throw new Error('boom') }],
  ])('vuelve al valor anterior ante %s', async (_n, api) => {
    const consola = capturarConsola()
    const { w } = await montarInline([{ id: 1, name: 'uno' }], { inlineEditing: { campos: { name: {} }, debounce_ms: 0, api } })
    await editar(w, 'nuevo')
    await esperar()
    expect(columna(w, 'name')).toEqual(['uno'])
    expect(consola.error).toHaveBeenCalled()
  })

  it('al desmontar envía el guardado pendiente', async () => {
    const guardar = vi.fn()
    const { w } = await montarInline([{ id: 1, name: 'uno' }], { inlineEditing: { campos: { name: {} }, debounce_ms: 10000, api: guardar } })
    await editar(w, 'nuevo')
    desmontar(w)
    expect(guardar).toHaveBeenCalledTimes(1)
  })
})

describe('actualización en vivo con el editor abierto', () => {
  async function abierto() {
    const r = await montarInline([{ id: 1, name: 'uno' }, { id: 2, name: 'dos' }])
    await editar(r.w, 'escr', { fila: 1, enter: false })
    return r
  }
  const actualizar = async (w, rows) => {
    await w.setProps({ data: datos(rows) })
    await flushPromises()
  }

  it('conserva editor, texto y foco en la fila movida y guarda en ella', async () => {
    const { w, guardar } = await abierto()
    await actualizar(w, [{ id: 2, name: 'dos2' }, { id: 3, name: 'tres' }, { id: 1, name: 'uno' }])
    const input = w.find('.te-editing-input')
    expect(input.element.value).toBe('escr')
    expect(document.activeElement).toBe(input.element)
    expect(filas(w)[0].find('.te-editing-input').exists()).toBe(true)
    expect(guardar).not.toHaveBeenCalled()
    await input.setValue('escrito')
    await input.trigger('keydown.enter')
    await esperar()
    expect(guardar.mock.calls).toEqual([[{ id: 2, field: 'name', value: 'escrito' }]])
  })

  it('cierra sin guardar si la fila desaparece', async () => {
    capturarConsola()
    const { w, guardar } = await abierto()
    await actualizar(w, [{ id: 1, name: 'uno' }])
    await esperar()
    expect(w.find('.te-editing-input').exists()).toBe(false)
    expect(guardar).not.toHaveBeenCalled()
  })
})
