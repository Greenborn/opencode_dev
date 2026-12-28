import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { h, nextTick, onUnmounted } from 'vue'
import ModalContainer from '../src/components/ModalContainer.vue'
import { useModal } from '../src/composables/useModal.js'

const m = useModal()
const $ = (sel) => document.body.querySelector(sel)
const $$ = (sel) => [...document.body.querySelectorAll(sel)]

enableAutoUnmount(afterEach)
beforeEach(async () => {
  m.ocultar_modal()
  mount(ModalContainer, { attachTo: document.body })
  await nextTick()
})

describe('ModalContainer', () => {
  it('minimizar oculta sin desmontar y conserva el estado', async () => {
    const desmontado = vi.fn()
    const Form = {
      setup() {
        onUnmounted(desmontado)
        return () => h('input', { id: 'campo' })
      },
    }
    const { code } = m.mostrar_modal(Form, 'f', {}, { minimizable: true })
    await nextTick()
    $('#campo').value = 'escrito'

    $('.gmm-header-minimize').click()
    await nextTick()
    expect($('.gmm-layer').style.display).toBe('none')
    expect($('.gmm-taskbar-item').textContent).toContain('f')

    m.restaurar(code)
    await nextTick()
    expect($('.gmm-layer').style.display).toBe('')
    expect($('#campo').value).toBe('escrito')
    expect(desmontado).not.toHaveBeenCalled()
  })

  it('reordenar la pila no mueve nodos en el DOM', async () => {
    const a = m.mostrar_modal({ render: () => null }, 'a')
    m.mostrar_modal({ render: () => null }, 'b')
    await nextTick()
    const antes = $$('.gmm-layer')
    m.traer_al_frente(a.code)
    await nextTick()
    expect($$('.gmm-layer')).toEqual(antes)
    expect(Number(antes[0].style.zIndex)).toBeGreaterThan(Number(antes[1].style.zIndex))
  })

  it('la × de una confirmación ejecuta no_confirma_accion', async () => {
    const no_confirma_accion = vi.fn()
    m.mostrar_confirm({ title: 'c', text: 't', confirmar_accion: vi.fn(), no_confirma_accion })
    await nextTick()
    $('.gmm-header-close').click()
    expect(no_confirma_accion).toHaveBeenCalledTimes(1)
  })

  it('dismissableMask cierra al hacer clic en el fondo', async () => {
    m.mostrar_modal({ render: () => null }, 'x', {}, { dismissableMask: true })
    await nextTick()
    $('.gmm-overlay').click()
    await nextTick()
    expect($('.gmm-layer')).toBeNull()
  })

  it('por defecto no interpreta HTML y con html: true sí', async () => {
    m.mostrar_alerta('<b>x</b>')
    await nextTick()
    expect($('.gmm-dialog-confirm').textContent).toBe('<b>x</b>')
    m.ocultar_modal()
    await nextTick()
    m.mostrar_alerta('<b>x</b>', { html: true })
    await nextTick()
    expect($('.gmm-dialog-confirm b')).toBeTruthy()
  })

  it('con html: true sanitiza alertas y confirmaciones', async () => {
    const texto = '<b style="color: red">x</b><img src=x onerror=alert(1)><script>alert(1)</script>'
    for (const abrir of [
      () => m.mostrar_alerta(texto, { html: true }),
      () => m.mostrar_confirm({ title: 'c', text: texto, html: true, confirmar_accion: vi.fn() }),
    ]) {
      abrir()
      await nextTick()
      expect($('.gmm-dialog-confirm b').getAttribute('style')).toBe('color: red')
      expect($('.gmm-dialog-confirm script')).toBeNull()
      expect($('.gmm-dialog-confirm img').attributes).toHaveLength(0)
      m.ocultar_modal()
      await nextTick()
    }
  })

  it('texto_plano no interpreta HTML', async () => {
    m.mostrar_alerta('<b>x</b>', { texto_plano: true })
    await nextTick()
    expect($('.gmm-dialog-confirm').textContent).toBe('<b>x</b>')
    expect($('.gmm-dialog-confirm b')).toBeNull()
  })

  // jsdom no calcula layout ni herencia de estilos: se verifica la regla en la hoja.
  it('la taskbar recupera pointer-events', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/styles/modal.css'), 'utf8')
    expect(css.match(/\.gmm-taskbar \{[^}]*\}/)[0]).toContain('pointer-events: auto')
  })
})
