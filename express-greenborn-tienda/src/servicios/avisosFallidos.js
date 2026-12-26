/**
 * Avisos que agotaron sus reintentos: emails (`tienda_avisos`) y notificaciones de Mercado
 * Pago (`mp_notificaciones`). Reintentar solo devuelve a `pendiente` lo que sigue fallido; el
 * envío y el procesamiento los hacen las tareas de siempre, así que repetirlo no duplica nada.
 */
import { conflicto } from '../errores.js';
import { paginar, sellar } from '../util/comun.js';

export const TIPOS_AVISO = ['email', 'mercado_pago'];
const TABLA_MP = 'mp_notificaciones';

/** El error de un proveedor puede traer direcciones, tokens o credenciales. */
export function depurarError(texto) {
  if (texto === null || texto === undefined) return null;
  return String(texto)
    .replace(/\b([a-z][a-z0-9+.-]*:\/\/)[^\s/@]+@/gi, '$1***@')
    .replace(/(https?:\/\/[^\s?#]+)[?#][^\s]*/gi, '$1?***')
    .replace(/\b(Bearer|Basic)\s+[^\s,;]+/gi, '$1 ***')
    .replace(/\b(token|access_token|secret|password|pass|clave|api[_-]?key|authorization)(["']?\s*[=:]\s*["']?)(?!Bearer\b|Basic\b)[^\s"',;&]+/gi, '$1$2***')
    .replace(/[^\s@<>"']+@[^\s@<>"']+\.[a-z]{2,}/gi, '***@***')
    .replace(/[A-Za-z0-9_\-+=]{24,}/g, '***');
}

const enmascararEmail = (email) => {
  const [usuario, dominio] = String(email).split('@');
  return dominio === undefined ? '***' : `${usuario.slice(0, 2)}***@${dominio}`;
};

function deEmail(fila) {
  let codigo = null;
  try {
    codigo = JSON.parse(fila.datos_json).codigo ?? null;
  } catch (error) {
    // Un aviso ilegible se lista igual: su error explica por qué no salió.
    console.log(`[tienda] datos ilegibles en el aviso ${fila.id}: ${error.message}`);
  }
  return {
    id: fila.id, evento: fila.evento, referencia: codigo, destino: enmascararEmail(fila.destino),
    intentos: fila.intentos, error: depurarError(fila.ultimo_error), fecha: fila.actualizado_en,
  };
}

const deMercadoPago = (fila) => ({
  id: fila.id,
  evento: fila.accion ?? fila.tipo,
  referencia: fila.recurso_id,
  destino: null,
  intentos: fila.intentos,
  error: depurarError(fila.ultimo_error),
  fecha: new Date(Number(fila.recibida_en)).toISOString(),
});

export function crearServicioAvisosFallidos(ctx) {
  const disponible = (tipo) => (tipo === 'email' ? Boolean(ctx.enviarEmail) : Boolean(ctx.receptorMp));

  return {
    async listar({ tipo, pagina, por_pagina }) {
      const puede_reintentar = disponible(tipo);
      if (tipo === 'mercado_pago' && !(await ctx.knex.schema.hasTable(TABLA_MP))) {
        return { items: [], total: 0, pagina, por_pagina, puede_reintentar };
      }
      const consulta = tipo === 'email'
        ? ctx.knex('tienda_avisos').where({ estado: 'fallido' })
        : ctx.knex(TABLA_MP).where({ estado: 'fallida' });
      const salida = await paginar(consulta.orderBy('id', 'desc'), { pagina, por_pagina });
      return { ...salida, items: salida.items.map(tipo === 'email' ? deEmail : deMercadoPago), puede_reintentar };
    },

    /** `omitidos`: los que ya no estaban fallidos (reintentados antes, enviados o inexistentes). */
    async reintentar({ tipo, ids }, req) {
      if (!disponible(tipo)) {
        throw conflicto('REINTENTO_NO_DISPONIBLE', tipo === 'email'
          ? 'La tienda no tiene un proveedor de email configurado'
          : 'Mercado Pago no está configurado');
      }
      const unicos = [...new Set(ids)];
      return ctx.knex.transaction(async (trx) => {
        const reintentados = [];
        for (const id of unicos) {
          const cambiados = tipo === 'email'
            ? await trx('tienda_avisos').where({ id, estado: 'fallido' })
              .update(sellar(ctx, { estado: 'pendiente', intentos: 0, proximo_intento_en: null }))
            // El receptor de Mercado Pago guarda las fechas en milisegundos.
            : await trx(TABLA_MP).where({ id, estado: 'fallida' })
              .update({ estado: 'pendiente', intentos: 0, proximo_intento_en: ctx.reloj().getTime() });
          if (cambiados === 1) reintentados.push(id);
        }
        if (reintentados.length > 0) {
          await ctx.servicios.auditoria.desdeReq(req, {
            accion: 'reintentar', recurso: 'avisos', cambios: { tipo, ids: reintentados },
          }, { trx });
        }
        return { reintentados, omitidos: unicos.filter((id) => !reintentados.includes(id)) };
      });
    },
  };
}
