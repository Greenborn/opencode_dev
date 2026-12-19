/**
 * @greenborn/vue-greenborn-telegram
 *
 * Panel de administración de bots de Telegram para Vue 3. Consume las rutas de
 * @greenborn/express-greenborn-telegram. Los permisos los decide el proyecto
 * con la prop `puede` (normalmente `sso.puede('telegram.<accion>')`).
 */
export { default as GbTelegramBots } from './GbTelegramBots.vue';
export { default as GbTelegramBotForm } from './GbTelegramBotForm.vue';
export { default as GbTelegramAsistente } from './GbTelegramAsistente.vue';
export { crearClienteTelegram } from './cliente.js';
