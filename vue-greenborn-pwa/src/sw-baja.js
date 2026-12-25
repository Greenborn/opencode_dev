// Service worker de baja: reemplaza al anterior, borra sus cachés y se desregistra.

/** Prefijos de las cachés que crean este paquete y Workbox. */
export const CACHES_BAJA = Object.freeze(['workbox-precache', 'api-cache', 'share-target', 'greenborn-sin-conexion'])

/**
 * Para un sw.js compilado por el proyecto: iniciarSwBaja(self, { prefijos }).
 * `prefijos` reemplaza a CACHES_BAJA. No fuerza recargas ni toca cachés con otros nombres.
 * La función no usa nada externo (salvo el default): codigoSwBaja() la serializa.
 */
export function iniciarSwBaja(sw, { prefijos = CACHES_BAJA } = {}) {
  sw.addEventListener('install', () => { sw.skipWaiting() })
  sw.addEventListener('activate', (event) => {
    event.waitUntil((async () => {
      try {
        const nombres = await sw.caches.keys()
        await Promise.all(nombres
          .filter((nombre) => prefijos.some((p) => nombre.startsWith(p)))
          .map((nombre) => sw.caches.delete(nombre)))
      } catch (e) {
        console.log('SW de baja: error al borrar cachés:', e)
      }
      try {
        await sw.registration.unregister()
      } catch (e) {
        console.log('SW de baja: error al desregistrar:', e)
      }
    })())
  })
}

/** Texto de un service worker de baja autocontenido, para que el servidor lo entregue como /sw.js. */
export function codigoSwBaja({ prefijos = CACHES_BAJA } = {}) {
  if (!Array.isArray(prefijos) || prefijos.some((p) => typeof p !== 'string' || p === '')) {
    throw new Error('codigoSwBaja: "prefijos" debe ser un array de textos no vacíos')
  }
  return `;(${iniciarSwBaja.toString()})(self, ${JSON.stringify({ prefijos })});\n`
}
