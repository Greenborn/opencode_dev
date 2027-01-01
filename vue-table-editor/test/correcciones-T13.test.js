import { describe, it, expect, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { montar, datos, columna, capturarConsola } from './util.js'

const d = datos([{ id: 1, activo: 1 }, { id: 2, activo: 0 }], [{ field: 'activo', headerName: 'Activo', type: 'boolean' }])
const avisos = (c) => c.log.mock.calls.filter((a) => String(a[0]).includes('se ignora'))

describe('T13: formateador ignorado por el tipo', () => {
  it('avisa una vez por campo y no cambia lo mostrado', async () => {
    const consola = capturarConsola()
    const formatter = vi.fn(() => 'otro')
    const w = await montar({ data: d, config: { valueFormatters: { activo: formatter } } })
    w.vm.applyConfig()
    await flushPromises()
    expect(columna(w, 'activo')).toEqual(['Sí', 'No'])
    expect(formatter).not.toHaveBeenCalled()
    expect(avisos(consola)).toHaveLength(1)
    expect(consola.warn).not.toHaveBeenCalled()
  })

  it('sin formateador no hay aviso', async () => {
    const consola = capturarConsola()
    await montar({ data: d })
    expect(avisos(consola)).toHaveLength(0)
  })
})
