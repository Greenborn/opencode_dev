// Hook para acoplar acciones al menú contextual desde cualquier parte de la aplicación.
import { shallowRef } from 'vue'

// Devuelve { acciones, registrar }. `acciones` se pasa a la prop `menuContextual`.
export function crearMenuContextual(iniciales = []) {
  const acciones = shallowRef([...iniciales])
  // Acepta una acción o una lista y devuelve la función que las quita.
  function registrar(nuevas) {
    const lista = [].concat(nuevas)
    acciones.value = [...acciones.value, ...lista]
    return () => { acciones.value = acciones.value.filter((a) => !lista.includes(a)) }
  }
  return { acciones, registrar }
}
