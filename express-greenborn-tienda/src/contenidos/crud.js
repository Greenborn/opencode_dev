/** Ayudas para los ABM de `express-greenborn-crud` de envíos, medios de pago y contenidos. */
import { ErrorCrud } from '@greenborn/express-greenborn-crud';
import { hooksSellado, sellar } from '../util/comun.js';
import { CACHE_CONFIGURACION } from '../servicios/configuracion.js';

export const campo = (field, headerName, type = 'text', extra = {}) =>
  ({ field, headerName, type, sortable: true, ...extra });

export const esEntero = (v, min) => Number.isSafeInteger(v) && (min === undefined || v >= min);

export const fallar = (errores) => {
  if (Object.keys(errores).length > 0) throw new ErrorCrud(400, 'Datos inválidos', errores);
};

/**
 * Hooks con fechas, auditoría e invalidación de la configuración pública.
 * `validar(fila, datos)` recibe la fila resultante, puede normalizar `datos` y
 * devuelve los errores por campo.
 */
export function hooksAbm(ctx, recurso, validar) {
  const sellado = hooksSellado(ctx, {
    alCambiar: async (req, accion, fila) => {
      ctx.cache.delete(CACHE_CONFIGURACION);
      // Los medios de pago forman parte de los precios mostrados (caché del catálogo). Los hooks "después"
      // corren con la transacción ya confirmada; el aviso va antes de auditar por si la auditoría falla.
      if (recurso === 'medios_pago') await ctx.eventos.emitir('precios.cambiados', {});
      if (recurso === 'paginas') await ctx.eventos.emitir('contenidos.cambiado', { pagina_id: fila.id });
      await ctx.servicios.auditoria.desdeReq(req, { accion, recurso, recurso_id: fila.id, cambios: fila });
    },
  });
  const revisar = async (datos, anterior) => {
    const limpios = { ...datos };
    fallar(await validar({ ...anterior, ...datos }, limpios));
    return limpios;
  };
  return {
    ...sellado,
    antesCrear: async (_req, datos) => sellar(ctx, await revisar(datos, {}), { nuevo: true }),
    antesEditar: async (_req, datos, registro) => sellar(ctx, await revisar(datos, registro)),
  };
}
