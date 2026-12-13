import express from 'express';
import { ErrorImagen } from './errores.js';

/** API de solo consulta: guardar, cambiar el acceso y eliminar son métodos del gestor. */
export function crearRouter({ sso, logger }, gestor) {
  const router = express.Router();

  const responderError = (res, error) => {
    if (!(error instanceof ErrorImagen)) {
      logger.error('[imagenes] Error inesperado:', error);
      return res.status(500).json({ status: false, error: 'Error interno', codigo: 'ERROR_INTERNO' });
    }
    return res.status(error.http).json({ status: false, error: error.message, codigo: error.codigo });
  };
  const ruta = (manejador) => async (req, res, next) => {
    try {
      await manejador(req, res, next);
    } catch (error) {
      responderError(res, error);
    }
  };

  /** Resuelve la imagen y, si no es pública, delega en el SSO sesión y permisos. */
  const autorizar = ruta(async (req, res, next) => {
    const imagen = await gestor.obtener(req.params.id);
    res.locals.imagen = imagen;
    if (imagen.publica) return next();

    // Nunca se comparte entre usuarios y cada uso vuelve a pasar por el SSO.
    res.set({ 'Cache-Control': 'private, no-cache', Vary: 'Authorization' });
    if (!sso) throw new ErrorImagen('SSO_NO_CONFIGURADO', 'La imagen requiere permisos y no hay SSO configurado', 500);
    const verificar = (middleware, continuar) =>
      Promise.resolve(middleware(req, res, (error) => (error ? responderError(res, error) : continuar())))
        .catch((error) => responderError(res, error));
    return verificar(sso.authMiddleware, () => verificar(sso.requirePermission(...imagen.permisos), next));
  });

  const enviar = (res, { archivo, mime }) => {
    res.set({ 'Content-Type': mime, 'X-Content-Type-Options': 'nosniff' });
    // Un día y no más: el acceso de una imagen pública puede cambiar.
    if (res.locals.imagen.publica) res.set('Cache-Control', 'public, max-age=86400');
    res.sendFile(archivo, { dotfiles: 'allow', cacheControl: false }, (error) => {
      if (!error) return;
      // Incluye descargas interrumpidas por el cliente.
      logger.warn(`[imagenes] Envío incompleto: ${error.message}`);
      if (!res.headersSent) {
        res.removeHeader('Cache-Control');
        responderError(res, error);
      }
    });
  };

  router.get('/:id', autorizar, (_req, res) => {
    // Los permisos exigidos son un dato interno.
    const { permisos: _permisos, ...datos } = res.locals.imagen;
    res.json({ status: true, data: datos });
  });
  router.get('/:id/guardada', autorizar, ruta(async (req, res) => {
    enviar(res, await gestor.guardada(req.params.id));
  }));
  router.get('/:id/miniatura', autorizar, ruta(async (req, res) => {
    enviar(res, await gestor.miniatura(req.params.id, Number(req.query.ancho)));
  }));

  return router;
}
