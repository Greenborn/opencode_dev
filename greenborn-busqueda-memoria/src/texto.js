'use strict'

// Caracteres de sintaxis que se descartan tanto del índice como del término buscado,
// para que un nombre que los contenga ("1/2 kg", "(x6)") siga siendo encontrable.
const CARACTERES_SINTAXIS = /[;{}()*\/\\`'"]/g

// Minúsculas, sin diacríticos (la ñ se conserva), separadores '-' y '_' como espacio,
// espacios colapsados. Debe aplicarse igual al índice y al término.
function normalizar(texto) {
  return String(texto || '').normalize('NFD')
    .replace(/([^ǹ-ͯ]|n(?!̃(?![̀-ͯ])))[̀-ͯ]+/gi, '$1')
    .normalize().toLowerCase()
    .replace(CARACTERES_SINTAXIS, '')
    .replace(/[-_]/g, ' ')
    .replace(/\s+/g, ' ').trim()
}

// Divide el término en palabras normalizadas, sin repetir.
// quitarVacias: descarta palabrasVacias; si no queda ninguna, usa todas.
// Tope de maxPalabras.
function tokenizar(termino, opciones = {}) {
  const {
    palabrasVacias = [],
    maxPalabras = 5,
    quitarVacias = true,
    normalizar: normalizarFn = normalizar,
  } = opciones
  const unicas = [...new Set(normalizarFn(termino).split(' ').filter(p => p.length > 0))]
  if (unicas.length === 0) return []
  if (!quitarVacias) return unicas.slice(0, maxPalabras)
  const vacias = new Set(palabrasVacias)
  const sinVacias = unicas.filter(p => !vacias.has(p))
  const base = sinVacias.length > 0 ? sinVacias : unicas
  return base.slice(0, maxPalabras)
}

module.exports = { normalizar, tokenizar }
