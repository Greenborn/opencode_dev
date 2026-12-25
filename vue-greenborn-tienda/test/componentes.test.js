import { describe, expect, it, vi } from 'vitest'
import PrecioProducto from '../src/componentes/PrecioProducto.vue'
import TarjetaProducto from '../src/componentes/TarjetaProducto.vue'
import SelectorCantidad from '../src/componentes/SelectorCantidad.vue'
import { aplicarTema, colorContraste } from '../src/core/tema.js'
import { cantidadInicial } from '../src/core/formato.js'
import { configPrueba, montar } from './util.js'

const precio = { precio_cent: 150000, precio_lista_cent: 200000, precio_tachado_cent: null, promocion_nombre: '25 %', por_medio: [] }
const producto = { nombre: '<b>Remera</b>', slug: 'remera', marca: null, modo_venta: 'online', variante_id: 7, precio, precio_desde: false, disponibilidad: 'disponible', imagen_id: null, cantidad_minima: 1, multiplo: 1 }

describe('componentes', () => {
  it('PrecioProducto muestra precio y tachado', () => {
    const texto = montar(PrecioProducto, { props: { precio } }).text()
    expect(texto).toContain('1.500,00')
    expect(texto).toContain('2.000,00')
  })

  it('PrecioProducto sin precio pide ingresar si la tienda lo exige', () => {
    const config = configPrueba({ venta: { modo: 'online', mostrarPrecios: 'registrados' } })
    expect(montar(PrecioProducto, { config }).text()).toContain('Ingresá')
  })

  it('TarjetaProducto escapa el nombre y no ofrece agregar en modo catálogo', () => {
    const w = montar(TarjetaProducto, { props: { producto } })
    expect(w.text()).toContain('<b>Remera</b>')
    expect(w.find('button').text()).toBe('Agregar')
    const config = configPrueba({ venta: { modo: 'catalogo', mostrarPrecios: 'todos' } })
    expect(montar(TarjetaProducto, { props: { producto }, config }).find('button').exists()).toBe(false)
  })

  it('SelectorCantidad respeta el múltiplo', async () => {
    const w = montar(SelectorCantidad, { props: { modelValue: 6, min: 4, paso: 3 } })
    await w.find('button[aria-label^="Sumar"]').trigger('click')
    expect(w.emitted('update:modelValue')[0]).toEqual([9])
    expect(cantidadInicial({ cantidad_minima: 4, multiplo: 3 })).toBe(6)
  })

  it('el tema aplica variables y omite valores inválidos', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const raiz = document.createElement('div')
    aplicarTema({ ...configPrueba().tema, colorPrimario: '#ffee00', fuente: 'x; }' }, raiz)
    expect(raiz.style.getPropertyValue('--bs-primary-rgb')).toBe('255, 238, 0')
    expect(raiz.style.getPropertyValue('--bs-body-font-family')).toBe('')
    expect(colorContraste('#ffee00')).toBe('#000000')
    expect(console.error).toHaveBeenCalled()
  })
})
