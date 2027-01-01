import { describe, it, expect, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { montar, datos, boton } from './util.js'

const d = datos(Array.from({ length: 200 }, (_, i) => ({ id: i + 1, name: 'n' + i })))
const info = (w) => w.find('.te-page-info').text()

describe('T01: applyConfig no pisa el tamaño de página elegido', () => {
  it('conserva la elección y sólo aplica un config.pageSize distinto', async () => {
    const w = await montar({ data: d, config: { pageSize: 25 } })
    expect(info(w)).toContain('1 a 25 de 200')
    await w.find('.te-paginator select').setValue(50)
    w.vm.applyConfig()
    await flushPromises()
    expect(info(w)).toContain('1 a 50 de 200')
    await w.setProps({ config: { ...w.props('config'), pageSize: 100 } })
    w.vm.applyConfig()
    await flushPromises()
    expect(info(w)).toContain('1 a 100 de 200')
  })
})
