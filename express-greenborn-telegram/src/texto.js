/**
 * Utilidades de texto para mensajes de Telegram: escape de MarkdownV2 y
 * manejo de la lista de chat_ids guardada como texto separado por comas.
 */

// Caracteres reservados por MarkdownV2 (https://core.telegram.org/bots/api#markdownv2-style)
const MARKDOWN_V2_RESERVADOS = /([_*[\]()~`>#+\-=|{}.!\\])/g;

/**
 * Escapa los caracteres reservados de MarkdownV2 en valores dinámicos
 * (nombres, montos con ".", etc.) para que Telegram no rechace el mensaje.
 * @param {*} valor - cualquier valor; null/undefined se convierten en cadena vacía
 * @returns {string}
 */
export function escaparMarkdownV2(valor) {
  if (valor === null || valor === undefined) return '';
  return String(valor).replace(MARKDOWN_V2_RESERVADOS, '\\$1');
}

/**
 * Convierte la lista guardada ("123,-1001234") en un array de IDs sin vacíos.
 * @param {string|null|undefined} chatIds
 * @returns {string[]}
 */
export function parsearChatIds(chatIds) {
  if (chatIds === null || chatIds === undefined) return [];
  return String(chatIds)
    .split(',')
    .map((c) => c.trim())
    .filter((c) => c.length > 0);
}

/**
 * Normaliza la lista de chat_ids para persistirla ("123, 456," -> "123,456").
 * @param {string|string[]|null|undefined} chatIds
 * @returns {string}
 */
export function normalizarChatIds(chatIds) {
  const lista = Array.isArray(chatIds) ? chatIds.join(',') : chatIds;
  return parsearChatIds(lista).join(',');
}
