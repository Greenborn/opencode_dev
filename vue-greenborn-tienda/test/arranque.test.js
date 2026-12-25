import { describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { arrancarTienda } from '../src/core/arranque.js'
import { configPrueba } from './util.js'

describe('arranque', () => {
  it('muestra el error y reintenta', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const elemento = document.createElement('div')
    const get = vi.fn().mockRejectedValueOnce(new Error('caído')).mockResolvedValue(configPrueba())
    const montar = vi.fn()
    await expect(arrancarTienda({ elemento, http: { get }, montar })).resolves.toBe(false)
    expect(elemento.textContent).toContain('caído')
    expect(montar).not.toHaveBeenCalled()
    elemento.querySelector('button').click()
    await flushPromises()
    expect(montar).toHaveBeenCalledOnce()
  })
})
