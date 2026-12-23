<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { crearHistorial } from '../core/historial.js'
import {
  buscarPuerto, configPorDefecto, pantallaAMundo, calcularPosicionArrastre, puertoEnPunto,
  compatiblePuertos, normalizarRect, nodosEnRect, trazoBezier, posicionPuerto, conexionEnPunto,
} from '../core/geometria.js'
import {
  estaSeleccionado, seleccionarUno, alternar, seleccionarVarios, seleccionVacia, aListas,
} from '../core/seleccion.js'
import { useLienzo } from './useLienzo.js'
import ControlesLienzo from './ControlesLienzo.vue'
import NodoVista from './NodoVista.vue'
import ConexionVista from './ConexionVista.vue'
import { ETIQUETAS_DEFECTO, formatear } from './textos.js'
import { interpretarTecla } from '../core/atajos.js'
import { temaAVariables } from './tema.js'

const props = defineProps({
  grafo: {
    type: Object,
    required: true,
    validator: (g) => {
      if (!g || typeof g.serializar !== 'function') {
        console.error('GrafoLienzo: grafo es requerido (resultado de crearGrafo)')
        return false
      }
      return true
    },
  },
  historial: { type: Object, default: null },
  modelValue: { type: Object, default: null },
  soloLectura: { type: Boolean, default: false },
  cuadricula: { type: Boolean, default: true },
  zoomMin: { type: Number, default: 0.25 },
  zoomMax: { type: Number, default: 2.5 },
  zoomPaso: { type: Number, default: 1.1 },
  dimensiones: { type: Object, default: null },
  generarId: { type: Function, default: () => crypto.randomUUID() },
  seleccionPorRectangulo: { type: Boolean, default: true },
  etiquetas: { type: Object, default: () => ({}) },
  mostrarControles: { type: Boolean, default: false },
  tema: { type: Object, default: null },
})
const emit = defineEmits(['cambio', 'update:modelValue', 'error-validacion', 'vista',
  'nodo-movido', 'conexion-creada', 'seleccion', 'nodos-eliminados', 'conexion-eliminada', 'historial'])

if (!props.grafo) {
  console.error('GrafoLienzo: grafo es requerido')
  throw new Error('GrafoLienzo: grafo es requerido')
}
const historial = props.historial === null ? crearHistorial(props.grafo) : props.historial
const config = props.dimensiones === null ? configPorDefecto() : props.dimensiones

const lienzo = useLienzo({ grafo: props.grafo, historial, emit, props })
const { nodos, conexiones, vista, seleccion } = lienzo

// Variables CSS del tema pasado por prop; null conserva los colores por defecto del CSS.
const estiloTema = computed(() => (props.tema === null ? {} : temaAVariables(props.tema)))

const svg = ref(null)
const transformacion = computed(() => `translate(${vista.value.x} ${vista.value.y}) scale(${vista.value.k})`)
const textos = computed(() => ({ ...ETIQUETAS_DEFECTO, ...props.etiquetas }))
const etiquetaLienzo = computed(() => textos.value.lienzo)
const anuncio = ref('')
const conexionTeclado = ref(null)
// Anuncia en la región aria-live; alterna un espacio final para repetir mensajes idénticos.
function anunciar(clave, valores = {}) {
  const t = formatear(textos.value[clave], valores)
  anuncio.value = anuncio.value === t ? `${t} ` : t
}

// Zoom con rueda: listener no pasivo para poder llamar a preventDefault.
function alRueda(e) {
  e.preventDefault()
  const r = svg.value.getBoundingClientRect()
  lienzo.zoomRueda(e.deltaY, { x: e.clientX - r.left, y: e.clientY - r.top })
}

const UMBRAL_ARRASTRE = 3
// Con el dedo se toleran más temblor y menos puntería: umbrales y radios en píxeles de pantalla.
const UMBRAL_ARRASTRE_TACTIL = 8
const RADIO_PUERTO_TACTIL = 22
const RADIO_CONEXION_TACTIL = 14
// Punteros táctiles apoyados (id -> posición), para el zoom con dos dedos.
const dedos = new Map()
const posicionesTemporales = ref({})
const conexionTemporal = ref(null)
const marquesina = ref(null)
const textoError = ref('')
const panActivo = ref(false)
let gesto = null
let temporizadorError = null

