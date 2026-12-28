import DOMPurify from 'dompurify'

/**
 * Sanitizador del modo `html: true` de alertas y confirmaciones: solo formato
 * (HTML y estilos inline), nada ejecutable. Todo lo que no está en estas listas
 * se elimina.
 */
const ETIQUETAS = [
  'p', 'br', 'hr', 'div', 'span', 'strong', 'em', 'b', 'i', 'u', 's', 'small', 'code', 'pre',
  'blockquote', 'ul', 'ol', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'a', 'img',
  'table', 'thead', 'tbody', 'tr', 'th', 'td',
]
const ATRIBUTOS = ['class', 'id', 'title', 'alt', 'colspan', 'rowspan', 'style', 'href', 'src']

const PROPIEDADES_CSS = new RegExp(
  '^(' +
    'color|background-color|font|font-(family|size|style|variant|weight)|line-height|letter-spacing|' +
    'text-(align|decoration|indent|transform)|vertical-align|white-space|word-break|list-style-type|' +
    '(margin|padding)(-(top|right|bottom|left))?|' +
    'border(-(top|right|bottom|left))?(-(color|style|width))?|border-(radius|collapse|spacing)|' +
    '((min|max)-)?(width|height)|display' +
  ')$'
)
const DISPLAY = /^(block|inline|inline-block|flex|inline-flex|list-item|table|table-row|table-cell|none)(\s*!important)?$/i
const FUNCIONES_CSS = ['rgb', 'rgba', 'hsl', 'hsla', 'calc', '']

/** Devuelve solo las declaraciones permitidas de un atributo `style`. */
function filtrar_estilo(estilo) {
  // Escapes, comentarios y reglas `@` permiten disfrazar valores: se descarta todo.
  if (/\\|\/\*|\*\/|@/.test(estilo)) return ''

  return estilo
    .split(';')
    .map((declaracion) => {
      const corte = declaracion.indexOf(':')
      if (corte < 0) return null
      const propiedad = declaracion.slice(0, corte).trim().toLowerCase()
      const valor = declaracion.slice(corte + 1).trim()
      if (!PROPIEDADES_CSS.test(propiedad)) return null
      if (!/^[a-z0-9 #%.,()'"!+*/-]+$/i.test(valor)) return null
      // Cada paréntesis debe ser de una función conocida (deja afuera url(), var(), etc.).
      const funciones = [...valor.matchAll(/([a-z0-9-]*)\s*\(/gi)]
      if (funciones.some(([, nombre]) => !FUNCIONES_CSS.includes(nombre.toLowerCase()))) return null
      if (propiedad === 'display' && !DISPLAY.test(valor)) return null
      return `${propiedad}: ${valor}`
    })
    .filter(Boolean)
    .join('; ')
}

// Se evalúan sobre el valor ya decodificado por el parser (entidades incluidas).
// Sin espacios, controles ni barras invertidas, para que no se pueda disfrazar un esquema.
const URL_ENLACE = /^(https?:\/\/|mailto:|tel:|\/(?!\/)|#)[^\u0000-\u0020\u007f\\]*$/i
const URL_IMAGEN = /^(https:\/\/[^\u0000-\u0020\u007f\\]+|data:image\/(png|jpeg|gif|webp);base64,[a-z0-9+/]+={0,2})$/i

let purificador = null

function crear_purificador() {
  // Instancia propia: los hooks no afectan al DOMPurify que use la aplicación.
  const purify = DOMPurify(window)

  purify.addHook('uponSanitizeAttribute', (nodo, datos) => {
    const { attrName, attrValue } = datos
    if (attrName === 'style') {
      datos.attrValue = filtrar_estilo(attrValue)
      if (!datos.attrValue) datos.keepAttr = false
    } else if (attrName === 'href') {
      if (nodo.nodeName !== 'A' || !URL_ENLACE.test(attrValue)) datos.keepAttr = false
    } else if (attrName === 'src') {
      if (nodo.nodeName !== 'IMG' || !URL_IMAGEN.test(attrValue)) datos.keepAttr = false
    }
  })

  // `target` y `rel` los fija el paquete, nunca el contenido.
  purify.addHook('afterSanitizeAttributes', (nodo) => {
    if (nodo.nodeName === 'A' && /^https?:/i.test(nodo.getAttribute('href') || '')) {
      nodo.setAttribute('target', '_blank')
      nodo.setAttribute('rel', 'noopener noreferrer')
    }
  })

  return purify
}

/**
 * @param {*} html - Marcado a sanitizar.
 * @returns {String} HTML seguro para `v-html`.
 */
export function sanitizar_html(html) {
  purificador ??= crear_purificador()
  // Sin soporte, DOMPurify devuelve la entrada intacta: no se muestra nada.
  if (!purificador.isSupported) return ''
  return purificador.sanitize(String(html ?? ''), {
    ALLOWED_TAGS: ETIQUETAS,
    ALLOWED_ATTR: ATRIBUTOS,
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
    // Prefija `id` con `user-content-` (evita DOM clobbering y choques con la app).
    SANITIZE_NAMED_PROPS: true,
  })
}
