// Dueño: agente 4A.
export default {
  nombre: 'expirarPedidos',
  intervaloMs: 60 * 1000,
  async ejecutar(ctx) {
    await ctx.servicios.pedidos.expirarVencidos();
  },
};
