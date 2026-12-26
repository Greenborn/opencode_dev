import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { montar, ssoFalso } from './util.js'
import ListasPreciosVista from '../src/admin/vistas/ListasPreciosVista.vue'
import FormLista from '../src/admin/componentes/catalogo/FormLista.vue'
import TablaAdmin from '../src/admin/componentes/catalogo/TablaAdmin.vue'
import { seccionesAdmin } from '../src/admin/menu.js'
import { configPrueba } from './util.js'

const modal = vi.hoisted(() => ({ mostrar_modal: null, ocultar_modal: null, confirmar: null }))
vi.mock('@greenborn/vue-greenborn-modal-manager', async (original) => ({
  ...(await original()),
  useModal: () => ({ mostrar_modal: modal.mostrar_modal, ocultar_modal: modal.ocultar_modal }),
}))
vi.mock('../src/core/avisos.js', () => ({
  useAvisos: () => ({ advertencia: vi.fn(), error: vi.fn(), confirmar: modal.confirmar }),
}))

const LISTAS = [
  { id: 1, codigo: 'general', nombre: 'General', activa: true, es_predeterminada: true },
  { id: 2, codigo: 'mayorista', nombre: 'Mayorista', activa: true, es_predeterminada: false },
]
const esperar = async () => {
  await flushPromises()
  await new Promise((r) => setTimeout(r, 20))
  await flushPromises()
}
const api = () => ({ get: vi.fn(async () => LISTAS), post: vi.fn(async () => ({})), put: vi.fn(async () => ({})), delete: vi.fn(async () => ({})) })
const accionesDe = (w) => w.findComponent(TablaAdmin).props('acciones')
const accion = (w, key) => accionesDe(w).find((a) => a.key === key)

beforeEach(() => {
  localStorage.clear()
  modal.mostrar_modal = vi.fn()
  modal.ocultar_modal = vi.fn()
  modal.confirmar = vi.fn()
})

describe('listas de precios en el panel', () => {
  it('tiene sección propia con permiso de precios', () => {
    expect(seccionesAdmin(configPrueba()).find((s) => s.name === 'admin-listas-precios').permiso).toBe('tienda_precios.ver')
  })

  it('sin permiso de edición solo deja ver los precios', async () => {
    const w = montar(ListasPreciosVista, { http: api(), sso: ssoFalso({ permisos: ['tienda_precios.ver'] }) })
    await esperar()
    expect(accionesDe(w).map((a) => a.key)).toEqual(['precios'])
    expect(w.text()).not.toContain('Nueva lista')
    expect(w.text()).toContain('Mayorista')
  })

  it('crea, edita y elimina con confirmación', async () => {
    const http = api()
    const w = montar(ListasPreciosVista, { http, sso: ssoFalso({ permisos: ['tienda_precios.ver', 'tienda_precios.editar'] }) })
    await esperar()

    await w.find('button.btn-primary').trigger('click')
    await modal.mostrar_modal.mock.calls[0][2].guardar({ codigo: 'x' })
    expect(http.post).toHaveBeenCalledWith('/admin/listas-precios', { codigo: 'x' })

    accion(w, 'editar').onClick(LISTAS[1])
    await modal.mostrar_modal.mock.calls[1][2].guardar({ nombre: 'Otra' })
    expect(http.put).toHaveBeenCalledWith('/admin/listas-precios/2', { nombre: 'Otra' })

    accion(w, 'eliminar').onClick(LISTAS[0])
    expect(modal.confirmar).not.toHaveBeenCalled()
    accion(w, 'eliminar').onClick(LISTAS[1])
    expect(http.delete).not.toHaveBeenCalled()
    await modal.confirmar.mock.calls[0][0].alConfirmar()
    expect(http.delete).toHaveBeenCalledWith('/admin/listas-precios/2')
  })

  it('el formulario valida antes de guardar y se cierra al terminar', async () => {
    const guardar = vi.fn(async () => {})
    const w = mount(FormLista, { props: { parametros: { lista: null, guardar, _modal_cod: 'm1' } } })
    await w.find('#lista-codigo').setValue('Con Espacios')
    await w.find('#lista-nombre').setValue('Nueva')
    await w.find('form').trigger('submit')
    await flushPromises()
    expect(guardar).not.toHaveBeenCalled()
    expect(w.text()).toContain('El código admite')

    await w.find('#lista-codigo').setValue('nueva')
    await w.find('form').trigger('submit')
    await flushPromises()
    expect(guardar).toHaveBeenCalledWith({ codigo: 'nueva', nombre: 'Nueva', activa: true, es_predeterminada: false })
    expect(modal.ocultar_modal).toHaveBeenCalledWith('m1')
  })
})
