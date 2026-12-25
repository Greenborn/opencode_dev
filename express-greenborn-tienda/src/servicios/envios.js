// Dueño: agente 3D. Firmas y contrato en CONTRATO.md.
import { conflicto, errorValidacion } from '../errores.js';
import { costoZona, elegirZona, normalizarCodigoPostal } from '../dominio/envios.js';

export function crearServicioEnvios(ctx) {
  async function zonasDe(db, metodoIds) {
    const zonas = await db('tienda_envio_zonas').whereIn('metodo_id', metodoIds).where({ activa: true });
    const rangos = await db('tienda_envio_zona_cp').whereIn('zona_id', zonas.map((z) => z.id));
    return zonas.map((z) => ({ ...z, rangos: rangos.filter((r) => r.zona_id === z.id) }));
  }

  /** Opciones disponibles. Sin código postal no hay envíos por zona. */
  async function opciones({ codigo_postal, subtotal_cent, peso_g }, { trx } = {}) {
    const db = trx ?? ctx.knex;
    for (const [campo, valor] of Object.entries({ subtotal_cent, peso_g })) {
      if (!Number.isSafeInteger(valor) || valor < 0) throw errorValidacion({ [campo]: 'Debe ser un entero no negativo' });
    }
    const tipos = Object.entries(ctx.config.envios).filter(([, activo]) => activo).map(([tipo]) => tipo);
    const metodos = await db('tienda_envio_metodos').where({ activo: true }).whereIn('tipo', tipos)
      .orderBy('orden').orderBy('id');
    const zonas = await zonasDe(db, metodos.filter((m) => m.tipo === 'zona').map((m) => m.id));

    return metodos.flatMap((m) => {
      const base = {
        metodo_codigo: m.codigo,
        metodo_nombre: m.nombre,
        tipo: m.tipo,
        zona_nombre: null,
        costo_cent: m.tipo === 'retiro' ? 0 : null,
        plazo_texto: null,
        direccion_retiro: m.direccion_retiro,
        instrucciones: m.instrucciones,
      };
      if (m.tipo !== 'zona') return [base];
      if (codigo_postal === null) return [];
      const zona = elegirZona(zonas.filter((z) => z.metodo_id === m.id), { codigo_postal, peso_g });
      if (!zona) return [];
      return [{ ...base, zona_nombre: zona.nombre, costo_cent: costoZona(zona, subtotal_cent), plazo_texto: zona.plazo_texto }];
    });
  }

  return {
    async cotizar({ codigo_postal, subtotal_cent, peso_g }, opcionesTrx) {
      let cp = null;
      if (codigo_postal !== undefined && codigo_postal !== null && codigo_postal !== '') {
        cp = normalizarCodigoPostal(codigo_postal);
        if (cp === null) throw errorValidacion({ codigo_postal: 'Código postal inválido' });
      }
      return opciones({ codigo_postal: cp, subtotal_cent, peso_g }, opcionesTrx);
    },

    async resolver({ metodo_codigo, codigo_postal, subtotal_cent, peso_g }, opcionesTrx) {
      const disponibles = await this.cotizar({ codigo_postal, subtotal_cent, peso_g }, opcionesTrx);
      const opcion = disponibles.find((o) => o.metodo_codigo === metodo_codigo);
      if (!opcion) throw conflicto('ENVIO_NO_DISPONIBLE', 'La forma de entrega no está disponible para esa compra');
      return opcion;
    },
  };
}
