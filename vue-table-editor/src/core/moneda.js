// Formatos numéricos aceptados (es-AR). Cualquier otra cosa devuelve NaN: nunca se interpreta a medias.
const MILES = /^[1-9]\d{0,2}(\.\d{3})+$/
const CON_COMA = /^([1-9]\d{0,2}(\.\d{3})+|\d*),\d+$/
const ENTERO = /^\d+$/
// Símbolos y códigos de moneda que pueden acompañar un importe.
const MONEDA = '(?:US\\$|U\\$S|AR\\$|R\\$|\\p{Sc}|ARS|USD|EUR|UYU|BRL|CLP|Bs\\.|S/)'
const PREFIJO = new RegExp(`^(-?)\\s*${MONEDA}\\s*`, 'iu')
const SUFIJO = new RegExp(`\\s*${MONEDA}$`, 'iu')

function separarSigno(texto) {
  const limpio = String(texto).trim()
  return limpio.startsWith('-') ? [-1, limpio.slice(1).trim()] : [1, limpio]
}

function convertir(numero, puntoDecimal) {
  if (ENTERO.test(numero)) return Number(numero)
  if (CON_COMA.test(numero)) return Number(numero.replace(/\./g, '').replace(',', '.'))
  if (MILES.test(numero)) return Number(numero.replace(/\./g, ''))
  if (puntoDecimal.test(numero)) return Number(numero)
  return NaN
}

/**
 * Número decimal: "10,5", "1.234,56", "10.5". Un punto seguido de grupos de 3 dígitos
 * ("1.234") son miles, salvo que empiece en cero ("0.125").
 * @returns {number} NaN si el texto completo no es un número.
 */
export function parsearNumero(texto) {
  const [signo, numero] = separarSigno(texto)
  return signo * convertir(numero, /^\d*\.\d+$/)
}

/**
 * Entero, con o sin separador de miles ("1234", "1.234"). Sin parte decimal.
 * @returns {number} NaN si el texto completo no es un entero.
 */
export function parsearEntero(texto) {
  const [signo, numero] = separarSigno(texto)
  if (!ENTERO.test(numero) && !MILES.test(numero)) return NaN
  return signo * Number(numero.replace(/\./g, ''))
}

/**
 * Importe escrito o ya formateado ("$ -1.234,56", "10.75", "1.234", "100.-"). Como parsearNumero,
 * pero el punto decimal admite 1 o 2 dígitos y se toleran símbolos o códigos de moneda.
 * @returns {number} NaN si no hay un importe reconocible.
 */
export function parsearMoneda(texto) {
  const sinMoneda = String(texto).trim()
    .replace(PREFIJO, '$1')
    .replace(SUFIJO, '')
    .replace(/[.,]-$/, '')
  const [signo, numero] = separarSigno(sinMoneda)
  return signo * convertir(numero, /^\d*\.\d{1,2}$/)
}
