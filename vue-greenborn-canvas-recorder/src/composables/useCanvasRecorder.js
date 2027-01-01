import { computed, getCurrentScope, onScopeDispose, ref, shallowRef, toValue } from 'vue'
import { crearClienteGrabador } from '../utils/cliente.js'

const REINTENTOS = 5
const ESPERA_MAXIMA_MS = 5000

const esTransitorio = (fallo) => fallo.codigo === 'SIN_CONEXION' || fallo.http >= 500

/**
 * Ciclo completo de una grabación: crear, seguir el progreso y bajar el video.
 * `estado`: inactivo | en_cola | grabando | bajando | lista | error | cancelada
 *
 * @param {object} config - { apiBase, obtenerHeaders, intervaloMs }
 *   `apiBase` puede ser un string, un ref o un getter; se lee al iniciar cada grabación.
 */
export function useCanvasRecorder({ apiBase, obtenerHeaders, intervaloMs = 500 }) {
  const nuevoCliente = () => crearClienteGrabador({ apiBase: toValue(apiBase), obtenerHeaders })
  // Valida la configuración al montar, no recién al grabar.
  let cliente = nuevoCliente()

  const estado = ref('inactivo')
  const progreso = ref(0)
  const error = shallowRef(null)
  const grabacion = shallowRef(null)
  const blob = shallowRef(null)
  const urlVideo = ref(null)
  const ocupado = computed(() => ['en_cola', 'grabando', 'bajando'].includes(estado.value))

  // Identifica la grabación vigente: las respuestas de una anterior se descartan.
  let turno = 0
  let idServidor = null
  let despertar = null

  /** Espera que limpiar() puede cortar. */
  const esperar = (ms) =>
    new Promise((resolver) => {
      const fin = () => {
        clearTimeout(reloj)
        despertar = null
        resolver()
      }
      const reloj = setTimeout(fin, ms)
      despertar = fin
    })

  /** Repite ante cortes de red y errores 5xx. Devuelve null si la grabación dejó de ser la vigente. */
  async function conReintentos(pedido, propio) {
    for (let fallos = 1; ; fallos += 1) {
      try {
        return await pedido()
      } catch (fallo) {
        if (propio !== turno || !esTransitorio(fallo) || fallos > REINTENTOS) throw fallo
        console.log(`[canvas-recorder] Reintento ${fallos} de ${REINTENTOS}:`, fallo.message)
        await esperar(Math.min(intervaloMs * 2 ** fallos, ESPERA_MAXIMA_MS))
        if (propio !== turno) return null
      }
    }
  }

  // Cerrar la pestaña no desmonta los componentes: hay que cancelar desde `pagehide`.
  function alOcultarPagina() {
    const id = idServidor
    const activo = cliente
    const estabaOcupado = ocupado.value
    idServidor = null
    limpiar()
    // La página puede volver desde la caché del navegador: queda como cancelada.
    if (estabaOcupado) estado.value = 'cancelada'
    if (id) {
      activo.eliminarAlCerrar(id).catch((fallo) => {
        console.log('[canvas-recorder] No se pudo cancelar al cerrar la página:', fallo.message)
      })
    }
  }

  function escucharCierre(activar) {
    if (typeof window === 'undefined') return
    if (activar) window.addEventListener('pagehide', alOcultarPagina)
    else window.removeEventListener('pagehide', alOcultarPagina)
  }

  async function borrarDelServidor(id, origen = cliente) {
    try {
      await origen.eliminar(id)
    } catch (fallo) {
      // No afecta al usuario: el servidor borra los videos al vencer la retención.
      console.log('[canvas-recorder] No se pudo borrar la grabación del servidor:', fallo.message)
    }
  }

  function limpiar() {
    turno += 1
    despertar?.()
    escucharCierre(false)
    if (idServidor) borrarDelServidor(idServidor)
    idServidor = null
    if (urlVideo.value) URL.revokeObjectURL(urlVideo.value)
    urlVideo.value = null
    blob.value = null
    grabacion.value = null
    error.value = null
    progreso.value = 0
    estado.value = 'inactivo'
  }

  /** Devuelve los datos de la grabación, o null si se canceló o la reemplazó otra. Lanza si falla. */
  async function grabar(opciones) {
    limpiar()
    const propio = turno
    estado.value = 'en_cola'
    try {
      const activo = nuevoCliente()
      cliente = activo
      escucharCierre(true)
      let datos = await activo.crear(opciones)
      if (propio !== turno) {
        borrarDelServidor(datos.id, activo)
        return null
      }
      idServidor = datos.id

      while (datos.estado === 'en_cola' || datos.estado === 'grabando') {
        estado.value = datos.estado
        progreso.value = datos.progreso
        await esperar(intervaloMs)
        if (propio !== turno) return null
        const { id } = datos
        datos = await conReintentos(() => activo.consultar(id), propio)
        if (propio !== turno) return null
      }
      if (datos.estado !== 'lista') {
        throw Object.assign(new Error(datos.error?.mensaje ?? 'La grabación no se completó'), {
          codigo: datos.error?.codigo ?? 'GRABACION_ERROR',
        })
      }

      estado.value = 'bajando'
      progreso.value = 1
      const { id } = datos
      const video = await conReintentos(() => activo.bajar(id), propio)
      if (propio !== turno) return null

      blob.value = video
      urlVideo.value = URL.createObjectURL(video)
      grabacion.value = datos
      estado.value = 'lista'
      // El video ya está en el navegador: se libera el espacio del servidor.
      idServidor = null
      escucharCierre(false)
      borrarDelServidor(datos.id, activo)
      return datos
    } catch (fallo) {
      if (propio !== turno) {
        console.log('[canvas-recorder] Error de una grabación descartada:', fallo.message)
        return null
      }
      // Fallo definitivo: el trabajo no debe seguir ocupando el servidor.
      if (idServidor) borrarDelServidor(idServidor)
      idServidor = null
      escucharCierre(false)
      error.value = fallo
      estado.value = 'error'
      throw fallo
    }
  }

  function cancelar() {
    if (!ocupado.value) return
    limpiar()
    estado.value = 'cancelada'
  }

  function descargar(nombre) {
    if (!urlVideo.value) return false
    const enlace = document.createElement('a')
    enlace.href = urlVideo.value
    enlace.download = nombre || grabacion.value.nombre
    document.body.append(enlace)
    enlace.click()
    enlace.remove()
    return true
  }

  if (getCurrentScope()) onScopeDispose(limpiar)

  return { estado, progreso, error, grabacion, blob, urlVideo, ocupado, grabar, cancelar, descargar, limpiar }
}
