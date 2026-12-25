// Dueño: agente 3D. Firmas y contrato en CONTRATO.md.
import { conflicto } from '../errores.js';

export function crearServicioMediosPago(ctx) {
  async function listarActivos({ total_cent } = {}, { trx } = {}) {
    const filas = await (trx ?? ctx.knex)('tienda_medios_pago').where({ activo: true }).orderBy('orden').orderBy('id');
    return filas.filter((m) => {
      if (m.proveedor === 'mercado_pago' && !ctx.mercadoPago) return false;
      if (total_cent === undefined) return true;
      if (m.minimo_cent !== null && total_cent < m.minimo_cent) return false;
      return m.maximo_cent === null || total_cent <= m.maximo_cent;
    });
  }

  return {
    listarActivos,

    async obtenerActivo({ codigo, total_cent }, opciones) {
      const medio = (await listarActivos({ total_cent }, opciones)).find((m) => m.codigo === codigo);
      if (!medio) throw conflicto('MEDIO_PAGO_INVALIDO', 'El medio de pago no está disponible');
      return medio;
    },
  };
}
