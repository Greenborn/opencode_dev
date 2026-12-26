/** Recupera avisos perdidos: pagos tardíos, reembolsos y contracargos hechos en Mercado Pago. */
export default {
  nombre: 'conciliarPagos',
  intervaloMs: 10 * 60 * 1000,
  async ejecutar(ctx) {
    await ctx.servicios.pagos.conciliarRecientes();
  },
};