function puntoPantalla(e) {
  const r = svg.value.getBoundingClientRect()
  return { x: e.clientX - r.left, y: e.clientY - r.top }
}
function puntoMundo(e) {
  return pantallaAMundo(puntoPantalla(e), vista.value)
}
function emitirSeleccion() {
  const l = aListas(seleccion.value)
  emit('seleccion', l)
  if (l.nodos.length + l.conexiones.length === 0) anunciar('seleccionVacia')
  else anunciar('seleccion', { nodos: l.nodos.length, conexiones: l.conexiones.length })
}
function capturar(e) {
  if (typeof svg.value.setPointerCapture === 'function' && e.pointerId !== undefined) {
    try {
      svg.value.setPointerCapture(e.pointerId)
    } catch (error) {
      console.error('No se pudo capturar el puntero', error)
    }
  }
}
function liberar(e) {
  if (typeof svg.value.releasePointerCapture === 'function' && e.pointerId !== undefined) {
    try {
      svg.value.releasePointerCapture(e.pointerId)
    } catch (error) {
      console.error('No se pudo liberar la captura del puntero', error)
    }
  }
}
function esModificador(e) {
  return e.ctrlKey === true || e.metaKey === true || e.shiftKey === true
}

// Memo de nodos: id -> { clave, valor }. `clave` es el JSON del nodo con la posición temporal
// aplicada. Si no cambió respecto a la edición anterior se reutiliza el mismo objeto, para que
// NodoVista reciba la misma referencia y no se vuelva a renderizar.
let memoNodos = new Map()
// Estado del último cálculo, para la ruta rápida de arrastre (sin serializar los nodos quietos).
let fuenteAnterior = null
let listaAnterior = null
let indicePosAnterior = null
let idsTemporalesAnteriores = []
const nodosVista = computed(() => {
  const temporales = posicionesTemporales.value
  const idsTemporales = Object.keys(temporales)
  // Ruta rápida: misma lista de nodos que la vez anterior y hay arrastre. Solo se recalculan
  // los nodos arrastrados (y los que dejaron de estarlo); el resto conserva su objeto sin JSON.
  if (idsTemporales.length > 0 && fuenteAnterior === nodos.value && listaAnterior !== null) {
    const lista = listaAnterior.slice()
    const tocados = new Set([...idsTemporales, ...idsTemporalesAnteriores])
    for (const id of tocados) {
      const pos = indicePosAnterior.get(id)
      if (pos === undefined) continue
      const n = fuenteAnterior[pos]
      const t = temporales[id]
      const base = t ? { ...n, x: t.x, y: t.y } : n
      const clave = JSON.stringify(base)
      const previo = memoNodos.get(id)
      const valor = previo !== undefined && previo.clave === clave ? previo.valor : base
      memoNodos.set(id, { clave, valor })
      lista[pos] = valor
    }
    idsTemporalesAnteriores = idsTemporales
    listaAnterior = lista
    return lista
  }
  const nueva = new Map()
  const lista = nodos.value.map((n) => {
    const t = temporales[n.id]
    const base = t ? { ...n, x: t.x, y: t.y } : n
    const clave = JSON.stringify(base)
    const previo = memoNodos.get(n.id)
    const valor = previo !== undefined && previo.clave === clave ? previo.valor : base
    nueva.set(n.id, { clave, valor })
    return valor
  })
  memoNodos = nueva
  fuenteAnterior = nodos.value
  listaAnterior = lista
  indicePosAnterior = new Map(nodos.value.map((n, i) => [n.id, i]))
  idsTemporalesAnteriores = idsTemporales
  return lista
})
// Índice id -> nodo, recalculado solo cuando cambia la lista de nodos (no durante el arrastre).
const indiceNodos = computed(() => new Map(nodos.value.map((n) => [n.id, n])))
// Índice id -> nodo visible (con posición temporal), usando las mismas referencias que nodosVista.
const indiceVisible = computed(() => new Map(nodosVista.value.map((n) => [n.id, n])))
// Memo de conexiones: id -> { clave, o, d, valor }. Se reutiliza `valor` mientras el origen y el
// destino de la conexión (clave JSON) y los nodos visibles sean los mismos. Un nodo arrastrado
// cambia de objeto, así que solo se recalculan las conexiones que lo tocan.
let memoConexiones = new Map()
const conexionesVisibles = computed(() => {
  const indice = indiceVisible.value
  const nueva = new Map()
  const lista = []
  for (const c of conexiones.value) {
    const o = indice.get(c.origen.nodo)
    const d = indice.get(c.destino.nodo)
    if (!o || !d) continue
    const previo = memoConexiones.get(c.id)
    // Misma conexión y mismos nodos visibles: se reutiliza sin serializar.
    if (previo !== undefined && previo.c === c && previo.o === o && previo.d === d) {
      nueva.set(c.id, previo)
      lista.push(previo.valor)
      continue
    }
    const clave = JSON.stringify([c.origen, c.destino])
    if (previo !== undefined && previo.clave === clave && previo.o === o && previo.d === d) {
      nueva.set(c.id, previo)
      lista.push(previo.valor)
      continue
    }
    try {
      const valor = {
        conexion: c,
        desde: buscarPuerto(o, 'salida', c.origen.puerto, config),
        hasta: buscarPuerto(d, 'entrada', c.destino.puerto, config),
      }
      const entrada = { clave, c, o, d, valor }
      nueva.set(c.id, entrada)
      lista.push(valor)
    } catch (error) {
      console.error('No se pudo resolver la conexión', c.id, error)
    }
  }
  memoConexiones = nueva
  return lista
})
const trazoTemporal = computed(() => {
  const t = conexionTemporal.value
  if (t === null) return ''
  return t.invertida ? trazoBezier(t.hasta, t.desde) : trazoBezier(t.desde, t.hasta)
})
const rectMarquesina = computed(() => {
  const m = marquesina.value
  return m === null ? null : normalizarRect(m.inicio, m.fin)
})

