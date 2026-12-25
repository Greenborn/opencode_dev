/** Complemento de Vite: en desarrollo sirve el HTML generado igual que nginx. */
import { resolve } from 'node:path';
import { crearMiddleware } from './middleware.js';

export function tiendaEstatico({ directorio, basePanel } = {}) {
  if (typeof directorio !== 'string' || directorio === '') throw new Error('tiendaEstatico: "directorio" es obligatorio');
  return {
    name: 'greenborn-tienda-estatico',
    apply: 'serve',
    configureServer(server) {
      // Se agrega antes que los middlewares de Vite, incluido su respaldo a index.html.
      server.middlewares.use(crearMiddleware({
        directorio: resolve(server.config.root, directorio),
        basePanel,
        modo: 'vite',
        transformar: (url, html) => server.transformIndexHtml(url, html),
      }));
    },
  };
}
