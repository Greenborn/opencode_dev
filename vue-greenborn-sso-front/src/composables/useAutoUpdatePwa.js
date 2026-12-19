import { ref } from 'vue'

const ESPERA_MAXIMA_MS = 30000

// Resuelve cuando el worker llega a alguno de los estados pedidos, queda descartado
// ('redundant') o se agota el tiempo.
function esperarEstado(worker, estados) {
  return new Promise((resolve) => {
    const timer = setTimeout(terminar, ESPERA_MAXIMA_MS)
    function terminar() {
      clearTimeout(timer)
      worker.removeEventListener('statechange', revisar)
      resolve()
    }
    function revisar() {
      if (estados.includes(worker.state) || worker.state === 'redundant') terminar()
    }
    worker.addEventListener('statechange', revisar)
    revisar()
  })
}

/**
 * Fuerza la búsqueda del Service Worker nuevo y no vuelve hasta que esté activado
 * (o enseguida si no hay ninguno pendiente). Evita recargar mientras el SW nuevo
 * todavía se descarga: la página reaparecería con el SW "en espera" y el aviso
 * de actualización volvería a mostrarse.
 */
export async function activarSwNuevo() {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return
  const registro = await navigator.serviceWorker.getRegistration()
  if (!registro) return
  await registro.update()
  const worker = registro.installing || registro.waiting
  if (!worker) return
  await esperarEstado(worker, ['installed', 'activating', 'activated'])
  worker.postMessage({ type: 'SKIP_WAITING' })
  await esperarEstado(worker, ['activated'])
}

let recargando = false

/**
 * Recarga con una URL distinta (`?v=timestamp`). Motivo: si el servidor no envía
 * Cache-Control para index.html, el navegador puede servirlo de su caché heurística
 * y la versión vieja reaparecería. Se protege contra llamadas repetidas.
 */
export function recargarConVersion() {
  if (typeof window === 'undefined' || recargando) return
  recargando = true
  const url = new URL(window.location.href)
  url.searchParams.set('v', Date.now())
  window.location.replace(url.toString())
}

/**
 * Lógica de autoactualización de PWA (vite-plugin-pwa, `generateSW` o `injectManifest`, `registerType: 'prompt'`),
 * extraída de sistema-gestion-interno para reusar en cualquier app Greenborn.
 *
 * No registra el service worker por sí mismo: la app sigue llamando a
 * `useRegisterSW` (o `registerSW`) de `virtual:pwa-register/vue` (o la variante
 * plana) y conecta sus callbacks con `marcarActualizacionDisponible` /
 * `onNeedReload: recargar` (para que haya una sola recarga, con URL distinta).
 * Esto evita acoplar el paquete a la config de
 * Vite de cada proyecto (que define su propio `sw.js` con workbox).
 *
 * Opciones:
 * - versionUrl: ruta de un JSON `{ version }` servido sin cache (default '/version.json').
 *   Pasar `null` desactiva el polling por versión (solo se detecta por `onNeedRefresh`).
 * - currentVersion: versión actual del build (ej. `package.json`'s version), para comparar.
 * - checkIntervalMs: intervalo de polling (default 5 minutos).
 * - autoApplyOnHidden: si true, aplica la actualización sola cuando la pestaña
 *   pasa a segundo plano y hay una actualización pendiente (default false).
 */
export function useAutoUpdatePwa(options = {}) {
  const {
    versionUrl = '/version.json',
    currentVersion = null,
    checkIntervalMs = 5 * 60 * 1000,
    autoApplyOnHidden = false,
  } = options

  const updateAvailable = ref(false)
  const actualizando = ref(false)
  let pollTimer = null
  let visibilityListenerAdded = false
  let autoApplyListenerAdded = false

  async function checkVersion() {
    if (!versionUrl) return
    try {
      const res = await fetch(`${versionUrl}?t=${Date.now()}`, { cache: 'no-store' })
      if (!res.ok) return
      const data = await res.json()
      if (data.version && data.version !== currentVersion) {
        marcarActualizacionDisponible()
      }
    } catch {
      // Sin conexión o version.json no disponible: no interrumpir al usuario.
    }
  }

  function iniciarPolling() {
    checkVersion()
    if (!pollTimer && versionUrl) {
      pollTimer = setInterval(checkVersion, checkIntervalMs)
    }
    if (!visibilityListenerAdded) {
      visibilityListenerAdded = true
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') checkVersion()
      })
    }
  }

  // Compatibilidad: antes guardaba updateServiceWorker; ahora aplicarActualizacion()
  // no lo necesita (activarSwNuevo habla directo con el registro). Se mantiene para
  // no romper a los consumidores que todavía lo llaman.
  function registrarActualizacionSw() {}

  function marcarActualizacionDisponible() {
    updateAvailable.value = true
    if (autoApplyOnHidden) activarAutoApplyOnHidden()
  }

  function activarAutoApplyOnHidden() {
    if (autoApplyListenerAdded) return
    autoApplyListenerAdded = true
    const aplicar = () => {
      if (document.visibilityState === 'hidden' && updateAvailable.value) {
        document.removeEventListener('visibilitychange', aplicar)
        autoApplyListenerAdded = false
        aplicarActualizacion()
      }
    }
    document.addEventListener('visibilitychange', aplicar)
  }

  // Busca el SW nuevo, espera a que se instale y active, y recién entonces recarga
  // con una URL distinta. `updateServiceWorker` de vite-plugin-pwa solo envía
  // SKIP_WAITING y resuelve: no espera la instalación ni evita el index.html cacheado.
  async function aplicarActualizacion() {
    if (actualizando.value) return
    actualizando.value = true
    try {
      await activarSwNuevo()
    } catch {
      // Sin SW o sin red: se recarga igual.
    }
    recargarConVersion()
  }

  return {
    updateAvailable,
    actualizando,
    recargar: recargarConVersion,
    iniciarPolling,
    checkVersion,
    registrarActualizacionSw,
    marcarActualizacionDisponible,
    aplicarActualizacion,
  }
}
