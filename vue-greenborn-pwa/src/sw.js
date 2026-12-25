import { precacheAndRoute } from 'workbox-precaching'
import { registerRoute } from 'workbox-routing'
import { NetworkFirst } from 'workbox-strategies'

export const CACHE_COMPARTIDO = 'share-target'
export const CACHE_SIN_CONEXION = 'greenborn-sin-conexion'

/**
 * Inicializa el service worker base. Llamar desde el sw.js del proyecto:
 *   iniciarSw(self, { shareTarget: { action: '/share-target', redirect: '/#/compartir' }, extender: (self) => registrarPushListener(self) })
 * Opciones: manifest (OBLIGATORIO: self.__WB_MANIFEST), shareTarget (false = desactivado), apiCache (false = no se guarda nada de la API | { prefix:'/api/', cacheName }), sinConexion ({ url, cacheName }), extender(self).
 */
export function iniciarSw(sw, o = {}) {
  // Workbox necesita ver el literal `self.__WB_MANIFEST` en el sw.js del proyecto: se pasa como `manifest`.
  precacheAndRoute(o.manifest || [])

  sw.addEventListener('message', (e) => {
    if (e.data && e.data.type === 'SKIP_WAITING') sw.skipWaiting()
  })

  const st = o.shareTarget
  if (st) {
    const action = st.action || '/share-target'
    const campo = st.fileField || 'archivos'
    const cacheName = st.cacheName || CACHE_COMPARTIDO
    sw.addEventListener('fetch', (event) => {
      const url = new URL(event.request.url)
      if (event.request.method !== 'POST' || url.pathname !== action) return
      event.respondWith((async () => {
        try {
          const form = await event.request.formData()
          const cache = await caches.open(cacheName)
          await Promise.all((await cache.keys()).map((k) => cache.delete(k)))
          const texto = [form.get('title'), form.get('text'), form.get('url')]
            .filter((v) => typeof v === 'string' && v.trim()).join('\n')
          await cache.put(`${action}/texto`, new Response(texto))
          const archivos = form.getAll(campo).filter((f) => f && f.size)
          for (let i = 0; i < archivos.length; i++) {
            const f = archivos[i]
            await cache.put(`${action}/archivo/${i}`, new Response(f, {
              headers: { 'Content-Type': f.type || 'application/octet-stream', 'X-Nombre': encodeURIComponent(f.name || `archivo-${i + 1}`) },
            }))
          }
        } catch (e) {
          console.log('Error al recibir contenido compartido:', e)
        }
        return Response.redirect(st.redirect || '/', 303)
      })())
    })
  }

  if (o.apiCache !== false) {
    const prefix = (o.apiCache && o.apiCache.prefix) || '/api/'
    registerRoute(
      ({ url }) => url.origin === sw.location.origin && url.pathname.startsWith(prefix),
      new NetworkFirst({ cacheName: (o.apiCache && o.apiCache.cacheName) || 'api-cache' })
    )
  }

  if (o.sinConexion) {
    const { url, cacheName = CACHE_SIN_CONEXION } = o.sinConexion
    if (!url) throw new Error('iniciarSw: sinConexion requiere "url" (ej. /offline.html)')
    // Se pide al servidor al instalar el SW; si falla, la instalación falla y se reintenta más tarde.
    sw.addEventListener('install', (event) => {
      event.waitUntil((async () => {
        const cache = await caches.open(cacheName)
        await cache.add(new Request(url, { cache: 'reload' }))
      })())
    })
    // Navegaciones: siempre red; sin conexión, la página guardada. Nunca se guarda el HTML navegado.
    registerRoute(
      ({ request }) => request.mode === 'navigate',
      async ({ request }) => {
        try {
          return await fetch(request)
        } catch (e) {
          console.log('Sin conexión al navegar:', e)
          const cache = await caches.open(cacheName)
          const guardada = await cache.match(url)
          if (guardada) return guardada
          throw e
        }
      }
    )
  }

  if (typeof o.extender === 'function') o.extender(sw)
}

export default iniciarSw
