import { ref, shallowRef } from 'vue'

/** Carga de datos para `EstadoCarga`: descarta respuestas viejas y conserva lo mostrado al recargar. */
export function useRecurso(contexto, pedir) {
  const datos = shallowRef(null)
  const cargando = ref(false)
  const error = shallowRef(null)
  let turno = 0

  async function cargar() {
    turno += 1
    const propio = turno
    cargando.value = true
    error.value = null
    try {
      const nuevo = await pedir()
      if (propio === turno) datos.value = nuevo
    } catch (e) {
      console.error(`[tienda] ${contexto}:`, e)
      if (propio === turno) error.value = e
    } finally {
      if (propio === turno) cargando.value = false
    }
  }

  return { datos, cargando, error, cargar }
}
