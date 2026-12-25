import { ErrorTienda } from '../errores.js';
import { cuerpoError } from '../respuesta.js';

/** Ejecuta un handler (sync o async) y deriva cualquier error a `next`. */
export const envolver = (fn) => (req, res, next) => {
  try {
    return Promise.resolve(fn(req, res, next)).catch(next);
  } catch (error) {
    return next(error);
  }
};

export function manejadorErrores(logger = console) {
  // Express identifica los manejadores de error por sus cuatro parámetros.
  return (error, req, res, next) => {
    if (res.headersSent) {
      logger.error(`[tienda] error con la respuesta ya enviada en ${req.method} ${req.path}:`, error);
      return next(error);
    }
    if (error instanceof ErrorTienda) {
      if (error.http >= 500) logger.error(`[tienda] ${error.codigo}: ${error.message}`);
      else logger.log(`[tienda] ${req.method} ${req.path} -> ${error.http} ${error.codigo}`);
      if (error.cabeceras) res.set(error.cabeceras);
      return res.status(error.http).json(cuerpoError(error));
    }
    // Errores de express.json / express.raw: traen `type` y `status`.
    if (typeof error.type === 'string' && error.status >= 400 && error.status < 500) {
      logger.log(`[tienda] cuerpo rechazado en ${req.method} ${req.path}: ${error.type}`);
      return res.status(error.status).json({ status: false, codigo: 'CUERPO_INVALIDO', message: 'Cuerpo de la petición inválido' });
    }
    logger.error(`[tienda] error no controlado en ${req.method} ${req.path}:`, error);
    return res.status(500).json({ status: false, codigo: 'ERROR_INTERNO', message: 'Error interno' });
  };
}
