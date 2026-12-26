/**
 * Avisos por email de las solicitudes, al titular y al comercio, por la bandeja
 * `tienda_avisos`. Nunca llevan nombre, mensaje ni datos del pedido.
 */
export function crearAvisosSolicitud(ctx) {
  const datosDe = ({ codigo, tipo, derecho, estado, vence_en, verificada_en, verificacion_emitida_en }) =>
    ({ codigo, tipo, derecho, estado, vence_en, verificada: verificada_en !== null, verificacion_emitida_en });

  async function encolar(evento, solicitud, para, trx) {
    const destino = para === 'cliente'
      ? solicitud.email
      : (await ctx.servicios.configuracion.vigente({ trx })).marca.contacto.email;
    await ctx.servicios.notificaciones.encolar({ evento, destino, datos: { ...datosDe(solicitud), para } }, { trx });
  }

  return {
    async alta(solicitud, { trx }) {
      await encolar('solicitud.creada', solicitud, 'cliente', trx);
      await encolar('solicitud.creada', solicitud, 'comercio', trx);
    },
    async estado(solicitud, { trx }) {
      await encolar('solicitud.estado', solicitud, 'cliente', trx);
      await encolar('solicitud.estado', solicitud, 'comercio', trx);
    },
    /** Reenvío del código de verificación: solo al titular. */
    async codigo(solicitud, { trx }) {
      await encolar('solicitud.codigo', solicitud, 'cliente', trx);
    },
  };
}
