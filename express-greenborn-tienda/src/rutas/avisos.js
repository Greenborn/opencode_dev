import { ok } from '../respuesta.js';
import { validar } from '../middlewares/validar.js';
import { reglasPaginacion } from '../util/comun.js';
import { TIPOS_AVISO } from '../servicios/avisosFallidos.js';

const tipo = { tipo: 'opcion', valores: TIPOS_AVISO, requerido: true };

export function registrarAvisos({ admin }, ctx) {
  admin.get(
    '/avisos',
    'tienda_avisos.ver',
    validar({ query: { tipo, ...reglasPaginacion() } }),
    async (req, res) => ok(res, await ctx.servicios.avisosFallidos.listar(req.datos.query)),
  );
  admin.post(
    '/avisos/reintentar',
    'tienda_avisos.reintentar',
    validar({ body: { tipo, ids: { tipo: 'lista', requerido: true, min: 1, max: 100, elemento: { tipo: 'entero', min: 1 } } } }),
    async (req, res) => ok(res, await ctx.servicios.avisosFallidos.reintentar(req.datos.body, req)),
  );
}