function mostrarError(mensaje) {
  textoError.value = mensaje
  anunciar('error', { mensaje })
  if (temporizadorError !== null) clearTimeout(temporizadorError)
  temporizadorError = setTimeout(() => {
    textoError.value = ''
    temporizadorError = null
  }, 3000)
}

function medirDedos() {
  const [a, b] = [...dedos.values()]
  return { distancia: Math.hypot(b.x - a.x, b.y - a.y), centro: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }
}
function moverPellizco() {
  const actual = medirDedos()
  const previo = gesto.medida
  lienzo.panearVista(actual.centro.x - previo.centro.x, actual.centro.y - previo.centro.y)
  if (previo.distancia > 0 && actual.distancia > 0) lienzo.zoomAlPunto(actual.centro, actual.distancia / previo.distancia)
  gesto.medida = actual
}
// Devuelve true si el evento quedó consumido como parte de un gesto de dos dedos.
function registrarDedo(e) {
  if (e.pointerType !== 'touch') return false
  // Un puntero primario implica que no hay otros apoyados: descarta restos de gestos perdidos.
  if (e.isPrimary === true) dedos.clear()
  dedos.set(e.pointerId, puntoPantalla(e))
  if (dedos.size < 2) return false
  capturar(e)
  if (dedos.size === 2) {
    cancelarArrastre()
    puertoResaltado.value = null
    gesto = { tipo: 'pellizco', medida: medirDedos() }
  }
  return true
}
// Con el dedo, toma el puerto o la conexión más cercanos aunque no se haya tocado justo encima.
function tocarCercano(e, sobreNodo) {
  const punto = puntoMundo(e)
  const hit = puertoEnPunto(nodos.value, punto, config, { radio: RADIO_PUERTO_TACTIL / vista.value.k })
  if (hit !== null && !props.soloLectura && !(hit.lado === 'entrada' && ocupada(hit.nodo.id, hit.puerto.id))) {
    iniciarConexion(e, hit.nodo.id, hit.puerto.id, hit.lado)
    return true
  }
  if (sobreNodo) return false
  const extremos = new Map(conexionesVisibles.value.map((v) => [v.conexion.id, { p0: v.desde, p1: v.hasta }]))
  const id = conexionEnPunto(
    conexionesVisibles.value.map((v) => v.conexion),
    (c) => extremos.get(c.id),
    punto,
    { umbral: RADIO_CONEXION_TACTIL / vista.value.k },
  )
  if (id === null) return false
  seleccion.value = seleccionarUno(seleccion.value, 'conexion', id)
  emitirSeleccion()
  return true
}

