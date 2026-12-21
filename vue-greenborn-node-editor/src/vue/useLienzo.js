import { ref, computed, watch } from 'vue'
import { crearHistorial } from '../core/historial.js'
import { crearVista, zoomEnPunto, panear, limitesDeNodos, configPorDefecto } from '../core/geometria.js'
import { seleccionVacia, depurar, aListas } from '../core/seleccion.js'
import { interpretarTecla } from '../core/atajos.js'

/**
 * Estado reactivo del lienzo sobre el núcleo (que no es reactivo).
 * @param {{grafo: object, historial?: object, emit: Function, props?: object}} opciones
 */
export function useLienzo({ grafo, historial, emit, props } = {}) {
  if (!grafo || typeof grafo.serializar !== 'function') {
    console.error('useLienzo: grafo es requerido')
    throw new Error('useLienzo: grafo es requerido (resultado de crearGrafo)')
  }
  if (typeof emit !== 'function') {
    throw new Error('useLienzo: emit es requerido')
  }
  const hist = historial === undefined || historial === null ? crearHistorial(grafo) : historial
  if (typeof hist.ejecutar !== 'function' || typeof hist.estadoJSON !== 'function') {
    throw new Error('useLienzo: historial inválido (resultado de crearHistorial)')
  }
  const config = props !== undefined && props !== null && props.dimensiones ? props.dimensiones : configPorDefecto()

  const version = ref(0)
  const vista = ref(crearVista())
  const seleccion = ref(seleccionVacia())
  const nodos = computed(() => {
    void version.value
    return grafo.listarNodos()
  })
  const conexiones = computed(() => {
    void version.value
    return grafo.listarConexiones()
  })

  // structuredClone (usado por el núcleo) falla con proxies reactivos de Vue: se pasa una copia plana.
  function planoDe(valor) {
    return JSON.parse(JSON.stringify(valor))
  }

  let ultimoJSON = null

  function obtenerJSON() {
    return grafo.serializar()
  }

  function refrescar() {
    version.value++
    seleccion.value = depurar(seleccion.value, grafo)
  }

  // Solo en desarrollo: detecta modificaciones del grafo hechas sin pasar por el historial
  // (p. ej. llamando a api.grafo directamente), que dejarían ultimoJSON desfasado.
  function esDesarrollo() {
    if (typeof process !== 'undefined' && process.env && process.env.NODE_ENV !== undefined) {
      return process.env.NODE_ENV !== 'production'
    }
    return import.meta.env?.DEV ?? true
  }

  function avisarSiFueraDeHistorial() {
    if (!esDesarrollo()) return
    if (JSON.stringify(grafo.serializar()) !== hist.estadoJSON()) {
      console.warn('useLienzo: el grafo se modificó fuera del historial (sin pasar por ejecutar); deshacer/rehacer pueden no reflejar ese cambio.')
    }
  }

  // Una sola serialización por edición: el JSON del estado lo guarda el historial.
  function notificar(tipoEvento) {
    const json = grafo.serializar()
    ultimoJSON = hist.estadoJSON()
    emit('cambio', { tipo: tipoEvento, json })
    emit('update:modelValue', json)
    emitirHistorial()
  }

  function emitirHistorial() {
    emit('historial', { puedeDeshacer: hist.puedeDeshacer(), puedeRehacer: hist.puedeRehacer() })
  }

  function ejecutar(operacion, tipoEvento, contexto) {
    avisarSiFueraDeHistorial()
    try {
      hist.ejecutar(operacion)
    } catch (error) {
      console.error('Operación inválida en el grafo:', error)
      refrescar()
      const ctx = contexto === undefined || contexto === null ? {} : contexto
      emit('error-validacion', { mensaje: error.message, origen: ctx.origen, destino: ctx.destino })
      return false
    }
    refrescar()
    notificar(tipoEvento)
    return true
  }

  function deshacer() {
    avisarSiFueraDeHistorial()
    if (!hist.deshacer()) return false
    refrescar()
    notificar('deshacer')
    return true
  }

  function rehacer() {
    avisarSiFueraDeHistorial()
    if (!hist.rehacer()) return false
    refrescar()
    notificar('rehacer')
    return true
  }

  function cargarJSON(json) {
    return ejecutar((g) => g.cargar(json), 'cargar')
  }

  function agregarNodo(def) {
    return ejecutar((g) => g.agregarNodo(def), 'agregar')
  }

  function obtenerSeleccion() {
    return aListas(seleccion.value)
  }

  function limpiarSeleccion() {
    seleccion.value = seleccionVacia()
    emit('seleccion', aListas(seleccion.value))
  }

  function esCampoEditable(el) {
    if (!el || typeof el.tagName !== 'string') return false
    const t = el.tagName.toLowerCase()
    return t === 'input' || t === 'textarea' || t === 'select' || el.isContentEditable === true
  }

  // Atajos: Supr/Retroceso borra, Ctrl+Z deshace, Ctrl+Y / Ctrl+Shift+Z rehacen.
  // En solo lectura no se permite ninguna (deshacer/rehacer también modificarían el grafo).
  function alTecla(e) {
    if (esCampoEditable(e.target)) return false
    let accion = null
    try {
      accion = interpretarTecla(e)
    } catch (error) {
      console.error('Tecla no interpretable:', error)
      return false
    }
    if (accion === null) return false
    if (esSoloLectura()) return false
    e.preventDefault()
    if (accion === 'borrar') return borrarSeleccion()
    if (accion === 'deshacer') return deshacer()
    return rehacer()
  }

  const puedeDeshacer = computed(() => {
    void version.value
    return hist.puedeDeshacer()
  })
  const puedeRehacer = computed(() => {
    void version.value
    return hist.puedeRehacer()
  })

  function esSoloLectura() {
    return props !== undefined && props !== null && props.soloLectura === true
  }

  // Borra la selección en un único paso de historial.
  function borrarSeleccion() {
    if (esSoloLectura()) return false
    const idsNodos = [...seleccion.value.nodos]
    const existentes = new Set(grafo.listarConexiones().map((c) => c.id))
    const idsConexiones = [...seleccion.value.conexiones].filter((id) => existentes.has(id))
    if (idsNodos.length === 0 && idsConexiones.length === 0) return false
    const ok = ejecutar((g) => {
      for (const id of idsConexiones) g.desconectar(id)
      for (const id of idsNodos) g.eliminarNodo(id)
    }, 'eliminar')
    if (!ok) return false
    seleccion.value = seleccionVacia()
    if (idsNodos.length > 0) emit('nodos-eliminados', { ids: idsNodos })
    for (const id of idsConexiones) emit('conexion-eliminada', { id })
    return true
  }

  // Vista (zoom y pan)
  function limitesZoom() {
    const p = props === undefined || props === null ? {} : props
    return { min: p.zoomMin === undefined ? 0.25 : p.zoomMin, max: p.zoomMax === undefined ? 2.5 : p.zoomMax }
  }
  function pasoZoom() {
    return props !== undefined && props !== null && props.zoomPaso !== undefined ? props.zoomPaso : 1.1
  }
  function cambiarVista(nueva) {
    vista.value = nueva
    emit('vista', { ...nueva })
  }
  function zoomAlPunto(punto, factor) {
    cambiarVista(zoomEnPunto(vista.value, punto, factor, limitesZoom()))
  }
  function zoomRueda(deltaY, punto) {
    const paso = pasoZoom()
    zoomAlPunto(punto, deltaY < 0 ? paso : 1 / paso)
  }
  function panearVista(dx, dy) {
    cambiarVista(panear(vista.value, dx, dy))
  }
  function restablecerVista() {
    cambiarVista(crearVista())
  }
  function ajustarVista(ancho, alto, margen = 40) {
    const lim = limitesDeNodos(nodos.value, config)
    if (lim === null) {
      restablecerVista()
      return
    }
    const { min, max } = limitesZoom()
    const k = Math.min(max, Math.max(min, Math.min(
      (ancho - 2 * margen) / lim.ancho,
      (alto - 2 * margen) / lim.alto,
    )))
    cambiarVista({
      x: (ancho - lim.ancho * k) / 2 - lim.x * k,
      y: (alto - lim.alto * k) / 2 - lim.y * k,
      k,
    })
  }

  // Sincronización con v-model sin bucles
  if (props !== undefined && props !== null && props.modelValue !== undefined && props.modelValue !== null) {
    try {
      hist.ejecutar((g) => g.cargar(planoDe(props.modelValue)))
      ultimoJSON = hist.estadoJSON()
      // La carga inicial debe invalidar los cálculos que ya leyeron nodos vacíos.
      refrescar()
    } catch (error) {
      console.error('modelValue inválido:', error)
    }
  }
  if (props !== undefined && props !== null) {
    watch(
      () => props.modelValue,
      (nuevo) => {
        if (nuevo === undefined || nuevo === null) return
        if (JSON.stringify(nuevo) === ultimoJSON) return
        avisarSiFueraDeHistorial()
        try {
          hist.ejecutar((g) => g.cargar(planoDe(nuevo)))
          ultimoJSON = hist.estadoJSON()
          refrescar()
          // La carga externa también entra al historial: el padre debe enterarse de puedeDeshacer.
          emitirHistorial()
        } catch (error) {
          console.error('modelValue inválido:', error)
          refrescar()
          emitirHistorial()
        }
      },
    )
  }

  return {
    version, nodos, conexiones, vista, seleccion, config,
    refrescar, ejecutar, borrarSeleccion, esSoloLectura, deshacer, rehacer, puedeDeshacer, puedeRehacer,
    obtenerJSON, cargarJSON, agregarNodo, obtenerSeleccion, limpiarSeleccion, alTecla,
    grafo, historial: hist,
    zoomAlPunto, zoomRueda, panearVista, restablecerVista, ajustarVista,
  }
}
