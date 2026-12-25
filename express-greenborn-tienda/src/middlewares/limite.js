import { ErrorTienda } from '../errores.js';
import { envolver } from './errores.js';

/**
 * Límite de uso en memoria (por proceso). `nombre` es una clave de `config.limites`.
 * Por defecto cuenta por IP: detrás de un proxy hay que configurar `trust proxy`.
 */
export function crearLimites({ config, reloj }) {
  return function limite(nombre, { clave = (req) => req.ip } = {}) {
    const regla = config.limites[nombre];
    if (!regla) throw new Error(`[tienda] límite no declarado en config.limites: ${nombre}`);
    const cubos = new Map();
    let proximaPurga = 0;
    return envolver((req, res, next) => {
      const ahora = reloj().getTime();
      if (ahora >= proximaPurga) {
        for (const [k, cubo] of cubos) if (cubo.hasta <= ahora) cubos.delete(k);
        proximaPurga = ahora + regla.ventanaMs;
      }
      const k = String(clave(req));
      let cubo = cubos.get(k);
      if (!cubo || cubo.hasta <= ahora) {
        cubo = { usos: 0, hasta: ahora + regla.ventanaMs };
        cubos.set(k, cubo);
      }
      cubo.usos += 1;
      if (cubo.usos > regla.maximo) {
        throw new ErrorTienda('DEMASIADAS_PETICIONES', 'Demasiados intentos, probá más tarde', {
          http: 429,
          cabeceras: { 'Retry-After': String(Math.ceil((cubo.hasta - ahora) / 1000)) },
        });
      }
      next();
    });
  };
}
