// Dueño: agente 3D. Firmas y contrato en CONTRATO.md.
import { noEncontrado } from '../errores.js';
import { ahoraIso } from '../util/comun.js';

export function crearServicioContenidos(ctx) {
  return {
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
