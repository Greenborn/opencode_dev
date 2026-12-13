/** Error con el estado HTTP que lo causó. */
export function errorHttp(status, mensaje) {
  return Object.assign(new Error(mensaje), { status })
}

/**
 * Evita una ráfaga de pedidos con un token vencido: el SSO bloquea la IP tras
 * unos pocos tokens rechazados y una grilla puede pedir decenas de imágenes.
 * Un solo pedido prueba el token; si lo rechazan, los demás no llegan a salir.
 * El resultado vale `vigenciaMs` y después se vuelve a probar.
 */
export function crearPortero({ vigenciaMs = 60_000, ahora = Date.now } = {}) {
  let token = null
  let resultado = null // { aceptado, en }
  let prueba = null

  const anotar = (bearer, respuesta) => {
    // Un 403 o un 404 también indican que el token es válido; un 429 o un 5xx no dicen nada.
    const { status } = respuesta
    if (bearer === token && (status === 401 || status < 429)) resultado = { aceptado: status !== 401, en: ahora() }
    return respuesta
  }

  return async function pedir(bearer, hacer) {
    if (bearer !== token) {
      token = bearer
      resultado = null
      prueba = null
    }
    while (bearer === token && prueba) await prueba
    const vigente = bearer === token && resultado && ahora() - resultado.en < vigenciaMs
    if (vigente && !resultado.aceptado) throw errorHttp(401, 'La sesión fue rechazada')
    if (vigente || bearer !== token) return anotar(bearer, await hacer())

    let terminar
    const propia = new Promise((resolver) => { terminar = resolver })
    prueba = propia
    try {
      return anotar(bearer, await hacer())
    } finally {
      if (prueba === propia) prueba = null
      terminar()
    }
  }
}
