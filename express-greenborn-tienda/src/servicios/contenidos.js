// Dueño: agente 3D. Firmas y contrato en CONTRATO.md.
import { randomBytes } from 'node:crypto';
import { errorValidacion, noEncontrado } from '../errores.js';
import { ahoraIso, sellar } from '../util/comun.js';

export const TIPOS_SOLICITUD = Object.freeze(['arrepentimiento', 'contacto']);

export function crearServicioContenidos(ctx) {
  return {
    async crearSolicitud({ tipo, pedido_codigo = null, nombre, email, mensaje = null }) {
      if (!TIPOS_SOLICITUD.includes(tipo)) throw errorValidacion({ tipo: `Debe ser uno de: ${TIPOS_SOLICITUD.join(', ')}` });
      const codigo = `S${randomBytes(5).toString('hex').toUpperCase()}`;
      // El pedido no se verifica: responder distinto delataría qué códigos existen.
      await ctx.knex('tienda_solicitudes').insert(sellar(ctx, { codigo, tipo, pedido_codigo, nombre, email, mensaje }, { nuevo: true }));
      await ctx.eventos.emitir('solicitud.creada', { codigo, tipo });
      return { codigo };
    },

    async listarPaginas() {
      return ctx.knex('tienda_paginas').where({ publicada: true }).orderBy('orden').orderBy('id').select('slug', 'titulo', 'tipo');
    },

    async obtenerPagina({ slug }) {
      const pagina = await ctx.knex('tienda_paginas').where({ slug, publicada: true })
        .first('slug', 'titulo', 'contenido_md', 'tipo', 'actualizado_en');
      if (!pagina) throw noEncontrado('La página no existe');
      return pagina;
    },

    async listarBanners() {
      const ahora = ahoraIso(ctx);
      return ctx.knex('tienda_banners').where({ activo: true })
        .where((b) => b.whereNull('desde').orWhere('desde', '<=', ahora))
        .where((b) => b.whereNull('hasta').orWhere('hasta', '>', ahora))
        .orderBy('orden').orderBy('id')
        .select('id', 'titulo', 'imagen_id', 'imagen_movil_id', 'enlace');
    },
  };
}
