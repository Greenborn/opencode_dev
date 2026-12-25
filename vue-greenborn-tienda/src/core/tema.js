const COLOR = /^#[0-9a-fA-F]{6}$/
const FUENTE = /^[A-Za-z0-9 ,'"_-]+$/
const RADIO = /^\d+(\.\d+)?(px|rem|em|%)?$/

export const aRgb = (color) => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16))

/** Luminancia relativa WCAG. */
function luminancia(color) {
  const [r, g, b] = aRgb(color).map((c) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** Relación de contraste WCAG entre dos colores `#rrggbb` (de 1 a 21). */
export function relacionContraste(a, b) {
  const [claro, oscuro] = [luminancia(a), luminancia(b)].sort((x, y) => y - x)
  return (claro + 0.05) / (oscuro + 0.05)
}

/** Negro o blanco, el que más contraste con `color`. */
export const colorContraste = (color) => (luminancia(color) > 0.179 ? '#000000' : '#ffffff')

export const CONTRASTE_MINIMO = 4.5

/** Los colores del tema se usan como texto sobre blanco: devuelve el problema o `null`. */
export function errorContraste(color) {
  const relacion = relacionContraste(color, '#ffffff')
  if (relacion >= CONTRASTE_MINIMO) return null
  const texto = (Math.floor(relacion * 10) / 10).toFixed(1).replace('.', ',')
  return `Contraste insuficiente sobre fondo blanco (${texto}:1; mínimo 4,5:1). Elegí un color más oscuro.`
}

export const oscurecer = (color, factor = 0.85) =>
  `#${aRgb(color).map((c) => Math.round(c * factor).toString(16).padStart(2, '0')).join('')}`

/** Aplica `config.tema` como variables CSS de Bootstrap. Un valor inválido se registra y se omite. */
export function aplicarTema(tema, raiz = document.documentElement) {
  const poner = (nombre, valor) => raiz.style.setProperty(nombre, valor)
  const validar = (clave, patron) => {
    const valor = tema[clave]
    if (typeof valor === 'string' && patron.test(valor)) return true
    console.error(`[tienda] tema.${clave} inválido, se omite:`, valor)
    return false
  }
  for (const [clave, variante] of [['colorPrimario', 'primary'], ['colorSecundario', 'secondary']]) {
    if (!validar(clave, COLOR)) continue
    const color = tema[clave]
    poner(`--bs-${variante}`, color)
    poner(`--bs-${variante}-rgb`, aRgb(color).join(', '))
    poner(`--tienda-${variante}-texto`, colorContraste(color))
    poner(`--tienda-${variante}-hover`, oscurecer(color))
    if (variante === 'primary') {
      poner('--bs-link-color', color)
      poner('--bs-link-color-rgb', aRgb(color).join(', '))
      poner('--bs-link-hover-color', oscurecer(color))
    }
  }
  if (validar('fuente', FUENTE)) poner('--bs-body-font-family', tema.fuente)
  if (validar('radioBorde', RADIO)) poner('--bs-border-radius', tema.radioBorde)
}
