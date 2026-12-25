// Dueño: agente 4C (avisos pendientes por email).
export default {
  nombre: 'procesarBandeja',
  intervaloMs: 30 * 1000,
  async ejecutar(ctx) {
    await ctx.servicios.notificaciones.procesar();
  },
};
