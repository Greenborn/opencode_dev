import { ref, computed } from 'vue'
import { CACHES_BAJA } from './sw-baja.js'

export const CACHE_COMPARTIDO = 'share-target'

/**
 * Registra el SW con aviso de actualización. Opciones: onActualizacion() cuando hay SW nuevo en espera,
 * onRecargar() cuando el SW nuevo tomó control (si no se pasa, recarga la página).
 * Devuelve { actualizar } para activar el SW nuevo (SKIP_WAITING).
 */
export async function registrarSW({ onActualizacion, onRecargar } = {}) {
  desactivada = false
  const { registerSW } = await import('virtual:pwa-register')
  const actualizar = registerSW({
    onNeedRefresh() { onActualizacion && onActualizacion() },
  })
  if (typeof navigator !== 'undefined' && navigator.serviceWorker) {
    let recargado = false
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      // Tras desactivarPwa() el cambio de SW es la baja: no se recarga.
      if (recargado || desactivada) return
      recargado = true
      if (onRecargar) onRecargar(); else location.reload()
    })
  }
  return { actualizar: () => actualizar(true) }
}

let desactivada = false
const promptInstalacion = ref(null)
const instalada = ref(false)
let escuchando = false

function escuchar() {
  if (escuchando || typeof window === 'undefined') return
  escuchando = true
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); promptInstalacion.value = e })
  window.addEventListener('appinstalled', () => { instalada.value = true; promptInstalacion.value = null })
  if (estaInstalada()) instalada.value = true
}

/** Estado reactivo de instalación. Llamar una vez temprano (ej. en main.js) para no perder el evento. */
export function useInstalacionPwa() {
  escuchar()
  return {
    puedeInstalar: computed(() => promptInstalacion.value !== null && !instalada.value),
    instalada,
    instalar: instalarPwa,
  }
}

export const TEXTO_AVISO_NO_CHROME =
  'Recomendamos instalar esta aplicación desde Google Chrome. Las políticas monopólicas de Google ' +
  'recortan a propósito funciones de la aplicación en otros navegadores. ¿Querés instalarla igual?'

/**
 * true si el navegador es de Android pero NO es Google Chrome (Brave, Samsung Internet, Edge, Opera,
 * Firefox, Chromium, etc.). Heurística por user agent y navigator.userAgentData; no es 100% exacta.
 */
export function esAndroidNoChrome(nav = typeof navigator !== 'undefined' ? navigator : null) {
  if (!nav) return false
  const ua = nav.userAgent || ''
  if (!/Android/i.test(ua)) return false
  if (nav.brave) return true
  if (/EdgA|EdgT|Edg\/|SamsungBrowser|OPR\/|Opera|Vivaldi|YaBrowser|Firefox|DuckDuckGo|UCBrowser|Brave/i.test(ua)) return true
  const marcas = (nav.userAgentData && nav.userAgentData.brands || []).map((b) => b.brand)
  return marcas.length > 0 && !marcas.includes('Google Chrome')
}

/**
 * Instala la PWA (muestra el prompt nativo). Opción confirmarNoChrome({ texto }): si el navegador es
 * Android distinto de Chrome, se llama antes del prompt y debe devolver (o resolver) true para seguir.
 * Pensada para que el proyecto muestre su propio modal (el paquete no depende de ninguna librería de modals).
 * Devuelve true si la instalación fue aceptada.
 */
export async function instalarPwa({ confirmarNoChrome } = {}) {
  const p = promptInstalacion.value
  if (!p) return false
  if (confirmarNoChrome && esAndroidNoChrome()) {
    const seguir = await confirmarNoChrome({ texto: TEXTO_AVISO_NO_CHROME })
    if (!seguir) return false
  }
  p.prompt()
  const { outcome } = await p.userChoice
  if (outcome === 'accepted') instalada.value = true
  promptInstalacion.value = null
  return outcome === 'accepted'
}

