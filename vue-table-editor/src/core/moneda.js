/**
 * Interpreta un importe escrito o ya formateado ("$ -1.234,56", "10.75", "1.234").
 * Con coma, los puntos son miles y la coma es decimal. Sin coma, un único punto
 * seguido de 1 o 2 dígitos es decimal; en otro caso los puntos son miles.
 * @returns {number} NaN si no hay un importe reconocible.
 */
export function parsearMoneda(texto) {
  const limpio = String(texto)
    .replace(/\p{L}+\./gu, '') // puntos de abreviaturas ("Bs. 10")
    .replace(/[^0-9.,-]/g, '')
    .replace(/[.,]-$/, '') // "100.-"
  const negativo = limpio.startsWith('-') || limpio.endsWith('-')
  let numero = limpio.replace(/^-|-$/g, '')
  if (!/\d/.test(numero)) return NaN
  if (numero.includes(',')) numero = numero.replace(/\./g, '').replace(',', '.')
  else if (!/^\d*\.\d{1,2}$/.test(numero)) numero = numero.replace(/\./g, '')
  const valor = Number(numero)
  return negativo ? -valor : valor
}
