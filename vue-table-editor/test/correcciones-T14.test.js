import { describe, it, expect, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { montar, datos, filas, boton, columna, ultimo, llegarAlFinal, capturarConsola } from './util.js'

const d = () => datos([{ id: 1, name: 'a' }, { id: 2, name: 'b' }])
const api = () => ({ create: vi.fn(), edit: vi.fn(), delete: vi.fn() })

describe('T14: inconsistencias menores', () => {
  it('a: vuelve a las etiquetas masculinas', async () => {
    const w = await montar({ data: d(), api: api(), config: { elementName: { gender: 'F' } } })
    expect(boton(w, 'Nueva').exists()).toBe(true)
    await w.setProps({ config: { ...w.props('config'), elementName: { gender: 'M' } } })
    w.vm.applyConfig()
    await flushPromises()
    expect(boton(w, 'Nuevo').exists()).toBe(true)
  })

  it('b: applyConfig quita los botones de fila que ya no están', async () => {
    // Objeto config no reactivo: el watcher no se entera y sólo applyConfig() lo aplica.
    const { markRaw } = await import('vue')
    const buttons = markRaw({ rowActions: [{ key: 'ver', label: 'Ver' }] })
    const w = await montar({ data: d(), config: { buttons } })
    expect(boton(w, 'Ver').exists()).toBe(true)
    delete buttons.rowActions
    w.vm.applyConfig()
    await flushPromises()
    expect(boton(w, 'Ver').exists()).toBe(false)
  })

  it('c: Editar deshabilitado con más de una fila', async () => {
    const w = await montar({ data: d(), api: api(), config: { selectionMode: 'multiple' } })
    await filas(w)[0].trigger('click')
    expect(boton(w, 'Editar').attributes('disabled')).toBeUndefined()
    await filas(w)[1].trigger('click')
    expect(boton(w, 'Editar').attributes('disabled')).toBeDefined()
    expect(boton(w, 'Borrar').attributes('disabled')).toBeUndefined()
  })

  it('d: confirmDelete que lanza se informa', async () => {
    capturarConsola()
    const w = await montar({ data: d(), api: api(), config: { crud: { confirmDelete: () => { throw new Error('x') } } } })
    await filas(w)[0].trigger('click')
    await boton(w, 'Borrar').trigger('click')
    await flushPromises()
    expect(ultimo(w, 'error')).toMatchObject({ type: 'delete', ids: [1] })
  })

  it('e: activar y desactivar infiniteScroll después del montaje', async () => {
    const w = await montar({ data: d(), config: { pageSize: 1, infiniteScroll: false } })
    await w.setProps({ config: { ...w.props('config'), infiniteScroll: true } })
    await flushPromises()
    await llegarAlFinal()
    expect(columna(w, 'name')).toEqual(['a', 'b'])
    await w.setProps({ config: { ...w.props('config'), infiniteScroll: false } })
    await llegarAlFinal()
    expect(columna(w, 'name')).toEqual(['a'])
  })

  it('f: campos no incluye extraFields.list', async () => {
    const extraFields = { list: [{ field: 'solo_lista' }], create: [{ field: 'clave' }] }
    const w = await montar({ data: d(), api: api(), config: { extraFields } })
    await boton(w, 'Nuevo').trigger('click')
    expect(ultimo(w, 'createRequest').campos.map((c) => c.field)).toEqual(['name', 'clave'])
  })

  it('g: defaultColumnProps es un valor por defecto, también con pipeline', async () => {
    const fields = [{ field: 'name', headerName: 'N' }, { field: 'id', headerName: 'ID', sortable: true }]
    const pipeline = { processColumns: (cols) => cols.map((c) => ({ ...c, sortable: c.sortable !== false })) }
    const w = await montar({ data: datos(d().rows, fields), config: { defaultColumnProps: { sortable: false, headerName: 'X' }, dataPipeline: pipeline } })
    const ths = w.findAll('th[data-field]')
    expect(ths.map((t) => t.find('.te-sort-icon-std').exists())).toEqual([false, true])
    expect(ths.map((t) => t.text())).toEqual(['N', 'ID'])
  })

  it.each([[[{ id: 1 }]], [{ filas: [] }]])('h: data sin rows se informa', async (data) => {
    const consola = capturarConsola()
    await montar({ data })
    expect(consola.error).toHaveBeenCalledWith(expect.stringContaining('no trae rows'))
  })
})
