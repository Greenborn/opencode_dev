import { createHash } from 'node:crypto';
import { ErrorTienda } from '../errores.js';
import { envolver } from './errores.js';

const BLOQUEO_MS = 5 * 60 * 1000; // Petición en curso (o proceso caído): luego se puede reintentar.
const VIGENCIA_MS = 24 * 60 * 60 * 1000;

const ordenar = (v) => {
  if (Array.isArray(v)) return v.map(ordenar);
  if (v === null || typeof v !== 'object') return v;
  return Object.fromEntries(Object.keys(v).sort().map((k) => [k, ordenar(v[k])]));
};

/**
 * Exige `Idempotency-Key`. Misma clave y misma petición: devuelve la respuesta
 * guardada; misma clave y otra petición: 409; en curso: 409 con Retry-After.
 * Solo se guardan respuestas 2xx: tras un error se puede reintentar con la misma clave.
 *
 * `paraGuardar(body)` quita secretos antes de persistir y `restaurar(body, req)`
 * los regenera al repetir. El handler recibe `req.idempotencia = { clave, huella }`
 * y debe ser recuperable: si el proceso cae, se vuelve a ejecutar.
 */
export function crearIdempotencia({ knex, reloj, logger }) {
  return function idempotencia(ambito, { paraGuardar = (body) => body, restaurar = (body) => body } = {}) {
    return envolver(async (req, res, next) => {
      const clave = req.get('Idempotency-Key');
      if (typeof clave !== 'string' || !/^[A-Za-z0-9_\-:.]{8,128}$/.test(clave)) {
        throw new ErrorTienda('IDEMPOTENCIA_REQUERIDA', 'Falta la cabecera Idempotency-Key (8 a 128 caracteres)');
      }
      const carrito = req.get('X-Carrito-Token');
      const huella = createHash('sha256').update(JSON.stringify(ordenar({
        ruta: `${req.method} ${req.baseUrl}${req.path}`,
        usuario: req.user ? String(req.user.id) : null,
        carrito: carrito === undefined ? null : carrito,
        cuerpo: req.body === undefined ? null : req.body,
      }))).digest('hex');

      const ahora = reloj();
      const venceEn = (ms) => new Date(ahora.getTime() + ms).toISOString();
      await knex('tienda_idempotencia').where({ ambito, clave }).andWhere('vence_en', '<=', ahora.toISOString()).del();
      const insertadas = await knex('tienda_idempotencia')
        .insert({ ambito, clave, huella, estado: 'en_curso', vence_en: venceEn(BLOQUEO_MS), creado_en: ahora.toISOString() })
        .onConflict(['ambito', 'clave']).ignore().returning('id');

      if (insertadas.length === 0) {
        const previa = await knex('tienda_idempotencia').where({ ambito, clave }).first();
        if (previa && previa.huella !== huella) {
          throw new ErrorTienda('IDEMPOTENCIA_CONFLICTO', 'La clave ya se usó con otra petición', { http: 409 });
        }
        if (!previa || previa.estado !== 'completada') {
          throw new ErrorTienda('IDEMPOTENCIA_EN_CURSO', 'La petición anterior sigue en curso', { http: 409, cabeceras: { 'Retry-After': '2' } });
        }
        const body = await restaurar(JSON.parse(previa.respuesta_json), req);
        return res.status(previa.http_status).json(body);
      }

      req.idempotencia = { clave, huella };
      const enviar = res.json.bind(res);
      res.json = (body) => {
        res.json = enviar;
        const fila = knex('tienda_idempotencia').where({ ambito, clave });
        const exito = res.statusCode >= 200 && res.statusCode < 300;
        // Se persiste antes de responder, para que un reintento inmediato ya la encuentre.
        Promise.resolve()
          .then(() => (exito
            ? fila.update({ estado: 'completada', http_status: res.statusCode, respuesta_json: JSON.stringify(paraGuardar(structuredClone(body))), vence_en: venceEn(VIGENCIA_MS) })
            : fila.del()))
          .catch((error) => logger.error(`[tienda] no se pudo guardar la respuesta idempotente (${ambito}):`, error))
          .then(() => enviar(body))
          .catch((error) => logger.error(`[tienda] no se pudo enviar la respuesta (${ambito}):`, error));
        return res;
      };
      next();
    });
  };
}
