/** Inicio o fin de una promoción: regenera el HTML estático (3.20 G). */
export default {
  nombre: 'vigencias',
  intervaloMs: 60 * 1000,
  async ejecutar(ctx) {
    if (ctx.estatico) await ctx.estatico.revisarVigencias();
  },
};