function alPresionar(e) {
  if (e.button !== undefined && e.button !== 0) return
  if (registrarDedo(e)) return
  if (svg.value && typeof svg.value.focus === 'function') svg.value.focus({ preventScroll: true })
  const objetivo = e.target
  const elPuerto = objetivo.closest ? objetivo.closest('[data-puerto-id]') : null
  const elNodo = objetivo.closest ? objetivo.closest('[data-nodo-id]') : null
  const elConexion = objetivo.closest ? objetivo.closest('[data-conexion-id]') : null
  const inicio = { x: e.clientX, y: e.clientY }
  if (elPuerto !== null) {
    if (props.soloLectura) return
    iniciarConexion(e, elPuerto.getAttribute('data-nodo-id'), elPuerto.getAttribute('data-puerto-id'), elPuerto.getAttribute('data-lado'))
    return
  }
  if (e.pointerType === 'touch' && elConexion === null && tocarCercano(e, elNodo !== null)) return
  if (elNodo !== null) {
    iniciarArrastreNodo(e, elNodo.getAttribute('data-nodo-id'))
    return
  }
  if (elConexion !== null) {
    const id = elConexion.getAttribute('data-conexion-id')
    seleccion.value = esModificador(e) ? alternar(seleccion.value, 'conexion', id) : seleccionarUno(seleccion.value, 'conexion', id)
    emitirSeleccion()
    return
  }
  // Fondo: marquesina (Shift) o pan
  capturar(e)
  if (e.shiftKey === true && props.seleccionPorRectangulo) {
    const m = puntoMundo(e)
    gesto = { tipo: 'marquesina', inicio, pointerId: e.pointerId, movido: false }
    marquesina.value = { inicio: m, fin: m }
  } else {
    gesto = { tipo: 'pan', inicio, x: e.clientX, y: e.clientY, pointerId: e.pointerId, movido: false }
  }
}

function alMover(e) {
  if (dedos.has(e.pointerId)) dedos.set(e.pointerId, puntoPantalla(e))
  if (gesto === null) return
  if (gesto.tipo === 'pellizco') {
    if (dedos.size >= 2) moverPellizco()
    return
  }
  const dx = e.clientX - gesto.inicio.x
  const dy = e.clientY - gesto.inicio.y
  const umbral = e.pointerType === 'touch' ? UMBRAL_ARRASTRE_TACTIL : UMBRAL_ARRASTRE
  if (!gesto.movido && Math.hypot(dx, dy) > umbral) gesto.movido = true
  if (gesto.tipo === 'pan') {
    if (!gesto.movido) return
    panActivo.value = true
    lienzo.panearVista(e.clientX - gesto.x, e.clientY - gesto.y)
    gesto.x = e.clientX
    gesto.y = e.clientY
  } else if (gesto.tipo === 'marquesina') {
    marquesina.value = { inicio: marquesina.value.inicio, fin: puntoMundo(e) }
  } else if (gesto.tipo === 'nodos') {
    moverArrastreNodo(e)
  } else if (gesto.tipo === 'conexion') {
    moverConexion(e)
  }
}

function alSoltar(e) {
  dedos.delete(e.pointerId)
  if (gesto === null) return
  if (gesto.tipo === 'pellizco') {
    liberar(e)
    // El dedo que queda no arrastra nada: hay que levantarlo para empezar otro gesto.
    if (dedos.size < 2) gesto = null
    return
  }
  const g = gesto
  liberar(e)
  if (g.tipo === 'nodos') terminarArrastreNodo(e)
  else if (g.tipo === 'conexion') terminarConexion(e)
  else if (g.tipo === 'marquesina') terminarMarquesina()
  else if (g.tipo === 'pan' && !g.movido && !esModificador(e)) {
    seleccion.value = seleccionVacia()
    emitirSeleccion()
  }
  panActivo.value = false
  gesto = null
}

