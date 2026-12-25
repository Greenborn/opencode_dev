import { ref } from 'vue'

export function errorFormulario(mensaje) {
  const error = new Error(mensaje)
  error.name = 'ErrorFormulario'
  return error
}

/** Ejecuta una operación de formulario: evita el doble envío y deja el error en `error`. */
export function useEnvio(contexto) {
  const enviando = ref(false)
  const error = ref(null)
  async function enviar(operacion) {
    if (enviando.value) return false
    enviando.value = true
    error.value = null
    try {
      await operacion()
      return true
    } catch (e) {
      console.error(`[tienda] ${contexto}:`, e)
      error.value = e
      return false
    } finally {
      enviando.value = false
    }
  }
  return { enviando, error, enviar }
}
