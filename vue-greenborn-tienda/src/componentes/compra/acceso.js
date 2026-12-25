/** Acceso al pedido y salida hacia el pago. */

const clavePedido = (codigo) => `tienda_pedido_acceso_${codigo}`

/**
 * El token de acceso se guarda solo en sessionStorage (por pestaña, se borra al
 * cerrarla): la vuelta de Mercado Pago llega sin el fragmento `#t=`.
 */
export function guardarAcceso(codigo, token) {
  try {
    sessionStorage.setItem(clavePedido(codigo), token)
  } catch (error) {
    console.error('[tienda] no se pudo guardar el acceso al pedido:', error)
  }
}

export function leerAcceso(codigo) {
  try {
    return sessionStorage.getItem(clavePedido(codigo))
  } catch (error) {
    console.error('[tienda] no se pudo leer el acceso al pedido:', error)
    return null
  }
}

export const urlPagoValida = (url) => typeof url === 'string' && /^https?:\/\//i.test(url)

/** Objeto para poder sustituir la navegación externa en las pruebas. */
export const navegacion = { ir: (url) => window.location.assign(url) }

export const claveNueva = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('')
