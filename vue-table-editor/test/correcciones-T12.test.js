import { describe, it, expect, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { montar, datos, filas, boton, veces } from './util.js'

describe('T12: permisos en false', () => {
  it.each([[undefined], [() => false]])('oculta los botones y no edita con doble click', async (permissionsCheck) => {
    const api = { create: vi.fn(), edit: vi.fn(), delete: vi.fn() }
    const w = await montar({ data: datos([{ id: 1, name: 'a' }]), api, permisos: { create: false, edit: false, delete: false }, config: { editOnDoubleClick: true, permissionsCheck } })
    for (const t of ['Nuevo', 'Editar', 'Borrar']) expect(boton(w, t).exists()).toBe(false)
    await filas(w)[0].trigger('dblclick')
    expect(veces(w, 'editRequest')).toBe(0)
  })
})
