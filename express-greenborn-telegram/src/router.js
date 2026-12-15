import express from 'express';
import { ErrorValidacionBot } from './bots.js';
import { TelegramApiError } from './api.js';

/** Acciones del router y el permiso que exige cada una (`<recurso>.<accion>`). */
export const ACCIONES_PERMISO = ['listar', 'crear', 'editar', 'eliminar', 'probar', 'verificar'];

/**
 * Router admin de bots de Telegram, protegido con el SSO
 * (`@greenborn/express-greenborn-sso-back`, con `rbac` configurado).
 *
 * Cada acción exige un permiso `<recurso>.<accion>` vía `sso.requirePermission`:
 *   listar    -> GET /bots
 *   crear     -> POST /bots
 *   editar    -> PUT /bots/:id
 *   eliminar  -> DELETE /bots/:id
 *   probar    -> POST /bots/:id/test
 *   verificar -> POST /verify y POST /chats
 *
 * Con el recurso por defecto `telegram`, los permisos son `telegram.listar`,
 * `telegram.crear`, etc. Los permisos se crean en el SSO del proyecto.
 *
 * Montar en el prefijo que elija el proyecto (ej. `/api/telegram`).
 * Respuestas con la forma { status, data } o { status: false, error }.
 *
 * @param {Object} servicio - instancia de crearServicioBots
 * @param {Object} opciones
 * @param {{ authMiddleware: Function, requirePermission: Function }} opciones.sso
 *        instancia de createSsoAuth del proyecto (o un objeto con esas dos funciones)
 * @param {string} [opciones.recurso='telegram'] - prefijo de los permisos
 * @param {Object} [opciones.logger=console]
 */
export function createTelegramBotsRouter(servicio, { sso, recurso = 'telegram', logger = console } = {}) {
  if (!servicio) throw new Error('createTelegramBotsRouter: el servicio es requerido');
  if (sso === null || typeof sso !== 'object') {
    throw new Error('createTelegramBotsRouter: la opción sso es requerida (instancia de createSsoAuth)');
  }
  if (typeof sso.authMiddleware !== 'function') {
    throw new Error('createTelegramBotsRouter: sso.authMiddleware es requerido (no se monta sin autenticación)');
  }
  if (typeof sso.requirePermission !== 'function') {
    throw new Error('createTelegramBotsRouter: sso.requirePermission es requerido (el SSO debe tener rbac)');
  }
  if (typeof recurso !== 'string' || !/^[A-Za-z0-9_-]+$/.test(recurso)) {
    throw new Error('createTelegramBotsRouter: recurso inválido (solo letras, números, guion y guion bajo)');
  }

  const router = express.Router();

  /** Middlewares de una acción: autenticación + permiso `<recurso>.<accion>`. */
  function proteger(accion) {
    return [sso.authMiddleware, sso.requirePermission(`${recurso}.${accion}`)];
  }

  /** Ejecuta una acción y responde; errores de validación -> 400, resto -> 500. */
  async function responder(res, accion, mensajeError) {
    try {
      const data = await accion();
      if (data === null) {
        return res.status(404).json({ status: false, error: 'Bot no encontrado' });
      }
      return res.json({ status: true, data });
    } catch (error) {
      if (error instanceof ErrorValidacionBot || error instanceof TelegramApiError) {
        return res.status(400).json({ status: false, error: error.message });
      }
      logger.error(mensajeError, { error: error.message });
      return res.status(500).json({ status: false, error: mensajeError });
    }
  }

  router.get('/bots', ...proteger('listar'), (_req, res) =>
    responder(
      res,
      async () => {
        const bots = await servicio.listar();
        return { bots, count: bots.length };
      },
      'Error al listar los bots de Telegram'
    )
  );

  router.post('/bots', ...proteger('crear'), (req, res) =>
    responder(res, () => servicio.crear(req.body || {}), 'Error al crear el bot de Telegram')
  );

  router.put('/bots/:id', ...proteger('editar'), (req, res) =>
    responder(
      res,
      async () => {
        const cambios = req.body || {};
        if (Object.keys(cambios).length === 0) {
          throw new ErrorValidacionBot('No se enviaron datos para guardar');
        }
        return servicio.actualizar(req.params.id, cambios);
      },
      'Error al actualizar el bot de Telegram'
    )
  );

  router.delete('/bots/:id', ...proteger('eliminar'), (req, res) =>
    responder(
      res,
      async () => ((await servicio.eliminar(req.params.id)) ? { id: Number(req.params.id) } : null),
      'Error al eliminar el bot de Telegram'
    )
  );

  router.post('/bots/:id/test', ...proteger('probar'), async (req, res) => {
    try {
      const resultado = await servicio.probarEnvio(req.params.id);
      if (resultado.sent) return res.json({ status: true, data: resultado });
      return res.status(400).json({ status: false, error: resultado.error });
    } catch (error) {
      logger.error('Error al enviar mensaje de prueba de Telegram', { error: error.message });
      return res.status(500).json({ status: false, error: 'Error al enviar el mensaje de prueba' });
    }
  });

  router.post('/verify', ...proteger('verificar'), (req, res) =>
    responder(
      res,
      () => servicio.verificarToken(req.body?.bot_token, req.body?.api_base),
      'No se pudo validar el token del bot'
    )
  );

  router.post('/chats', ...proteger('verificar'), (req, res) =>
    responder(
      res,
      async () => {
        const chats = await servicio.listarChats(req.body?.bot_token, req.body?.api_base);
        return { chats, count: chats.length };
      },
      'No se pudieron obtener los chats del bot'
    )
  );

  return router;
}