// ---------- I-11 Arrastre de nodos ----------
function iniciarArrastreNodo(e, id) {
  if (e.shiftKey === true || e.ctrlKey === true || e.metaKey === true) {
    seleccion.value = alternar(seleccion.value, 'nodo', id)
  } else if (!seleccion.value.nodos.has(id)) {
    seleccion.value = seleccionarUno(seleccion.value, 'nodo', id)
  }
  emitirSeleccion()
  if (props.soloLectura || !seleccion.value.nodos.has(id)) return
  capturar(e)
  const origenes = {}
  for (const n of nodos.value) {
    if (seleccion.value.nodos.has(n.id)) origenes[n.id] = { x: n.x, y: n.y }
  }
  gesto = { tipo: 'nodos', inicio: { x: e.clientX, y: e.clientY }, origenes, pointerId: e.pointerId, movido: false }
}
function moverArrastreNodo(e) {
  if (gesto === null || gesto.tipo !== 'nodos' || !gesto.movido) return
  const delta = { x: e.clientX - gesto.inicio.x, y: e.clientY - gesto.inicio.y }
  const paso = props.cuadricula ? 20 : 0
  const temporales = {}
  for (const [id, o] of Object.entries(gesto.origenes)) {
    temporales[id] = calcularPosicionArrastre(o, delta, vista.value.k, paso)
  }
  posicionesTemporales.value = temporales
}
function terminarArrastreNodo(e) {
  if (gesto === null || gesto.tipo !== 'nodos') return
  const g = gesto
  if (!g.movido) {
    posicionesTemporales.value = {}
    return
  }
  moverArrastreNodo(e)
  const finales = posicionesTemporales.value
  posicionesTemporales.value = {}
  const ids = Object.keys(finales)
  const ok = lienzo.ejecutar((gr) => {
    for (const id of ids) gr.moverNodo(id, finales[id].x, finales[id].y)
  }, 'mover')
  if (ok) for (const id of ids) { emit('nodo-movido', { id, x: finales[id].x, y: finales[id].y }); anunciar('nodoMovido', { id, x: finales[id].x, y: finales[id].y }) }
}
function cancelarArrastre() {
  posicionesTemporales.value = {}
  conexionTemporal.value = null
  marquesina.value = null
  gesto = null
  panActivo.value = false
}

// ---------- I-12 Conexión entre puertos ----------
function ocupada(nodoId, puertoId) {
  return conexiones.value.some((c) => c.destino.nodo === nodoId && c.destino.puerto === puertoId)
}
function iniciarConexion(e, nodoId, puertoId, lado) {
  if (lado === 'entrada' && ocupada(nodoId, puertoId)) return
  const nodo = indiceNodos.value.get(nodoId)
  const lista = lado === 'entrada' ? nodo.entradas : nodo.salidas
  const pos = posicionPuerto(nodo, lado, lista.findIndex((p) => p.id === puertoId), config)
  capturar(e)
  conexionTemporal.value = { desde: pos, hasta: pos, valida: null, invertida: lado === 'entrada' }
  gesto = {
    tipo: 'conexion', inicio: { x: e.clientX, y: e.clientY }, pointerId: e.pointerId, movido: false,
    extremo: { nodo: nodoId, puerto: puertoId, lado },
  }
}
function evaluarPuerto(e) {
  const opciones = e.pointerType === 'touch' ? { radio: RADIO_PUERTO_TACTIL / vista.value.k } : undefined
  const hit = puertoEnPunto(nodos.value, puntoMundo(e), config, opciones)
  if (hit === null) return { hit: null, valida: null }
  return { hit, valida: compatiblePuertos(gesto.extremo, { nodo: hit.nodo, lado: hit.lado }) }
}
function moverConexion(e) {
  const m = puntoMundo(e)
  const { hit, valida } = evaluarPuerto(e)
  conexionTemporal.value = { ...conexionTemporal.value, hasta: m, valida }
  puertoResaltado.value = hit === null ? null : { nodo: hit.nodo.id, puerto: hit.puerto.id, ok: valida }
}
function terminarConexion(e) {
  const { hit, valida } = evaluarPuerto(e)
  const origenGesto = gesto.extremo
  conexionTemporal.value = null
  puertoResaltado.value = null
  if (hit === null || !valida) {
    if (hit !== null && !valida) {
      console.error('Conexión incompatible entre puertos')
      mostrarError('Conexión no permitida')
      emit('error-validacion', { mensaje: 'Conexión no permitida', origen: undefined, destino: undefined })
    }
    return
  }
  const salida = origenGesto.lado === 'salida' ? origenGesto : { nodo: hit.nodo.id, puerto: hit.puerto.id }
  const entrada = origenGesto.lado === 'salida' ? { nodo: hit.nodo.id, puerto: hit.puerto.id } : origenGesto
  const origen = { nodo: salida.nodo, puerto: salida.puerto }
  const destino = { nodo: entrada.nodo, puerto: entrada.puerto }
  crearConexion(origen, destino)
}
function crearConexion(origen, destino) {
  const id = props.generarId()
  const ok = lienzo.ejecutar((g) => g.conectar({ id, origen, destino }), 'conectar', { origen, destino })
  if (ok) {
    emit('conexion-creada', { id, origen, destino })
    anunciar('conexionCreada', { origenNodo: origen.nodo, origenPuerto: origen.puerto, destinoNodo: destino.nodo, destinoPuerto: destino.puerto })
  } else {
    mostrarError('No se pudo crear la conexión')
  }
  return ok
}
const puertoResaltado = ref(null)

