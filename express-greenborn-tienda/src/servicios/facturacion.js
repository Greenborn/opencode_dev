// Dueño: agente 3C. Firmas y contrato en CONTRATO.md.
import { errorValidacion } from '../errores.js';
import { validarDatosFiscales } from '../dominio/fiscal.js';

// Columnas propias de un perfil guardado, que se pueden pasar tal cual como `datos`.
const DE_PERFIL = ['id', 'cliente_id', 'alias', 'predeterminado', 'creado_en', 'actualizado_en'];

export function crearServicioFacturacion(ctx) {
  return {
    async validar({ datos, total_cent }) {
      const { solicitar, exigirDocumentoDesdeCent: desde } = ctx.config.facturacion;
      if (solicitar === 'nunca') return null;
      if (!Number.isSafeInteger(total_cent) || total_cent < 0) throw errorValidacion({ total_cent: 'Debe ser un entero no negativo' });
      if (datos === undefined || datos === null) {
        if (solicitar === 'siempre' || (desde > 0 && total_cent >= desde)) {
          throw errorValidacion({ facturacion: 'Los datos de facturación son obligatorios' });
        }
        return null;
      }
      if (typeof datos !== 'object' || Array.isArray(datos)) throw errorValidacion({ facturacion: 'Debe ser un objeto' });
      const entrada = Object.fromEntries(Object.entries(datos).filter(([clave]) => !DE_PERFIL.includes(clave)));
      const { datos: limpios, errores } = validarDatosFiscales(entrada, { exigirDocumento: total_cent >= desde });
      if (Object.keys(errores).length > 0) throw errorValidacion(errores);
      return limpios;
    },
  };
}
