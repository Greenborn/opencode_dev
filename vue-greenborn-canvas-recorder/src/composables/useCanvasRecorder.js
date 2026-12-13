import { computed, getCurrentScope, onScopeDispose, ref, shallowRef } from 'vue'
import { crearClienteGrabador } from '../utils/cliente.js'

const esperar = (ms) => new Promise((resolver) => setTimeout(resolver, ms))

/**
 * Ciclo completo de una grabación: crear, seguir el progreso y bajar el video.
 * `estado`: inactivo | en_cola | grabando | bajando | lista | error | cancelada
 *
 * @param {object} config - { apiBase, obtenerHeaders, intervaloMs }
 */
export function useCanvasRecorder({ apiBase, obtenerHeaders, intervaloMs = 500 }) {
  const cliente = crearClienteGrabador({ apiBase, obtenerHeaders })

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

  async function borrarDelServidor(id) {
    try {
      await cliente.eliminar(id)
    } catch (fallo) {
      // No afecta al usuario: el servidor borra los videos al vencer la retención.
      console.log('[canvas-recorder] No se pudo borrar la grabación del servidor:', fallo.message)
    }
  }

  function limpiar() {
    turno += 1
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
      let datos = await cliente.crear(opciones)
      if (propio !== turno) {
        borrarDelServidor(datos.id)
        return null
      }
      idServidor = datos.id

      while (datos.estado === 'en_cola' || datos.estado === 'grabando') {
        estado.value = datos.estado
        progreso.value = datos.progreso
        await esperar(intervaloMs)
        if (propio !== turno) return null
        datos = await cliente.consultar(datos.id)
        if (propio !== turno) return null
      }
      if (datos.estado !== 'lista') {
        throw Object.assign(new Error(datos.error?.mensaje ?? 'La grabación no se completó'), {
          codigo: datos.error?.codigo ?? 'GRABACION_ERROR',
        })
      }

      estado.value = 'bajando'
      progreso.value = 1
      const video = await cliente.bajar(datos.id)
      if (propio !== turno) return null

      blob.value = video
      urlVideo.value = URL.createObjectURL(video)
      grabacion.value = datos
      estado.value = 'lista'
      // El video ya está en el navegador: se libera el espacio del servidor.
      idServidor = null
      borrarDelServidor(datos.id)
      return datos
    } catch (fallo) {
      if (propio !== turno) {
        console.log('[canvas-recorder] Error de una grabación descartada:', fallo.message)
        return null
      }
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
