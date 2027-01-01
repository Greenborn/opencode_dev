import express from 'express';
import { resolverArchivo } from './archivos.js';
import { ErrorGrabacion } from './errores.js';
import { nombreDescarga, serializarTrabajo } from './trabajos.js';

export function crearRouter({ directorio, authMiddleware, obtenerUsuarioId, servirAnimaciones, logger }, { trabajos, normalizar }) {
  const router = express.Router();

  if (!authMiddleware) {
    logger.warn(
      '[canvas-recorder] authMiddleware no fue provisto: el router de grabación quedará SIN autenticación. No usar así en producción.'
    );
  }
  const auth = authMiddleware ?? ((_req, _res, next) => next());
  const usuario = (req) => {
    if (!obtenerUsuarioId) return null;
    const id = obtenerUsuarioId(req);
    if (id === undefined || id === null) {
      throw new ErrorGrabacion('USUARIO_NO_IDENTIFICADO', 'No se pudo identificar al usuario', 401);
    }
    return String(id);
  };

  const responderError = (res, error) => {
    if (!(error instanceof ErrorGrabacion)) {
      logger.error('[canvas-recorder] Error inesperado:', error);
      return res.status(500).json({ status: false, error: 'Error interno', codigo: 'ERROR_INTERNO' });
    }
    return res.status(error.http).json({ status: false, error: error.mensajePublico, codigo: error.codigo });
  };
  const ruta = (manejador) => async (req, res) => {
    try {
      await manejador(req, res);
    } catch (error) {
      responderError(res, error);
    }
  };

  const analizarJson = express.json({ limit: '16kb' });
  // Los errores del cuerpo se responden con el contrato del router, no con el HTML de Express.
  const leerJson = (req, res, next) => analizarJson(req, res, (error) => {
    if (!error) return next();
    if (!(error.status >= 400 && error.status < 500)) return next(error);
    logger.warn(`[canvas-recorder] Cuerpo rechazado: ${error.message}`);
    const grande = error.type === 'entity.too.large';
    return responderError(res, new ErrorGrabacion(
      'OPCION_INVALIDA', grande ? 'El cuerpo es demasiado grande' : 'El cuerpo no es un JSON válido', grande ? 413 : 400
    ));
  });

  router.post('/grabaciones', auth, leerJson, ruta(async (req, res) => {
    const opciones = normalizar(req.body);
    const trabajo = trabajos.crear(opciones, usuario(req));
    res.status(202).json({ status: true, data: serializarTrabajo(trabajo) });
  }));

  router.get('/grabaciones/:id', auth, ruta(async (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({ status: true, data: serializarTrabajo(trabajos.obtener(req.params.id, usuario(req))) });
  }));

  router.get('/grabaciones/:id/archivo', auth, ruta(async (req, res) => {
    const trabajo = trabajos.obtener(req.params.id, usuario(req));
    if (trabajo.estado !== 'lista') {
      throw new ErrorGrabacion('GRABACION_NO_LISTA', 'La grabación todavía no está lista', 409);
    }
    res.set('Cache-Control', 'no-store');
    res.download(trabajo.archivo, nombreDescarga(trabajo.opciones), { dotfiles: 'allow' }, (error) => {
      if (!error) return;
      // Incluye descargas interrumpidas por el cliente.
      logger.warn(`[canvas-recorder] Descarga incompleta de ${trabajo.id}: ${error.message}`);
      if (!res.headersSent) responderError(res, error);
    });
  }));

  router.delete('/grabaciones/:id', auth, ruta(async (req, res) => {
    await trabajos.eliminar(req.params.id, usuario(req));
    res.json({ status: true, data: { id: req.params.id } });
  }));

  if (servirAnimaciones) {
    // Vista previa. Es pública: un iframe no puede enviar cabeceras de autorización.
    router.use('/animaciones', ruta(async (req, res) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') return res.status(405).end();
      let pedido;
      try {
        pedido = decodeURIComponent(req.path);
      } catch (error) {
        logger.warn(`[canvas-recorder] Ruta de animación mal codificada: ${error.message}`);
        return res.status(400).end();
      }
      const archivo = await resolverArchivo(directorio, pedido);
      if (!archivo) return res.status(404).type('text').send('No encontrado');

      // La animación corre en un origen opaco: no accede a cookies, almacenamiento
      // ni DOM de la aplicación. Por eso sus propios recursos necesitan CORS y CORP.
      res.removeHeader('X-Frame-Options');
      res.set({
        'Content-Security-Policy': 'sandbox allow-scripts',
        'Access-Control-Allow-Origin': '*',
        'Cross-Origin-Resource-Policy': 'cross-origin',
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-cache',
      });
      return res.sendFile(archivo, { dotfiles: 'allow', cacheControl: false }, (error) => {
        if (!error) return;
        logger.warn(`[canvas-recorder] Envío incompleto de ${pedido}: ${error.message}`);
        if (!res.headersSent) responderError(res, error);
      });
    }));
  }

  return router;
}