// ---------- I-13 Marquesina ----------
function terminarMarquesina() {
  const r = rectMarquesina.value
  marquesina.value = null
  if (r === null) return
  const ids = nodosEnRect(nodos.value, r, config)
  const set = new Set(ids)
  const cons = conexiones.value.filter((c) => set.has(c.origen.nodo) && set.has(c.destino.nodo)).map((c) => c.id)
  let nueva = seleccionarVarios(seleccionVacia(), 'nodo', ids)
  nueva = seleccionarVarios(nueva, 'conexion', cons, { añadir: true })
  seleccion.value = nueva
  emitirSeleccion()
}

const PASOS_FLECHA = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }

function activarPuertoTeclado(el) {
  const nodoId = el.getAttribute('data-nodo-id')
  const puertoId = el.getAttribute('data-puerto-id')
  const lado = el.getAttribute('data-lado')
  const ext = conexionTeclado.value
  if (ext === null) {
    if (lado !== 'salida') return
    conexionTeclado.value = { nodo: nodoId, puerto: puertoId, lado }
    anunciar('conexionIniciada')
    return
  }
  if (!compatiblePuertos(ext, { nodo: nodoId, lado }) || ocupada(nodoId, puertoId)) {
    console.error('Conexión incompatible entre puertos (teclado)')
    mostrarError('Conexión no permitida')
    emit('error-validacion', { mensaje: 'Conexión no permitida', origen: undefined, destino: undefined })
    return
  }
  conexionTeclado.value = null
  crearConexion({ nodo: ext.nodo, puerto: ext.puerto }, { nodo: nodoId, puerto: puertoId })
}

function alTecla(e) {
  if (e.key === 'Escape') {
    if (conexionTeclado.value !== null) {
      conexionTeclado.value = null
      anunciar('conexionCancelada')
    }
    cancelarArrastre()
    return
  }
  const t = e.target
  const elPuerto = t && t.closest ? t.closest('[data-puerto-id]') : null
  const elNodo = t && t.closest ? t.closest('[data-nodo-id]') : null
  const activar = e.key === 'Enter' || e.key === ' '
  if (elPuerto !== null && activar) {
    e.preventDefault()
    if (!props.soloLectura) activarPuertoTeclado(elPuerto)
    return
  }
  if (elPuerto === null && elNodo !== null) {
    const id = elNodo.getAttribute('data-nodo-id')
    if (activar) {
      e.preventDefault()
      seleccion.value = esModificador(e) ? alternar(seleccion.value, 'nodo', id) : seleccionarUno(seleccion.value, 'nodo', id)
      emitirSeleccion()
      return
    }
    const paso = PASOS_FLECHA[e.key]
    if (paso !== undefined) {
      e.preventDefault()
      if (props.soloLectura) return
      const n = nodos.value.find((x) => x.id === id)
      if (!n) return
      const d = e.shiftKey === true ? 50 : 10
      const x = n.x + paso[0] * d
      const y = n.y + paso[1] * d
      if (lienzo.ejecutar((g) => g.moverNodo(id, x, y), 'mover')) {
        emit('nodo-movido', { id, x, y })
        anunciar('nodoMovido', { id, x, y })
      }
      return
    }
  }
  let accion = null
  try {
    accion = interpretarTecla(e)
  } catch (error) {
    console.error('Tecla no interpretable:', error)
  }
  const antes = { n: nodos.value.length, c: conexiones.value.length }
  if (!lienzo.alTecla(e)) return
  if (accion === 'deshacer') anunciar('deshacer')
  else if (accion === 'rehacer') anunciar('rehacer')
  else if (accion === 'borrar') {
    if (nodos.value.length < antes.n) anunciar('nodosEliminados', { cantidad: antes.n - nodos.value.length })
    else anunciar('conexionEliminada')
  }
}

