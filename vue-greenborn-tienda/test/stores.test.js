import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { useCarritoStore } from '../src/stores/carrito.js'
import { CLAVE_BORRADOR, useCheckoutStore } from '../src/stores/checkout.js'
import { montar } from './util.js'

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})

function conStore(usar, opciones) {
  let store
  montar(defineComponent({ setup() { store = usar(); return () => h('div') } }), opciones)
  return store
}

describe('carrito', () => {
  it('crea el carrito de invitado una vez y manda su token', async () => {
    const http = {
      post: vi.fn(async (ruta) => (ruta === '/carrito' ? { token: 'abc', carrito: { items: [], unidades: 0 } } : { items: [{ id: 1, cantidad: 2 }], unidades: 2 })),
    }
    const carrito = conStore(useCarritoStore, { http })
    await carrito.agregar(5, 2)
    await carrito.agregar(5, 1)
    expect(http.post.mock.calls.map((c) => c[0])).toEqual(['/carrito', '/carrito/items', '/carrito/items'])
    expect(http.post.mock.calls[1][2].cabeceras['X-Carrito-Token']).toBe('abc')
    expect(carrito.cantidadTotal).toBe(2)
    expect(localStorage.getItem('tienda_carrito_token')).toBe('abc')
  })

  it('si el carrito venció al agregar, crea otro y reintenta', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    localStorage.setItem('tienda_carrito_token', 'viejo')
    const post = vi.fn(async (ruta, _cuerpo, opciones) => {
      if (ruta === '/carrito') return { token: 'nuevo', carrito: { items: [], unidades: 0 } }
      if (opciones.cabeceras['X-Carrito-Token'] === 'viejo') throw Object.assign(new Error('venció'), { http: 404 })
      return { items: [{ id: 1, cantidad: 1 }], unidades: 1 }
    })
    const carrito = conStore(useCarritoStore, { http: { post } })
    await carrito.agregar(5, 1)
    expect(carrito.token).toBe('nuevo')
    expect(carrito.cantidadTotal).toBe(1)
  })

  it('olvida un carrito que ya no existe', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    localStorage.setItem('tienda_carrito_token', 'viejo')
    const carrito = conStore(useCarritoStore, { http: { get: async () => { throw Object.assign(new Error('no'), { http: 404 }) } } })
    await carrito.cargar()
    expect(carrito.token).toBe(null)
    expect(localStorage.getItem('tienda_carrito_token')).toBe(null)
  })
})

describe('checkout', () => {
  it('no guarda documentos ni datos fiscales', async () => {
    const checkout = conStore(useCheckoutStore)
    checkout.borrador.contacto = { email: 'a@b.com', numero_documento: '30111222' }
    checkout.borrador.entrega = { calle: 'Mitre', cuit: '20-1' }
    checkout.facturacion = { numero_documento: '30111222' }
    checkout.borrador.facturacion = { numero_documento: '30111222' }
    await nextTick()
    const guardado = sessionStorage.getItem(CLAVE_BORRADOR)
    expect(guardado).toContain('a@b.com')
    expect(guardado).not.toMatch(/30111222|cuit|facturacion|documento/)
  })

  it('mantiene la clave de idempotencia hasta renovarla', () => {
    const checkout = conStore(useCheckoutStore)
    const primera = checkout.claveIdempotencia()
    expect(checkout.claveIdempotencia()).toBe(primera)
    checkout.renovarClave()
    expect(checkout.claveIdempotencia()).not.toBe(primera)
  })
})
