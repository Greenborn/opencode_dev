/** Utilidades del panel de catálogo y precios. Importes en centavos y porcentajes en puntos básicos. */

/** Centavos o puntos básicos -> unidades que escribe la persona (pesos o %). */
export const aUnidades = (entero) => (entero === null || entero === undefined ? null : entero / 100)

/** Unidades -> centavos o puntos básicos; `null` si está vacío o no es un número. */
export function aCentesimos(valor) {
  if (valor === null || valor === undefined || valor === '') return null
  const n = Number(valor)
  return Number.isFinite(n) ? Math.round(n * 100) : null
}

/** Texto de una celda editable ("1.234,50", "1234.5") -> centavos. `''` -> `null`; inválido -> `undefined`. */
export function textoACentavos(texto) {
  let limpio = String(texto).replace(/[\s$]/g, '')
  if (limpio === '') return null
  if (limpio.includes(',')) limpio = limpio.replace(/\./g, '').replace(',', '.')
  else if (!/^\d+\.\d{1,2}$/.test(limpio)) limpio = limpio.replace(/\./g, '')
  if (!/^\d+(\.\d{1,2})?$/.test(limpio)) return undefined
  return Math.round(Number(limpio) * 100)
}

export const centavosATexto = (cent) => (cent === null || cent === undefined ? '' : (cent / 100).toFixed(2).replace('.', ','))

/** Diferencia en ms entre la hora de pared de `zona` y UTC en ese instante. */
function desfase(zona, instante) {
  const partes = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: zona, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(new Date(instante)).map((p) => [p.type, p.value]))
  const pared = Date.UTC(partes.year, partes.month - 1, partes.day, partes.hour, partes.minute, partes.second)
  return pared - Math.floor(instante / 1000) * 1000
}

/** "AAAA-MM-DDTHH:mm" en la zona de la tienda -> ISO UTC; vacío -> `null`. */
export function paredAIso(texto, zona) {
  if (texto === null || texto === undefined || texto === '') return null
  const pared = Date.parse(`${texto}Z`)
  if (Number.isNaN(pared)) return null
  const primero = pared - desfase(zona, pared)
  return new Date(pared - desfase(zona, primero)).toISOString()
}

export function isoAPared(iso, zona) {
  if (iso === null || iso === undefined || iso === '') return ''
  const instante = Date.parse(iso)
  return new Date(instante + desfase(zona, instante)).toISOString().slice(0, 16)
}

/** Árbol de categorías -> lista con sangría para `<select>` y casillas. */
export function aplanarCategorias(arbol, nivel = 0) {
  return arbol.flatMap((c) => [
    { id: c.id, nombre: c.nombre, nivel, etiqueta: `${'— '.repeat(nivel)}${c.nombre}` },
    ...aplanarCategorias(c.hijas, nivel + 1),
  ])
}

/**
 * Punto de extensión para un paso opcional antes de subir una imagen (p. ej. recorte).
 * El proyecto hace `app.provide(CLAVE_PREPARAR_IMAGEN, async (archivo) => blob)`; si
 * devuelve `null` la subida se cancela.
 */
export const CLAVE_PREPARAR_IMAGEN = Symbol.for('tienda:prepararImagen')

export const TAMANO_MAXIMO_IMAGEN = 10 * 1024 * 1024
export const TAMANO_MAXIMO_CSV = 2 * 1024 * 1024

export function subirBinario(http, ruta, archivo, params = {}) {
  const tipo = archivo.type === '' ? 'application/octet-stream' : archivo.type
  return http.post(ruta, archivo, { params, cabeceras: { 'Content-Type': tipo } })
}
