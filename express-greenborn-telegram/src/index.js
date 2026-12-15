/**
 * @greenborn/express-greenborn-telegram
 *
 * Configuración de bots de Telegram reutilizable: tabla de bots, cliente de la
 * API con reintentos, envío best-effort, prueba de envío y router admin.
 *
 * Lo específico de cada proyecto (qué eventos notificar, formato de los
 * mensajes, asignación de bots a dispositivos) queda en el proyecto: se
 * configura con `camposExtra` y se consulta con `servicio.obtenerPorId`.
 */
export { crearServicioBots, validarCamposExtra, ErrorValidacionBot } from './bots.js';
export { createTelegramBotsMigration } from './migracion.js';
export { createTelegramBotsRouter } from './router.js';
export { crearClienteTelegram, normalizarApiBase, TelegramApiError, API_BASE_DEFAULT } from './api.js';
export { escaparMarkdownV2, parsearChatIds, normalizarChatIds } from './texto.js';
