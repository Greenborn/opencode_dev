import { describe, it, expect, vi } from 'vitest'
import { montar, datos, filas, veces } from './util.js'

async function montarEditor() {
  const config = { inlineEditing: { campos: { name: {} }, api: vi.fn(async () => ({ status: true })) }, editOnDoubleClick: true }
  const w = await montar({ data: datos([{ id: 1, name: 'uno dos' }]), api: { edit: vi.fn() }, permisos: {}, config })
  await w.find('tbody td.te-td-inline-edit .te-cell-wrap > span').trigger('dblclick')
  return w
}
const EVENTOS = ['rowSelected', 'rowDoubleClick', 'editRequest']
const contar = (w) => EVENTOS.map((e) => veces(w, e))

describe('T16: clicks dentro del editor inline', () => {
  it.each(['click', 'dblclick'])('%s en el input no actúa sobre la fila', async (evento) => {
    const w = await montarEditor()
    const antes = contar(w)
    await w.find('.te-editing-input').trigger(evento)
    expect(contar(w)).toEqual(antes)
    expect(filas(w)[0].classes()).not.toContain('te-tr-selected')
    expect(w.find('.te-editing-input').exists()).toBe(true)
  })

  it('fuera del editor la fila sigue respondiendo', async () => {
    const w = await montarEditor()
    const antes = contar(w)
    await filas(w)[0].trigger('dblclick')
    expect(contar(w).every((n, i) => n > antes[i])).toBe(true)
  })
})
