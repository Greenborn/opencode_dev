// Dueño: agente 4A (carritos vencidos, tokens de cuenta usados o vencidos).
export default {
  nombre: 'purgar',
  intervaloMs: 60 * 60 * 1000,
  async ejecutar(ctx) {
    const ahora = ctx.reloj().toISOString();
    await ctx.knex('tienda_idempotencia').where('vence_en', '<=', ahora).del();
    // Los ítems se borran en cascada.
    await ctx.knex('tienda_carritos').where('vence_en', '<=', ahora).del();
    await ctx.knex('tienda_tokens_cuenta').where('vence_en', '<=', ahora).orWhereNotNull('usado_en').del();
  },
};
