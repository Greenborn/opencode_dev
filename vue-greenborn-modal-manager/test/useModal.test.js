import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useModal, MAX_MODALS_LVLS, Z_INDEX_BASE, Z_INDEX_STEP } from '../src/composables/useModal.js'

const m = useModal()
const Comp = { render: () => null }
const activos = () => m.modals_.value.filter((x) => x.activo)
const porTitulo = (t) => activos().find((x) => x.titulo === t)
const boton = (modal, label) => modal.parametros.botones_footer.find((b) => b.label === label).onClick()

beforeEach(() => {
  m.ocultar_modal()
  m.set_z_index_base(Z_INDEX_BASE)
  vi.restoreAllMocks()
})

describe('mostrar_modal', () => {
  it('no modifica config_modal y reutilizarlo no pisa modales', () => {
    const config = { size: 'md' }
    for (const t of ['base', 'padre', 'hijo']) m.mostrar_modal(Comp, t, {}, config)
    expect(config).toEqual({ size: 'md' })
    expect(activos().map((x) => x.titulo)).toEqual(['base', 'padre', 'hijo'])
  })

  it('acepta config_modal null', () => {
    m.mostrar_modal(Comp, 'x', {}, null)
    expect(activos()).toHaveLength(1)
  })

  it('respeta un id explícito igual a 0', () => {
    m.mostrar_modal(Comp, 'a')
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    m.mostrar_modal(Comp, 'b', {}, { id: 0 })
    expect(activos().map((x) => x.titulo)).toEqual(['b'])
  })

  it('un modal nuevo queda por encima aunque se hayan cerrado otros debajo', () => {
    const [a, b] = ['a', 'b', 'c'].map((t) => m.mostrar_modal(Comp, t))
    m.ocultar_modal(a.code)
    m.ocultar_modal(b.code)
    m.mostrar_modal(Comp, 'd')
    expect(porTitulo('d').zIndex).toBeGreaterThan(porTitulo('c').zIndex)
  })

  it('con la pila llena ignora la apertura sin pisar ninguno', () => {
    for (let i = 0; i < MAX_MODALS_LVLS; i++) m.mostrar_modal(Comp, `m${i}`)
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const no_confirma_accion = vi.fn()
    m.mostrar_confirm({ title: 'extra', text: '', confirmar_accion: vi.fn(), no_confirma_accion })
    expect(activos()).toHaveLength(MAX_MODALS_LVLS)
    expect(porTitulo('extra')).toBeUndefined()
    expect(error).toHaveBeenCalled()
    expect(no_confirma_accion).not.toHaveBeenCalled()
  })
})

describe('z-index y orden', () => {
  it('traer_al_frente y set_z_index_base recalculan las capas', () => {
    const a = m.mostrar_modal(Comp, 'a')
    m.mostrar_modal(Comp, 'b')
    m.traer_al_frente(a.code)
    expect(porTitulo('a').zIndex).toBe(Z_INDEX_BASE + 2 * Z_INDEX_STEP)
    m.set_z_index_base(5000)
    expect(porTitulo('a').zIndex).toBe(5000 + 2 * Z_INDEX_STEP)
  })
})

describe('mostrar_alerta', () => {
  it('apila varias alertas', () => {
    m.mostrar_alerta('1', { titulo: 'uno' })
    m.mostrar_alerta('2', { titulo: 'dos' })
    expect(activos().map((x) => x.titulo)).toEqual(['uno', 'dos'])
  })

  it('"Aceptar" cierra la alerta aunque la pila se haya reordenado', () => {
    m.mostrar_alerta('x', { titulo: 'alerta' })
    const alerta = porTitulo('alerta')
    m.mostrar_modal(Comp, 'otro')
    boton(alerta, 'Aceptar')
    expect(activos().map((x) => x.titulo)).toEqual(['otro'])
  })

  it('un tipo desconocido se trata como info', () => {
    m.mostrar_alerta('x', 'raro')
    expect(activos()[0].config_modal.cssClass).toContain('gmm-alerta-info')
  })
})

describe('mostrar_confirm', () => {
  const abrir = () => {
    const params = { title: 'c', text: 't', confirmar_accion: vi.fn(), no_confirma_accion: vi.fn() }
    m.mostrar_confirm(params)
    return { params, modal: porTitulo('c') }
  }

  it('"Sí" solo confirma y "No" solo rechaza', () => {
    const si = abrir()
    boton(si.modal, 'Sí')
    expect(si.params.confirmar_accion).toHaveBeenCalledTimes(1)
    expect(si.params.no_confirma_accion).not.toHaveBeenCalled()

    const no = abrir()
    boton(no.modal, 'No')
    expect(no.params.no_confirma_accion).toHaveBeenCalledTimes(1)
    expect(no.params.confirmar_accion).not.toHaveBeenCalled()
    expect(activos()).toHaveLength(0)
  })

  it('cerrar por código rechaza una sola vez', () => {
    const { params, modal } = abrir()
    const code = modal.code
    m.ocultar_modal(code)
    m.ocultar_modal(code)
    expect(params.no_confirma_accion).toHaveBeenCalledTimes(1)
  })

  it('ocultar_modal() sin código no ejecuta callbacks', () => {
    const { params } = abrir()
    m.ocultar_modal()
    expect(params.no_confirma_accion).not.toHaveBeenCalled()
    expect(params.confirmar_accion).not.toHaveBeenCalled()
  })

  it('no modifica params', () => {
    const params = { title: 'c', text: 't', confirmar_accion: () => {} }
    m.mostrar_confirm(params)
    expect(Object.keys(params)).toEqual(['title', 'text', 'confirmar_accion'])
  })
})
