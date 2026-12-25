/** Solicitudes abiertas con el plazo de respuesta pasado. */
export default {
  nombre: 'vencerSolicitudes',
  intervaloMs: 10 * 60 * 1000,
  async ejecutar(ctx) {
    await ctx.servicios.solicitudes.vencer();
  },
};