onMounted(() => svg.value.addEventListener('wheel', alRueda, { passive: false }))
onBeforeUnmount(() => {
  if (temporizadorError !== null) clearTimeout(temporizadorError)
  if (svg.value) svg.value.removeEventListener('wheel', alRueda)
})

function ajustarVista() {
  const r = svg.value.getBoundingClientRect()
  lienzo.ajustarVista(r.width, r.height)
}

// Controles: el zoom de los botones se centra en el centro del svg.
const controlesDe = {
  zoomRueda(deltaY) {
    const r = svg.value.getBoundingClientRect()
    lienzo.zoomRueda(deltaY, { x: r.width / 2, y: r.height / 2 })
  },
  ajustarVista,
  restablecerVista: () => lienzo.restablecerVista(),
}

defineExpose({
  ...lienzo,
  ajustarVista, cancelarArrastre, conexionTemporal, posicionesTemporales, conexionTeclado, anuncio,
  nodos, conexiones, vista, seleccion,
})
</script>

<template>
  <div class="gb-ne-contenedor" :style="[{ position: 'relative', width: '100%', height: '100%' }, estiloTema]">
  <svg
    ref="svg"
    :class="['gb-ne-lienzo', { 'gb-ne-lienzo--panning': panActivo }]"
    role="application"
    tabindex="0"
    @pointerdown="alPresionar"
    @pointermove="alMover"
    @pointerup="alSoltar"
    @pointercancel="alSoltar"
    @keydown="alTecla"
    :aria-label="etiquetaLienzo"
  >
    <defs>
      <pattern id="gb-ne-patron" width="20" height="20" patternUnits="userSpaceOnUse">
        <circle cx="1" cy="1" r="1" class="gb-ne-punto" />
      </pattern>
    </defs>
    <rect
      class="gb-ne-fondo"
      width="100%"
      height="100%"
      :fill="cuadricula ? 'url(#gb-ne-patron)' : 'transparent'"
    />
    <g :transform="transformacion" class="gb-ne-mundo">
      <g class="gb-ne-capa-conexiones">
        <ConexionVista
          v-for="c in conexionesVisibles"
          :key="c.conexion.id"
          :conexion="c.conexion"
          :desde="c.desde"
          :hasta="c.hasta"
          :seleccionada="estaSeleccionado(seleccion, 'conexion', c.conexion.id)"
          :etiquetas="etiquetas"
        />
      </g>
      <g class="gb-ne-capa-nodos">
        <NodoVista
          v-for="n in nodosVista"
          :key="n.id"
          :nodo="n"
          :config="config"
          :seleccionado="estaSeleccionado(seleccion, 'nodo', n.id)"
          :arrastrable="!soloLectura"
          :etiquetas="etiquetas"
          :puerto-resaltado="puertoResaltado !== null && puertoResaltado.nodo === n.id ? puertoResaltado : null"
        >
          <template v-if="$slots.nodo" #nodo="slotProps">
            <slot name="nodo" v-bind="slotProps" />
          </template>
        </NodoVista>
      </g>
      <path v-if="conexionTemporal" class="gb-ne-conexion gb-ne-conexion--temporal" :d="trazoTemporal" fill="none" />
      <rect
        v-if="rectMarquesina"
        class="gb-ne-marquesina"
        :x="rectMarquesina.x"
        :y="rectMarquesina.y"
        :width="rectMarquesina.ancho"
        :height="rectMarquesina.alto"
      />
    </g>
    <text class="gb-ne-solo-lector" role="status" aria-live="polite" x="0" y="0">{{ anuncio }}</text>
    <text v-if="textoError" class="gb-ne-error-texto" x="12" y="24" role="alert" aria-live="assertive">{{ textoError }}</text>
  </svg>
  <div v-if="mostrarControles" style="position: absolute; top: 8px; right: 8px">
    <ControlesLienzo :controlesDe="controlesDe" :etiquetas="etiquetas" />
  </div>
  </div>
</template>