/** Lee lo compartido guardado por el SW: { texto, archivos: [{ blob, nombre, url }] }. Liberar con URL.revokeObjectURL. */
export async function leerCompartido({ action = '/share-target', cacheName = CACHE_COMPARTIDO } = {}) {
  const res = { texto: '', archivos: [] }
  try {
    const cache = await caches.open(cacheName)
    const t = await cache.match(`${action}/texto`)
    res.texto = t ? await t.text() : ''
    for (let i = 0; ; i++) {
      const r = await cache.match(`${action}/archivo/${i}`)
      if (!r) break
      const blob = await r.blob()
      res.archivos.push({ blob, nombre: decodeURIComponent(r.headers.get('X-Nombre') || `archivo-${i + 1}`), url: URL.createObjectURL(blob) })
    }
  } catch (e) {
    console.log('Error al leer contenido compartido:', e)
  }
  return res
}

export async function limpiarCompartido(cacheName = CACHE_COMPARTIDO) {
  await caches.delete(cacheName)
}

const navegadorActual = () => (typeof navigator !== 'undefined' ? navigator : null)

/** true en iPhone, iPod e iPad (incluido el iPad que se presenta como Mac). */
export function esIos(nav = navegadorActual()) {
  if (!nav) return false
  const ua = String(nav.userAgent)
  if (/iPad|iPhone|iPod/.test(ua)) return true
  return /Macintosh/.test(ua) && nav.maxTouchPoints > 1
}

/** true en el navegador embebido de redes sociales y otras apps (heurística por user agent). */
export function esNavegadorInterno(nav = navegadorActual()) {
  if (!nav) return false
  const ua = String(nav.userAgent)
  if (/FBAN|FBAV|FB_IAB|Instagram|Line\/|MicroMessenger|Twitter|TikTok|musical_ly|Snapchat|Pinterest|LinkedInApp|; wv\)/.test(ua)) return true
  // En iOS las vistas web embebidas no incluyen "Safari/".
  return esIos(nav) && !/Safari\//.test(ua)
}

/** true si la app corre instalada (display-mode standalone o navigator.standalone en iOS). */
export function estaInstalada(win = typeof window !== 'undefined' ? window : null) {
  if (!win) return false
  if (win.navigator && win.navigator.standalone === true) return true
  return Boolean(win.matchMedia && win.matchMedia('(display-mode: standalone)').matches)
}

export const CLAVE_RECHAZO = 'greenborn-pwa-rechazo'

/**
 * Memoria del "Ahora no". dias (obligatorio): días sin volver a ofrecer.
 * almacen: con la interfaz de localStorage (default). Devuelve { vigente, registrar, limpiar }.
 * Si el almacén falla (modo privado, cuota), el rechazo vale solo mientras dure la página.
 */
export function crearRechazoInstalacion({ dias, clave = CLAVE_RECHAZO, almacen, ahora = Date.now } = {}) {
  if (typeof dias !== 'number' || !Number.isFinite(dias) || dias < 0) {
    throw new Error('crearRechazoInstalacion: "dias" es obligatorio (número >= 0)')
  }
  let enMemoria = null
  const usar = (accion) => {
    try {
      let destino = almacen
      if (!destino) destino = localStorage
      return { valor: accion(destino) }
    } catch (e) {
      console.log('PWA: no se pudo acceder al almacenamiento del rechazo de instalación:', e)
      return null
    }
  }
  return {
    vigente() {
      const leido = usar((a) => a.getItem(clave))
      let fecha = enMemoria
      if (leido && leido.valor !== null) fecha = Number(leido.valor)
      return fecha !== null && ahora() - fecha < dias * 86400000
    },
    registrar() {
      enMemoria = ahora()
      usar((a) => a.setItem(clave, String(enMemoria)))
    },
    limpiar() {
      enMemoria = null
      usar((a) => a.removeItem(clave))
    },
  }
}

/**
 * Oferta de instalación con iOS y memoria del rechazo. Opciones de crearRechazoInstalacion.
 * modo: 'prompt' (diálogo nativo) | 'ios' (mostrar instrucciones) | null (no ofrecer nada).
 * disponible: hay forma de instalar (entrada permanente "Instalar app").
 * visible: disponible y sin rechazo vigente (aviso no bloqueante).
 * instalar(opts de instalarPwa) -> 'aceptada' | 'rechazada' | 'instrucciones' | 'no-disponible'.
 */
