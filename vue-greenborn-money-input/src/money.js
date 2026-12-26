// Lógica pura del campo de moneda. El texto "crudo" es independiente del locale:
// sólo dígitos y "," como marca decimal, sin separadores de miles ("1234,5").

export const LOCALE_POR_DEFECTO = 'es-AR'
// Dígitos totales con los que un Number conserva la precisión
const DIGITOS_PRECISOS = 15
const MAX_DECIMALES = 6

// Con 2 decimales son 13 dígitos enteros
export function maxEnterosPorPrecision(decimales) {
  return DIGITOS_PRECISOS - decimales
}

function separadoresDeLocale(locale) {
  try {
    // Un locale bien formado pero desconocido no lanza: Intl usaría el del sistema
    if (Intl.NumberFormat.supportedLocalesOf(locale).length) {
      const partes = new Intl.NumberFormat(locale, { numberingSystem: 'latn' }).formatToParts(1234567.5)
      return {
        miles: partes.find((p) => p.type === 'group').value,
        decimal: partes.find((p) => p.type === 'decimal').value,
      }
    }
    console.error(`[GbMoneyInput] locale no soportado "${locale}", se usa ${LOCALE_POR_DEFECTO}`)
  } catch (error) {
    console.error(`[GbMoneyInput] locale inválido "${locale}", se usa ${LOCALE_POR_DEFECTO}:`, error)
  }
  return { miles: '.', decimal: ',' }
}

const esSeparador = (s) => typeof s === 'string' && s.length === 1 && !/[\d\-]/.test(s)

// Combina el locale con los valores que lo sobrescriben
export function resolverFormato({ locale = LOCALE_POR_DEFECTO, separadorMiles, separadorDecimal, decimales = 2 } = {}) {
  const base = separadoresDeLocale(locale)
  let decimal = base.decimal
  let miles = base.miles

  if (separadorDecimal !== undefined) {
    if (esSeparador(separadorDecimal)) decimal = separadorDecimal
    else console.error('[GbMoneyInput] separadorDecimal inválido, se ignora:', separadorDecimal)
  }
  if (separadorMiles !== undefined) {
    // '' = sin separador de miles
    if (separadorMiles === '' || (esSeparador(separadorMiles) && separadorMiles !== decimal)) miles = separadorMiles
    else console.error('[GbMoneyInput] separadorMiles inválido o igual al decimal, se ignora:', separadorMiles)
  }
  // Si sólo se cambió el decimal y coincide con el de miles, se intercambian
  if (miles === decimal) miles = base.decimal === decimal ? base.miles : base.decimal

  let cantidad = decimales
  if (!Number.isInteger(cantidad) || cantidad < 0 || cantidad > MAX_DECIMALES) {
    console.error(`[GbMoneyInput] decimales debe ser un entero entre 0 y ${MAX_DECIMALES}, se usa 2:`, decimales)
    cantidad = 2
  }
  return { miles, decimal, decimales: cantidad }
}

export const FORMATO_AR = { miles: '.', decimal: ',', decimales: 2 }

// Texto visible (según el formato) a crudo
export function aCrudo(texto, { miles, decimal }) {
  const sinMiles = miles ? texto.split(miles).join('') : texto
  return [...sinMiles].map((c) => (c === decimal ? ',' : /\d/.test(c) ? c : '')).join('')
}

// Lleva cualquier valor externo a Number (>= 0, con los decimales del formato) o null
export function normalizar(valor, decimales = 2) {
  let numero = valor
  if (typeof valor === 'string') numero = valor.trim() === '' ? null : Number(valor)
  if (typeof numero !== 'number' || !Number.isFinite(numero) || numero < 0) return null
  const redondeado = Number(numero.toFixed(decimales))
  return redondeado >= 10 ** maxEnterosPorPrecision(decimales) ? null : redondeado
}

// Los enteros se muestran sin decimales en cero para poder seguir agregando dígitos al final
export function numeroACrudo(numero, decimales = 2) {
  if (numero === null) return ''
  return numero.toFixed(decimales).replace('.', ',').replace(/,0+$/, '')
}

export function crudoANumero(crudo) {
  if (!crudo) return null
  return Number(crudo.replace(',', '.'))
}

export function formatear(crudo, { miles, decimal } = FORMATO_AR) {
  const [entera, fraccion] = crudo.split(',')
  const agrupada = entera.replace(/\B(?=(\d{3})+(?!\d))/g, () => miles)
  return fraccion === undefined ? agrupada : `${agrupada}${decimal}${fraccion}`
}

