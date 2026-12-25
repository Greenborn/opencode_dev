import { ahoraIso, paginar } from '../util/comun.js';

export function crearServicioAuditoria(ctx) {
  return {
    async registrar({ usuario_id = null, accion, recurso, recurso_id = null, cambios = null, ip = null }, { trx } = {}) {
      await (trx ?? ctx.knex)('tienda_auditoria').insert({
        usuario_id,
        accion,
        recurso,
        recurso_id: recurso_id === null ? null : String(recurso_id),
        cambios_json: cambios === null ? null : JSON.stringify(cambios),
        ip,
        creado_en: ahoraIso(ctx),
      });
    },

    /** Atajo para rutas: toma usuario e IP de la petición. */
    async desdeReq(req, { accion, recurso, recurso_id, cambios }, opciones) {
      const usuario_id = req.user ? req.user.id : null;
      await this.registrar({ usuario_id, accion, recurso, recurso_id, cambios, ip: req.ip }, opciones);
    },

    async listar({ recurso, recurso_id, pagina = 1, por_pagina = 20 } = {}) {
      const consulta = ctx.knex('tienda_auditoria').orderBy('id', 'desc');
      if (recurso !== undefined) consulta.where({ recurso });
      if (recurso_id !== undefined) consulta.where({ recurso_id });
      return paginar(consulta, { pagina, por_pagina });
    },
  };
}
