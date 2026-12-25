/** Condición de atribución y términos de uso de los datos (3.21). Funciones puras. */

/** Constante a propósito: el texto editable del comerciante nunca puede quitarla. */
export const CONDICION = 'Se permite el uso de este contenido SIEMPRE QUE se atribuya el origen en un lugar visible y legible '
  + 'para los usuarios que acceden a la información, con la mención cerca del enlace a la fuente.';

export const unaLinea = (texto) => String(texto).replace(/\s+/g, ' ').trim();

export function textoAtribucion({ atribucion, nombre, base }) {
  if (atribucion !== null) return unaLinea(atribucion);
  return base === null ? `Fuente: ${unaLinea(nombre)}` : `Fuente: ${unaLinea(nombre)} — ${base}`;
}

export const terminosPredeterminados = (nombre) => [
  'Texto provisorio, pendiente de revisión legal.',
  `## Qué datos cubre\nEl catálogo, las imágenes, los precios y los textos publicados por ${unaLinea(nombre)} en este sitio.`,
  '## Uso permitido\nBuscadores, comparadores y agentes automáticos pueden leer, indexar y citar el contenido público, siempre con atribución del origen.',
  '## Lo que no se permite\nPresentar el contenido como propio, quitar la mención del origen o usar datos de personas o de pedidos.',
  '## Exactitud\nLos precios y la disponibilidad pueden cambiar: vale lo que muestre la tienda al momento de la compra.',
].join('\n\n');

/** Texto completo en Markdown simple: la condición y la atribución se agregan siempre. */
export function armarTerminos({ terminos, atribucion, nombre }) {
  return [
    `## Condición de atribución\n${CONDICION}`,
    `Atribución sugerida: ${atribucion}`,
    terminos === null ? terminosPredeterminados(nombre) : terminos,
  ].join('\n\n');
}
