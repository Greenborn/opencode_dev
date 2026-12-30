// Hook para acoplar acciones al menú contextual desde cualquier parte de la aplicación.
import { shallowRef } from 'vue'

// Resuelve las acciones aplicables a un ítem: filtra por tipo, evalúa `deshabilitada` y limpia separadores sobrantes.
export function accionesDe(definiciones, item) {
  const resultado = []
  for (const a of definiciones) {
    if (a.separador) {
      if (resultado.length && !resultado[resultado.length - 1].separador) resultado.push({ separador: true })
      continue
    }
    if (a.tipos && !a.tipos.includes(item.tipo)) continue
    resultado.push({
      id: a.id,
      texto: a.texto,
      icono: a.icono,
      peligro: Boolean(a.peligro),
      deshabilitada: Boolean(typeof a.deshabilitada === 'function' ? a.deshabilitada(item) : a.deshabilitada),
      ejecutar: a.ejecutar,
      separador: false,
    })
  }
  while (resultado.length && resultado[resultado.length - 1].separador) resultado.pop()
  return resultado
}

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