export function useOfertaInstalacion(opciones = {}) {
  escuchar()
  const rechazo = crearRechazoInstalacion(opciones)
  const rechazada = ref(rechazo.vigente())
  const nav = navegadorActual()
  const ios = esIos(nav) && !esNavegadorInterno(nav)
  const modo = computed(() => {
    if (instalada.value) return null
    if (promptInstalacion.value !== null) return 'prompt'
    return ios ? 'ios' : null
  })
  const rechazar = () => { rechazo.registrar(); rechazada.value = true }
  return {
    modo,
    disponible: computed(() => modo.value !== null),
    visible: computed(() => modo.value !== null && !rechazada.value),
    rechazar,
    async instalar(opts) {
      if (modo.value === null) return 'no-disponible'
      if (modo.value === 'ios') return 'instrucciones'
      if (await instalarPwa(opts)) return 'aceptada'
      rechazar()
      return 'rechazada'
    },
  }
}

/**
 * Baja de una PWA ya instalada: anula la suscripción push y desregistra el SW `swUrl`, y borra las cachés
 * cuyo nombre empiece con alguno de `prefijos`. No toca localStorage, sesión ni cachés ajenas, y no recarga.
 * Devuelve { desregistrados, cachesBorradas, suscripcionesAnuladas, errores }.
 */
export async function desactivarPwa({ swUrl = '/sw.js', prefijos = CACHES_BAJA } = {}) {
  desactivada = true
  const res = { desregistrados: 0, cachesBorradas: [], suscripcionesAnuladas: 0, errores: [] }
  const fallo = (paso, e) => { console.log(`PWA: error al ${paso}:`, e); res.errores.push(e) }

  const nav = navegadorActual()
  if (nav && nav.serviceWorker) {
    try {
      const ruta = new URL(swUrl, location.origin).pathname
      for (const registro of await nav.serviceWorker.getRegistrations()) {
        const worker = [registro.active, registro.waiting, registro.installing].find(Boolean)
        if (!worker || new URL(worker.scriptURL).pathname !== ruta) continue
        try {
          const suscripcion = registro.pushManager ? await registro.pushManager.getSubscription() : null
          if (suscripcion && await suscripcion.unsubscribe()) res.suscripcionesAnuladas++
        } catch (e) {
          fallo('anular la suscripción push', e)
        }
        if (await registro.unregister()) res.desregistrados++
      }
    } catch (e) {
      fallo('desregistrar el service worker', e)
    }
  }

  if (typeof caches !== 'undefined') {
    try {
      for (const nombre of await caches.keys()) {
        if (prefijos.some((p) => nombre.startsWith(p)) && await caches.delete(nombre)) res.cachesBorradas.push(nombre)
      }
    } catch (e) {
      fallo('borrar las cachés', e)
    }
  }
  return res
}

/**
 * Si falla la carga de un chunk (evento vite:preloadError, típico tras un despliegue) recarga una vez.
 * No vuelve a recargar dentro de `ventanaMs`. Devuelve una función para dejar de escuchar.
 */
export function recargarSiFallaChunk({ ventanaMs = 60000, clave = 'greenborn-pwa-recarga-chunk' } = {}) {
  if (typeof window === 'undefined') return () => {}
  const alFallar = (evento) => {
    console.log('PWA: falló la carga de un chunk:', evento.payload)
    try {
      const anterior = sessionStorage.getItem(clave)
      if (anterior !== null && Date.now() - Number(anterior) < ventanaMs) return
      sessionStorage.setItem(clave, String(Date.now()))
    } catch (e) {
      // Sin almacenamiento no se puede garantizar una sola recarga: no se recarga.
      console.log('PWA: no se recarga, sessionStorage no disponible:', e)
      return
    }
    evento.preventDefault()
    location.reload()
  }
  window.addEventListener('vite:preloadError', alFallar)
  return () => window.removeEventListener('vite:preloadError', alFallar)
}
