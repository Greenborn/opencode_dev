import { describe, it, expect } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { greenbornDataPipeline } from '../src/index.js'
import { montar, datos, defs, columna, encabezados, boton, almacen } from './util.js'

const definiciones = [...defs('id', 'nombre'), { field: 'd', headerName: 'D', isJson: true }]

async function ocultar(w, titulo) {
  await boton(w, 'Columnas').trigger('click')
  const label = w.findAll('.te-dropdown-menu label').find((l) => l.text() === titulo)
  await label.find('input').setValue(false)
  await flushPromises()
}

const montarJson = (rows, config = {}, props = {}) => montar({
  ...props,
  data: datos(rows, definiciones),
  config: { dataPipeline: greenbornDataPipeline(), ...config },
})

describe('T17: subcolumnas JSON', () => {
  it('reúne las subclaves de todas las filas', async () => {
    const w = await montarJson([
      { id: 1, d: '{"a":1,"o":{"x":1}}' },
      { id: 2, d: null },
      { id: 3, d: '{"b":2,"o":3}' },
    ])
    expect(encabezados(w)).toEqual(['id', 'nombre', 'd', 'd.a', 'd.b', 'd.o'])
    expect(columna(w, 'd.b')).toEqual(['-', '-', '2'])
  })

  it('sin preferencias, al cambiar los campos conserva ocultas, orden y anchos', async () => {
    const w = await montarJson([{ id: 1, d: '{"a":5}' }])
    await ocultar(w, 'ID')
    const origen = w.find('th[data-field="d"]')
    const destino = w.find('th[data-field="nombre"]')
    const dataTransfer = { setData() {}, getData: () => 'd' }
    await origen.trigger('dragstart', { dataTransfer })
    await destino.trigger('dragover', { dataTransfer, clientX: -1 })
    await destino.trigger('drop', { dataTransfer })
    const orden = encabezados(w)
    expect(orden).toEqual(['d', 'nombre', 'd.a'])
    const handle = w.find('th[data-field="nombre"] .te-resize-handle')
    await handle.trigger('mousedown', { clientX: 0 })
    document.dispatchEvent(new MouseEvent('mousemove', { clientX: 300 }))
    document.dispatchEvent(new MouseEvent('mouseup'))
    await flushPromises()
    const ancho = w.find('col[data-field="nombre"]').attributes('style')

    await w.setProps({ data: datos([{ id: 1, d: '{"b":5}' }], definiciones) })
    await flushPromises()
    expect(encabezados(w)).toEqual(['d', 'd.b', 'nombre'])
    expect(w.find('col[data-field="nombre"]').attributes('style')).toBe(ancho)
  })

  it('con preferencias guardadas, mandan ellas', async () => {
    const preferencesStore = almacen({ tableEditor_t17: JSON.stringify({ hiddenFields: ['nombre'] }) })
    const w = await montarJson([{ id: 1, d: '{"a":5}' }], { preferencesStore }, { id: 't17' })
    preferencesStore.valores.tableEditor_t17 = JSON.stringify({ hiddenFields: [] })
    await w.setProps({ data: datos([{ id: 1, d: '{"b":5}' }], definiciones) })
    await flushPromises()
    expect(encabezados(w)).toEqual(['id', 'nombre', 'd', 'd.b'])
  })

  it('un processFields propio de dos argumentos sigue funcionando', async () => {
    const processFields = (fields_def, firstRow) => [...fields_def, { field: 'extra', headerName: String(firstRow.id) }]
    const w = await montar({ data: datos([{ id: 7 }], defs('id')), config: { dataPipeline: { processFields } } })
    expect(encabezados(w)).toEqual(['id', 'extra'])
  })
})
