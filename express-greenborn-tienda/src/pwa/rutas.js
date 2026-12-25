/** `tienda.pwa({ swFile })`: rutas de la raíz, se montan antes de los estáticos. */
import { readFile } from 'node:fs/promises';
import express from 'express';
import { envolver, manejadorErrores } from '../middlewares/errores.js';
import { crearIconos, TIPOS } from './iconos.js';
import { armarManifest } from './manifest.js';
import { paginaSinConexion } from './sinConexion.js';

export function crearRouterPwa(ctx, listo, { swFile } = {}) {
  if (ctx.config.modulos.pwa && (typeof swFile !== 'string' || swFile === '')) {
    throw new Error('[tienda] pwa: swFile es obligatorio (ruta del service worker compilado)');
  }
  const router = express.Router();
  const icono = crearIconos(ctx);
  let baja = null;

  async function swDeBaja() {
    if (baja === null) {
      const { codigoSwBaja, CACHES_BAJA } = await import('@greenborn/vue-greenborn-pwa/sw-baja');
      baja = codigoSwBaja({ prefijos: [...CACHES_BAJA, 'tienda-'] });
    }
    return baja;
  }

  /** Ruta que solo existe con la PWA activa; inactiva responde 404 sin seguir a los estáticos. */
  const soloActiva = (ruta, responder) => router.get(ruta, envolver(async (req, res) => {
    await listo;
    const estado = await ctx.servicios.pwa.estado();
    if (!estado.activa) return res.status(404).set('Cache-Control', 'no-cache').type('text').send('No encontrado');
    return responder(req, res, estado);
  }));

  router.get('/sw.js', envolver(async (req, res) => {
    await listo;
    const { activa } = await ctx.servicios.pwa.estado();
    const codigo = activa ? await readFile(swFile, 'utf8') : await swDeBaja();
    res.set('Cache-Control', 'no-cache').type('application/javascript').send(codigo);
  }));

  soloActiva('/manifest.webmanifest', (req, res, estado) => {
    res.set('Cache-Control', 'no-cache').type('application/manifest+json').send(JSON.stringify(armarManifest(estado)));
  });

  soloActiva('/offline.html', (req, res, estado) => {
    res.set('Cache-Control', 'no-cache').type('html').send(paginaSinConexion(estado));
  });

  soloActiva('/pwa/icono-:tipo.png', async (req, res, estado) => {
    const { tipo } = req.params;
    if (!TIPOS.includes(tipo)) return res.status(404).type('text').send('No encontrado');
    const png = await icono(estado, tipo);
    // Solo la URL con la versión vigente se puede guardar para siempre.
    const cache = req.query.v === estado.version ? 'public, max-age=31536000, immutable' : 'no-cache';
    return res.set('Cache-Control', cache).type('png').send(png);
  });

  router.use(manejadorErrores(ctx.logger));
  return router;
}
