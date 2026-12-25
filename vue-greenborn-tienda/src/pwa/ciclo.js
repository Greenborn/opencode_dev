import { computed, effectScope, reactive, shallowRef, watch } from 'vue'
import { useTienda } from '../core/contexto.js'

/** Cachés que se borran al apagar la PWA: solo las propias. */
export const PREFIJOS_CACHE = ['workbox-precache', 'tienda-', 'greenborn-sin-conexion']

const REQUERIDAS = ['registrarSW', 'useInstalacionPwa', 'useOfertaInstalacion', 'desactivarPwa', 'recargarSiFallaChunk', 'useAutoUpdatePwa']

/**
 * Ciclo de la PWA (3.16). El paquete no importa `vue-greenborn-pwa`: el proyecto
 * pasa sus funciones (y `useAutoUpdatePwa`, y opcionalmente `suscribirPush`) en
 * `pwa`, así no depende del módulo virtual de Vite.
 */
export function crearCicloPwa({ pwa, config, http, sso, ventana = window }) {
  for (const nombre of REQUERIDAS) {
    if (typeof pwa[nombre] !== 'function') throw new Error(`crearTiendaVue: pwa.${nombre} es obligatorio`)
  }
  const nav = ventana.navigator
  const versionUrl = pwa.version?.versionUrl ?? null
  const auto = pwa.useAutoUpdatePwa({ versionUrl, currentVersion: pwa.version?.currentVersion ?? null, autoApplyOnHidden: false })
  const red = reactive({ cortada: nav.onLine === false })
  const oferta = shallowRef(null)
  let registrado = false
  let dejarDeRecargar = null

  function activar() {
    pwa.useInstalacionPwa()
    oferta.value = pwa.useOfertaInstalacion({ dias: config.pwa.diasSinReofrecer })
    if (versionUrl !== null) auto.iniciarPolling()
    if (registrado) return
    registrado = true
    dejarDeRecargar = pwa.recargarSiFallaChunk()
    Promise.resolve(pwa.registrarSW({ onActualizacion: auto.marcarActualizacionDisponible, onRecargar: auto.recargar }))
      .catch((error) => {
        registrado = false
        console.error('[tienda] no se pudo registrar el service worker:', error)
      })
  }

  function desactivar() {
    oferta.value = null
    registrado = false
    if (typeof dejarDeRecargar === 'function') dejarDeRecargar()
    Promise.resolve(pwa.desactivarPwa({ prefijos: PREFIJOS_CACHE }))
      .catch((error) => console.error('[tienda] no se pudo desactivar la PWA:', error))
  }

  const alConectar = () => { red.cortada = false }
  const alDesconectar = () => { red.cortada = true }
  ventana.addEventListener('online', alConectar)
  ventana.addEventListener('offline', alDesconectar)

  const alcance = effectScope(true)
  const derivados = alcance.run(() => {
    watch(() => config.pwa?.activa, (activa) => {
      if (activa === true) activar()
      else if (activa === false) desactivar()
    }, { immediate: true })

    const activa = computed(() => config.pwa?.activa === true)
    const disponible = computed(() => activa.value && oferta.value !== null && oferta.value.disponible.value)
    return {
      activa,
      disponible,
      ofrecer: computed(() => disponible.value && config.pwa.ofrecerInstalacion === true && oferta.value.visible.value),
      sinConexion: computed(() => activa.value && red.cortada),
      hayActualizacion: computed(() => activa.value && auto.updateAvailable.value),
      actualizando: computed(() => auto.actualizando.value),
      conPush: computed(() => activa.value && config.pwa.push === true && typeof pwa.suscribirPush === 'function'
        && sso.isAuthenticated.value),
    }
  })

  const pushSoportado = () => 'serviceWorker' in nav && 'PushManager' in ventana

  async function suscripcionActual() {
    if (!('serviceWorker' in nav)) return null
    const registro = await nav.serviceWorker.getRegistration()
    if (!registro || !registro.pushManager) return null
    return registro.pushManager.getSubscription()
  }

  /** `vue-greenborn-notificaciones` espera un cliente al estilo axios (`{ data: cuerpo }`). */
  const httpPush = {
    get: async (url) => ({ data: await http.solicitar('GET', url, { completo: true }) }),
    post: async (url, body) => ({ data: await http.solicitar('POST', url, { body, completo: true }) }),
  }

  return {
    ...derivados,
    instalar: () => (oferta.value === null ? Promise.resolve('no-disponible') : oferta.value.instalar()),
    rechazar: () => oferta.value?.rechazar(),
    actualizar: () => auto.aplicarActualizacion(),
    pushSoportado,
    /** En iOS el push solo existe con la app instalada. */
    pushExigeInstalar: () => typeof pwa.esIos === 'function' && typeof pwa.estaInstalada === 'function'
      && pwa.esIos() && !pwa.estaInstalada(),
    suscripto: async () => (await suscripcionActual()) !== null,
    /** Pide permiso: llamar solo desde un botón. */
    suscribir: () => pwa.suscribirPush({
      http: httpPush, vapidKeyEndpoint: '/mi/push/vapid-public-key', subscribeEndpoint: '/mi/push/suscripcion',
    }),
    /** Se llama antes de cerrar sesión (la baja en el servidor exige sesión). Nunca lanza. */
    async anularPush() {
      try {
        const suscripcion = await suscripcionActual()
        if (suscripcion === null) return
        try {
          await http.solicitar('DELETE', '/mi/push/suscripcion', { body: { endpoint: suscripcion.endpoint } })
        } catch (error) {
          console.error('[tienda] no se pudo dar de baja la suscripción push en el servidor:', error)
        }
        await suscripcion.unsubscribe()
      } catch (error) {
        console.error('[tienda] no se pudo anular la suscripción push:', error)
      }
    },
    detener() {
      alcance.stop()
      ventana.removeEventListener('online', alConectar)
      ventana.removeEventListener('offline', alDesconectar)
    },
  }
}

/** `true` si la app (PWA activa) está sin red: deshabilita comprar y pagar. */
export function useSinConexion() {
  const { pwa } = useTienda()
  return computed(() => pwa !== null && pwa.sinConexion.value)
}
