// Dueño: agente 3D. Firmas y contrato en CONTRATO.md.
import { errorValidacion } from '../errores.js';
import { aplicarClave, clavesDisponibles, reglaEditable, validarEditable } from '../config/editable.js';
import { configPublica, pwaPublica } from '../config/publica.js';
import { ahoraIso } from '../util/comun.js';

export const CACHE_CONFIGURACION = 'configuracion.publica';

const valorFijo = (config, clave) => clave.split('.').reduce((objeto, parte) => objeto?.[parte], config) ?? null;

export function crearServicioConfiguracion(ctx) {
  const filas = async (db) => db('tienda_configuracion').whereIn('clave', clavesDisponibles(ctx.config));

  function leer(fila) {
    try {
      return { valido: true, valor: validarEditable(fila.clave, JSON.parse(fila.valor_json), ctx.config) };
    } catch (error) {
      // Un valor guardado que ya no cumple las reglas no tumba la tienda: se usa el fijo.
      ctx.logger.error(`[tienda] configuración guardada inválida (${fila.clave}), se ignora: ${error.message}`);
      return { valido: false };
    }
  }

  const detalle = (clave, fila) => {
    const guardado = fila ? leer(fila) : { valido: false };
    return {
      clave,
      valor: guardado.valido ? guardado.valor : valorFijo(ctx.config, clave),
      guardado: guardado.valido,
      version: fila ? fila.version : 0,
    };
  };

  /**
   * Lo público más la sección `pwa` completa, con lo guardado desde el panel aplicado.
   * Dentro de una transacción hay que pasar `trx` (SQLite tiene una sola conexión).
   */
  async function vigente({ trx } = {}) {
    let valores = { ...configPublica(ctx.config), pwa: { ...ctx.config.pwa } };
    for (const fila of await filas(trx ?? ctx.knex)) {
      // Lo de `seo.*` y `legal.*` nunca entra en la configuración pública ni en su caché.
      if (fila.clave.startsWith('seo.') || fila.clave.startsWith('legal.')) continue;
      const { valido, valor } = leer(fila);
      if (valido) valores = aplicarClave(valores, fila.clave, valor);
    }
    return valores;
  }

  return {
    vigente,

    /** Claves `seo.*` leídas de la base: `{ valores, editado }` (fecha de lo guardado o `null`). */
    async seo() {
      const valores = { ...ctx.config.seo };
      const editado = Object.fromEntries(Object.keys(valores).map((clave) => [clave, null]));
      for (const fila of await filas(ctx.knex).then((todas) => todas.filter((f) => f.clave.startsWith('seo.')))) {
        const { valido, valor } = leer(fila);
        if (!valido) continue;
        const clave = fila.clave.slice('seo.'.length);
        valores[clave] = valor;
        editado[clave] = fila.actualizado_en;
      }
      return { valores, editado };
    },

    async publica() {
      const enCache = ctx.cache.get(CACHE_CONFIGURACION);
      if (enCache) return structuredClone(enCache);
      const publica = await vigente();
      const { activa } = await ctx.servicios.pwa.estado(publica);
      publica.pwa = pwaPublica(publica.pwa, activa);
      publica.medios_pago = (await ctx.servicios.mediosPago.listarActivos({}))
        .map(({ codigo, proveedor, nombre, ajuste_bp, texto_cuotas }) => ({ codigo, proveedor, nombre, ajuste_bp, texto_cuotas }));
      ctx.cache.set(CACHE_CONFIGURACION, publica);
      return structuredClone(publica);
    },

    async listar() {
      const guardadas = await filas(ctx.knex);
      return clavesDisponibles(ctx.config).map((clave) => detalle(clave, guardadas.find((f) => f.clave === clave)));
    },

    async obtener({ clave }) {
      if (!reglaEditable(clave)) throw errorValidacion({ [clave]: 'No es una clave editable' });
      return detalle(clave, await ctx.knex('tienda_configuracion').where({ clave }).first());
    },

    async guardar({ clave, valor, usuario_id }) {
      const limpio = validarEditable(clave, valor, ctx.config);
      const resultado = await ctx.knex.transaction(async (trx) => {
        const actual = await trx('tienda_configuracion').where({ clave }).first('version');
        const version = actual ? actual.version + 1 : 1;
        const ahora = ahoraIso(ctx);
        const datos = { valor_json: JSON.stringify(limpio), version, actualizado_por: usuario_id, actualizado_en: ahora };
        if (actual) await trx('tienda_configuracion').where({ clave }).update(datos);
        else await trx('tienda_configuracion').insert({ clave, ...datos, creado_en: ahora });
        await ctx.servicios.auditoria.registrar(
          { usuario_id, accion: 'guardar', recurso: 'configuracion', recurso_id: clave, cambios: { valor: limpio } },
          { trx },
        );
        return { clave, valor: limpio, guardado: true, version };
      });
      ctx.cache.delete(CACHE_CONFIGURACION);
      await ctx.eventos.emitir('configuracion.cambiada', { clave });
      return resultado;
    },
  };
}
