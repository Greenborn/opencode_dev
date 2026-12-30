// Botones propios de la barra de herramientas.
import { crearMenuContextual } from './menuContextual.js'

// Devuelve { botones, registrar }. `botones` se pasa a la prop `botones`.
export function crearBotonesBarra(iniciales = []) {
  const { acciones, registrar } = crearMenuContextual(iniciales)
  return { botones: acciones, registrar }
}

// Aplica el contexto { seleccionado, carpetaActual }: descarta los no visibles y los separadores sobrantes.
export function resolverBotones(botones, contexto) {
  const valor = (v) => (typeof v === 'function' ? v(contexto) : v)
  const resultado = []
  for (const b of botones) {
    if (b.visible !== undefined && !valor(b.visible)) continue
    if (b.separador) {
      if (resultado.length && !resultado[resultado.length - 1].separador) resultado.push({ separador: true })
      continue
    }
    resultado.push({
      ...b,
      etiqueta: b.texto ? undefined : b.titulo,
      deshabilitado: Boolean(valor(b.deshabilitado)),
      presionado: b.presionado === undefined ? undefined : Boolean(valor(b.presionado)),
      separador: false,
    })
  }
  if (resultado.length && resultado[resultado.length - 1].separador) resultado.pop()
  return resultado
}
