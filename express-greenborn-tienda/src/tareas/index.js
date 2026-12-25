import expirarPedidos from './expirarPedidos.js';
import procesarBandeja from './procesarBandeja.js';
import purgar from './purgar.js';
import vigencias from './vigencias.js';

const TAREAS = [expirarPedidos, procesarBandeja, purgar, vigencias];

/** Programa las tareas periódicas. Se arrancan explícitamente y nunca se solapan. */
export function crearTareas(ctx, listo) {
  const relojes = [];
  const enCurso = new Map();

  function ejecutar(nombre) {
    const tarea = TAREAS.find((t) => t.nombre === nombre);
    if (!tarea) throw new Error(`[tienda] tarea desconocida: ${nombre}`);
    if (!enCurso.has(nombre)) {
      enCurso.set(nombre, listo.then(() => tarea.ejecutar(ctx)).finally(() => enCurso.delete(nombre)));
    }
    return enCurso.get(nombre);
  }

  return {
    ejecutar,
    iniciar() {
      if (relojes.length > 0) return;
      if (!ctx.estatico) ctx.logger.warn('[tienda] sin tienda.estatico(): no hay HTML estático, metatags ni sitemap');
      // Barrido de la bandeja de Mercado Pago (lo crea rutas/webhooks.js).
      if (ctx.receptorMp) ctx.receptorMp.iniciar();
      for (const tarea of TAREAS) {
        const reloj = setInterval(() => {
          ejecutar(tarea.nombre).catch((error) => ctx.logger.error(`[tienda] falló la tarea ${tarea.nombre}:`, error));
        }, tarea.intervaloMs);
        reloj.unref();
        relojes.push(reloj);
      }
    },
    async detener() {
      relojes.splice(0).forEach(clearInterval);
      if (ctx.receptorMp) await ctx.receptorMp.detener();
      if (ctx.estatico) await ctx.estatico.detener();
      await Promise.allSettled([...enCurso.values()]);
    },
  };
}
