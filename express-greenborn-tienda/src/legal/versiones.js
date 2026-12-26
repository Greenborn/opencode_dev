/** Texto vigente, versión y fecha de cada documento legal. */
import { validarEditable } from '../config/editable.js';
import { noEncontrado } from '../errores.js';
import { DOCUMENTOS, VERSION_PLANTILLA, VIGENCIA_PLANTILLA } from './textos.js';

/** Aparecen en las plantillas: cambiarlas también cambia el documento y suma versión. */
const CLAVES_MARCA = ['marca.nombre', 'marca.contacto.email'];
const CLAVES_RESPONSABLE = ['nombre', 'documento', 'domicilio', 'email'].map((c) => `legal.responsable.${c}`);

export function crearServicioLegal(ctx) {
  const db = (trx) => trx ?? ctx.knex;

  async function documento({ documento: nombre }, { trx } = {}) {
    if (!Object.hasOwn(DOCUMENTOS, nombre)) throw noEncontrado('El documento no existe');
    const { titulo, clave, plantilla } = DOCUMENTOS[nombre];
    const filas = await db(trx)('tienda_configuracion').whereIn('clave', [clave, ...CLAVES_RESPONSABLE, ...CLAVES_MARCA]);

    const responsable = { ...ctx.config.legal.responsable };
    let propio = null;
    // Cada guardado desde el panel suma: la versión nunca retrocede.
    let version = VERSION_PLANTILLA;
    let actualizado_en = `${VIGENCIA_PLANTILLA}T12:00:00.000Z`;
    for (const fila of filas) {
      version += fila.version;
      if (fila.actualizado_en > actualizado_en) actualizado_en = fila.actualizado_en;
      let valor;
      try {
        valor = validarEditable(fila.clave, JSON.parse(fila.valor_json), ctx.config);
      } catch (error) {
        ctx.logger.error(`[tienda] configuración guardada inválida (${fila.clave}), se ignora: ${error.message}`);
        continue;
      }
      if (CLAVES_MARCA.includes(fila.clave)) continue; // su valor sale de `vigente()`
      if (fila.clave === clave) propio = valor;
      else responsable[fila.clave.split('.').at(-1)] = valor;
    }
    // `null` (sin guardar o vuelto al respaldo): texto de la configuración fija y, sin él, la plantilla.
    const texto = propio === null ? ctx.config.legal[clave.split('.')[1]] : propio;
    const { marca } = await ctx.servicios.configuracion.vigente({ trx });

    return {
      documento: nombre,
      titulo,
      contenido_md: texto === null ? plantilla({
        responsable,
        nombreMarca: marca.nombre,
        emailContacto: marca.contacto.email,
        mercadoPago: ctx.mercadoPago !== null,
        google: ctx.config.clientes.ingresoGoogle,
        incluyenIva: ctx.config.precios.incluyenIva,
        plazos: ctx.config.legal.plazos,
        arrepentimientoDesde: ctx.config.legal.arrepentimientoDesde,
      }) : texto,
      version,
      actualizado_en,
      borrador: texto === null,
    };
  }

  return {
    documento,

    async listar() {
      const salida = [];
      for (const nombre of Object.keys(DOCUMENTOS)) {
        const { contenido_md, ...resumen } = await documento({ documento: nombre });
        salida.push(resumen);
      }
      return salida;
    },

    /** Versión de la política de privacidad que se guarda al registrarse o comprar. */
    async versionPolitica({ trx } = {}) {
      return String((await documento({ documento: 'privacidad' }, { trx })).version);
    },
  };
}
