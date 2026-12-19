import { ref, computed } from 'vue'

export const CACHE_COMPARTIDO = 'share-target'

/**
 * Registra el SW con aviso de actualización. Opciones: onActualizacion() cuando hay SW nuevo en espera,
 * onRecargar() cuando el SW nuevo tomó control (si no se pasa, recarga la página).
 * Devuelve { actualizar } para activar el SW nuevo (SKIP_WAITING).
 */
export async function registrarSW({ onActualizacion, onRecargar } = {}) {
  const { registerSW } = await import('virtual:pwa-register')
  const actualizar = registerSW({
    onNeedRefresh() { onActualizacion && onActualizacion() },
  })
  if (typeof navigator !== 'undefined' && navigator.serviceWorker) {
    let recargado = false
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (recargado) return
      recargado = true
      if (onRecargar) onRecargar(); else location.reload()
    })
  }
  return { actualizar: () => actualizar(true) }
}

const promptInstalacion = ref(null)
const instalada = ref(false)
let escuchando = false

function escuchar() {
  if (escuchando || typeof window === 'undefined') return
  escuchando = true
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); promptInstalacion.value = e })
  window.addEventListener('appinstalled', () => { instalada.value = true; promptInstalacion.value = null })
  if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) instalada.value = true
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