// Posición en el texto formateado que deja `cantidad` caracteres crudos detrás
export function posicionFormateada(formateado, cantidad, { miles } = FORMATO_AR) {
  let pos = 0
  while (pos < formateado.length && cantidad > 0) {
    if (formateado[pos] !== miles) cantidad--
    pos++
  }
  return pos
}

// Arma "entera,fraccion" si la fracción entra en los decimales (los ceros sobrantes se descartan)
function unir(entera, fraccion, decimales) {
  if (/[^0]/.test(fraccion.slice(decimales))) return null
  return decimales ? `${entera},${fraccion.slice(0, decimales)}` : entera
}

// Convierte un texto pegado o soltado a fragmento crudo.
// Devuelve '' si no hay nada para insertar y null si es negativo o ambiguo.
export function interpretarPegado(original, { miles, decimal, decimales } = FORMATO_AR) {
  if (/\d[eE][+-]?\d/.test(original)) return null
  let texto = original
    .replace(/\p{L}+\./gu, '') // abreviaturas: "Rs. 500"
    .replace(/[.,]\s*[-–—]+\s*$/, '') // "$ 500.-"
  if (/[-−–—]/.test(texto) && /\d/.test(texto)) return null
  // Los separadores propios distintos de "." y "," se traducen antes de limpiar
  if (miles && !'.,'.includes(miles)) texto = texto.split(miles).join('')
  const nativo = '.,'.includes(decimal) ? decimal : ','
  if (!'.,'.includes(decimal)) texto = texto.split(decimal).join(nativo)
  let t = texto.replace(/[^\d.,]/g, '')
  if (nativo !== '.') t = t.replace(/\.+$/, '') // punto final de una oración
  if (!/[\d,]/.test(t) && !(nativo === '.' && /\d/.test(t))) return ''

  const ultimoPunto = t.lastIndexOf('.')
  const ultimaComa = t.lastIndexOf(',')

  if (ultimoPunto >= 0 && ultimaComa >= 0) {
    // El último separador es el decimal
    const formato = ultimaComa > ultimoPunto
      ? /^(\d{1,3}(?:\.\d{3})+),(\d*)$/
      : /^(\d{1,3}(?:,\d{3})+)\.(\d*)$/
    const partes = t.match(formato)
    return partes ? unir(partes[1].replace(/[.,]/g, ''), partes[2], decimales) : null
  }

  const unico = t.match(/^(\d*)([.,])(\d*)$/)
  const esDecimalLargo = unico && unico[2] === nativo && decimales >= 3 && unico[3].length <= decimales
  // Un único tipo de separador: primero como miles ("1.500", "1,234", "1.234.567")
  if (!esDecimalLargo && (/^[1-9]\d{0,2}(\.\d{3})+$/.test(t) || /^[1-9]\d{0,2}(,\d{3})+$/.test(t))) {
    return t.replace(/[.,]/g, '')
  }
  if (/^\d+$/.test(t)) return t
  if (!unico || unico[3].length > Math.max(decimales, 2)) return null
  return unir(unico[1], unico[3], decimales)
}

/**
 * Arma el crudo resultante de una edición. `texto` está en el formato visible y
 * `cursor` es una posición dentro de él. Devuelve null si la edición se rechaza.
 */
export function construir(texto, cursor, { previo, maxEnteros, comaDePunto = false, formato = FORMATO_AR }) {
  const { decimales } = formato
  let limpio = aCrudo(texto, formato)
  let restantes = aCrudo(texto.slice(0, cursor), formato).length
  if (limpio.split(',').length > 2) return null

  let [entera, fraccion] = limpio.split(',')

  // "1.500" tipeado: el separador de miles que se había tomado como decimal
  if (comaDePunto && decimales < 3 && fraccion?.length === 3 && cursor === texto.length && Number(entera) > 0) {
    entera += fraccion
    fraccion = undefined
    restantes--
  }
  if (fraccion !== undefined && (!decimales || fraccion.length > decimales)) return null

  const sinCeros = entera.replace(/^0+(?=\d)/, '')
  restantes -= Math.min(entera.length - sinCeros.length, restantes)
  entera = sinCeros
  if (fraccion !== undefined && !entera) {
    entera = '0'
    if (restantes) restantes++
  }

  const tope = maxEnterosPorPrecision(decimales)
  const limite = maxEnteros > 0 ? Math.min(maxEnteros, tope) : tope
  const enterosPrevios = previo.split(',')[0].length
  // Un valor que ya excede el límite se puede borrar o reducir, pero no crecer
  if (entera.length > limite && entera.length > enterosPrevios) return null

  limpio = fraccion === undefined ? entera : `${entera},${fraccion}`
  return { crudo: limpio, cursor: restantes }
}
