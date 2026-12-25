import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { useTienda } from '../core/contexto.js'

export const CLAVE_TOKEN_CARRITO = 'tienda_carrito_token'

function leerToken() {
  try {
    return localStorage.getItem(CLAVE_TOKEN_CARRITO)
  } catch (error) {
    console.error('[tienda] no se pudo leer el carrito guardado:', error)
    return null
  }
}

/**
 * Carrito. `carrito` es la respuesta del back: `{ items, unidades, cupon, cupon_codigo,
 * totales, avisos }`. `POST /carrito` devuelve `{ token?, carrito }` (token solo de invitado).
 */
export const useCarritoStore = defineStore('tienda-carrito', () => {
  const { http, sso } = useTienda()
  const token = ref(leerToken())
  const carrito = ref(null)
  const cargando = ref(false)
  const abierto = ref(false)
  const items = computed(() => carrito.value?.items ?? [])
  const avisos = computed(() => carrito.value?.avisos ?? [])
  const totales = computed(() => carrito.value?.totales ?? null)
  const cantidadTotal = computed(() => carrito.value?.unidades ?? 0)

  function guardarToken(valor) {
    token.value = valor
    try {
      if (valor) localStorage.setItem(CLAVE_TOKEN_CARRITO, valor)
      else localStorage.removeItem(CLAVE_TOKEN_CARRITO)
    } catch (error) {
      console.error('[tienda] no se pudo guardar el carrito:', error)
    }
  }

  const opciones = () => ({ cabeceras: token.value ? { 'X-Carrito-Token': token.value } : {} })

  function olvidar() {
    guardarToken(null)
    carrito.value = null
  }

  async function ejecutar(accion) {
    cargando.value = true
    try {
      const data = await accion()
      carrito.value = data
      return data
    } finally {
      cargando.value = false
    }
  }

  /** `params`: `{ medio_pago_codigo }` opcional, para ver el ajuste del medio. */
  async function cargar(params = {}) {
    if (!token.value && !sso.isAuthenticated.value) return null
    try {
      return await ejecutar(() => http.get('/carrito', { ...opciones(), params }))
    } catch (error) {
      if (error.http !== 404) throw error
      console.warn('[tienda] el carrito guardado ya no existe:', error.message)
      olvidar()
      return null
    }
  }

  async function asegurar() {
    if (token.value || sso.isAuthenticated.value) return
    const nuevo = await http.post('/carrito', {})
    guardarToken(nuevo.token)
    carrito.value = nuevo.carrito
  }

  async function agregar(variante_id, cantidad) {
    const sumar = async () => {
      await asegurar()
      return ejecutar(() => http.post('/carrito/items', { variante_id, cantidad }, opciones()))
    }
    try {
      return await sumar()
    } catch (error) {
      if (error.http !== 404 || !token.value || sso.isAuthenticated.value) throw error
      console.warn('[tienda] el carrito venció, se crea otro:', error.message)
      olvidar()
      return sumar()
    }
  }

  return {
    token,
    carrito,
    cargando,
    abierto,
    items,
    totales,
    avisos,
    cantidadTotal,
    cargar,
    agregar,
    olvidar,
    cambiar: (id, cantidad) => ejecutar(() => http.put(`/carrito/items/${id}`, { cantidad }, opciones())),
    quitar: (id) => ejecutar(() => http.delete(`/carrito/items/${id}`, opciones())),
    ponerCupon: (codigo) => ejecutar(() => http.put('/carrito/cupon', { codigo }, opciones())),
    quitarCupon: () => ejecutar(() => http.delete('/carrito/cupon', opciones())),
    /** Tras iniciar sesión: une el carrito de invitado con el de la cuenta. */
    async fusionar() {
      if (!token.value) return cargar()
      const data = await ejecutar(() => http.post('/mi/carrito/fusionar', {}, opciones()))
      guardarToken(null)
      return data
    },
  }
})
