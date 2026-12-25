import { ok } from '../respuesta.js';
import { validar } from '../middlewares/validar.js';
import { reglasPaginacion } from '../util/comun.js';

export function registrarAuditoria({ admin }, ctx) {
  admin.get(
    '/auditoria',
    'tienda_auditoria.ver',
    validar({ query: { recurso: { tipo: 'texto' }, recurso_id: { tipo: 'texto' }, ...reglasPaginacion() } }),
    async (req, res) => ok(res, await ctx.servicios.auditoria.listar(req.datos.query)),
  );
}
