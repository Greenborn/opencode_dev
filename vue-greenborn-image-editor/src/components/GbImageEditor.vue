<template>
  <div class="gie-editor" @keydown="onTeclas">
    <div class="gie-toolbar" role="toolbar" aria-label="Herramientas de edición">
      <div class="gie-grupo" role="group" aria-label="Herramienta">
        <button
          v-for="h in herramientas"
          :key="h.id"
          type="button"
          class="gie-btn"
          :class="{ 'gie-activo': herramienta === h.id }"
          :aria-pressed="herramienta === h.id"
          :title="h.titulo"
          :aria-label="h.titulo"
          @click="herramienta = h.id"
        >
          <svg class="gie-icono" viewBox="0 0 24 24" aria-hidden="true" v-html="h.svg"></svg>
        </button>
      </div>

      <div class="gie-grupo" role="group" aria-label="Color">
        <button
          v-for="c in paleta"
          :key="c"
          type="button"
          class="gie-swatch"
          :class="{ 'gie-activo': color === c }"
          :style="{ background: c }"
          :title="c"
          :aria-label="`Color ${c}`"
          :aria-pressed="color === c"
          @click="color = c"
        />
        <input v-model="color" type="color" class="gie-color" title="Otro color" aria-label="Otro color" />
      </div>

      <div class="gie-grupo">
        <label class="gie-label">
          Grosor
          <input v-model.number="grosor" type="range" min="1" max="40" class="gie-rango" />
        </label>
      </div>

      <div class="gie-grupo">
        <input
          v-model="textoTexto"
          type="text"
          class="gie-input"
          placeholder="Texto a insertar"
          maxlength="200"
          aria-label="Texto a insertar"
          @keydown.enter.prevent
        />
        <label class="gie-label">
          Tamaño
          <input v-model.number="tamanoTexto" type="number" min="8" max="400" class="gie-num" />
        </label>
      </div>

      <div class="gie-grupo">
        <button type="button" class="gie-btn" title="Deshacer (Ctrl+Z)" aria-label="Deshacer" :disabled="!cantHistorial" @click="deshacer">
          <svg class="gie-icono" viewBox="0 0 24 24" aria-hidden="true" v-html="ICONOS.deshacer"></svg>
        </button>
        <button type="button" class="gie-btn" title="Restablecer imagen original" aria-label="Restablecer" :disabled="!cantHistorial" @click="restablecer">
          <svg class="gie-icono" viewBox="0 0 24 24" aria-hidden="true" v-html="ICONOS.restablecer"></svg>
        </button>
      </div>

      <div class="gie-grupo" role="group" aria-label="Zoom">
        <button type="button" class="gie-btn" title="Alejar" aria-label="Alejar" :disabled="!imagenCargada" @click="alejar">-</button>
        <button type="button" class="gie-btn" title="Acercar" aria-label="Acercar" :disabled="!imagenCargada" @click="acercar">+</button>
        <button
          type="button"
          class="gie-btn"
          :class="{ 'gie-activo': zoom === null }"
          title="Ajustar a la vista"
          aria-label="Ajustar a la vista"
          :disabled="!imagenCargada"
          @click="ajustar"
        >Ajustar</button>
        <button type="button" class="gie-btn" title="Zoom 100% (tecla 0)" aria-label="Zoom 100%" :disabled="!imagenCargada" @click="zoomCien">100%</button>
        <span class="gie-porcentaje" aria-live="polite">{{ porcentaje }}%</span>
      </div>
    </div>

    <p v-if="ayuda" class="gie-ayuda" role="status">{{ ayuda }}</p>

    <div ref="lienzoWrapRef" class="gie-lienzo-wrap" @wheel="onRueda">
      <canvas
        ref="canvasRef"
        class="gie-canvas"
        :class="{ 'gie-oculto': !imagenCargada }"
        :style="estiloCanvas"
        draggable="false"
        @contextmenu.prevent
        @mousedown.prevent
        @dragstart.prevent
        @pointerdown="onDown"
        @pointermove="onMove"
        @pointerup="onUp"
        @pointercancel="onUp"
      ></canvas>
      <p v-if="cargando" class="gie-muted">Cargando imagen…</p>
    </div>

    <p v-if="error" class="gie-error" role="alert">{{ error }}</p>

    <div class="gie-acciones">
      <button type="button" class="gie-btn" @click="emit('cancelar')">Cerrar editor</button>
    </div>
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, onBeforeUnmount, ref, watch } from 'vue'

// Editor de imágenes sobre canvas. Trabaja sobre una data URL (o URL) y devuelve la imagen
// editada como data URL con el mismo formato de salida configurable (webp por defecto).
const props = defineProps({
  src: { type: String, required: true },
  tipoSalida: { type: String, default: 'image/webp' },
  calidad: { type: Number, default: 0.85 },
  paleta: {
    type: Array,
    default: () => ['#dc3545', '#fd7e14', '#ffc107', '#198754', '#0d6efd', '#6f42c1', '#000000', '#ffffff'],
  },
  // Cantidad máxima de pasos para deshacer (cada paso guarda una copia de la imagen).
  maxHistorial: { type: Number, default: 15 },
})

const emit = defineEmits(['guardar', 'cancelar'])

// Iconos trazados a mano (24x24, trazo actual): no dependen de ninguna librería de íconos.
const ICONOS = {
  pincel: '<path d="M18.5 2.5a2.1 2.1 0 0 1 3 3L12 15l-4 1 1-4z"/><path d="M8 16c-2.5 0-4 1.5-4 4 0 .7-.5 1.3-1.5 1.5 1.5.8 4 .5 5.5-1.2"/>',
  elipse: '<ellipse cx="12" cy="12" rx="9" ry="6.5"/>',
  cuadrado: '<rect x="3.5" y="3.5" width="17" height="17" rx="2"/>',
  texto: '<path d="M5 5h14v3"/><path d="M12 5v14"/><path d="M8.5 19h7"/>',
  deshacer: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  restablecer: '<path d="M15 14l5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
}

const herramientas = [
  { id: 'pincel', titulo: 'Pincel libre', svg: ICONOS.pincel },
  { id: 'elipse', titulo: 'Elipse (arrastrar)', svg: ICONOS.elipse },
  { id: 'cuadrado', titulo: 'Cuadrado (arrastrar)', svg: ICONOS.cuadrado },
  { id: 'texto', titulo: 'Texto (escribir arriba y hacer clic en la imagen)', svg: ICONOS.texto },
]

const herramienta = ref('pincel')

const color = ref(props.paleta[0])
const grosor = ref(4)
const textoTexto = ref('')
const tamanoTexto = ref(24)
const canvasRef = ref(null)
const imagenCargada = ref(false)
const cargando = ref(true)
const error = ref('')
const ayuda = ref('')
const cantHistorial = ref(0)

// Zoom de visualización: null = ajustar a la vista; número = escala respecto al tamaño real.
// Solo cambia el tamaño CSS del canvas; el bitmap (y la imagen exportada) no se toca.
const ZOOM_MIN = 0.1
const ZOOM_MAX = 8
const FACTOR_ZOOM = 1.25
const zoom = ref(null)
const porcentaje = ref(100)
const dimensiones = ref({ w: 0, h: 0 })
const lienzoWrapRef = ref(null)
const estiloCanvas = computed(() =>
  zoom.value === null
    ? {}
    : { width: `${dimensiones.value.w * zoom.value}px`, height: 'auto', maxWidth: 'none', maxHeight: 'none' },
)

let ctx = null
let imagenOriginal = null
// Pilas de copias (canvas) del estado previo a cada acción.
const historial = []
// Acción en curso: punto inicial/actual y copia del estado previo (base de la vista previa).
let arrastre = null
// Última data URL emitida con 'guardar' (para no recargar al recibirla como src).
let ultimoEmitido = null
let observadorTamano = null

onMounted(() => {
  cargar()
  // Recalcula el porcentaje mostrado cuando cambia el tamaño en pantalla (ajuste a la vista, redimensionado).
  if (typeof ResizeObserver !== 'undefined' && canvasRef.value) {
    observadorTamano = new ResizeObserver(actualizarPorcentaje)
    observadorTamano.observe(canvasRef.value)
  }
})
onBeforeUnmount(() => observadorTamano?.disconnect())
// Las ediciones se emiten como 'guardar' y vuelven como src: si es la última emitida, no recargar.
watch(() => props.src, (nuevo) => {
  if (nuevo !== ultimoEmitido) cargar()
})

function cargarImagen(src) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('imagen no válida'))
    img.src = src
  })
}

async function cargar() {
  cargando.value = true
  error.value = ''
  imagenCargada.value = false
  zoom.value = null
  try {
    const img = await cargarImagen(props.src)
    imagenOriginal = img
    const canvas = canvasRef.value
    canvas.width = img.naturalWidth
    canvas.height = img.naturalHeight
    dimensiones.value = { w: img.naturalWidth, h: img.naturalHeight }
    ctx = canvas.getContext('2d')
    ctx.drawImage(img, 0, 0)
    historial.length = 0
    cantHistorial.value = 0
    // Tamaño de texto razonable según la resolución de la imagen.
    tamanoTexto.value = Math.max(12, Math.round(img.naturalWidth / 40))
    imagenCargada.value = true
    await nextTick()
    actualizarPorcentaje()
  } catch {
    error.value = 'No se pudo cargar la imagen para editarla.'
  } finally {
    cargando.value = false
  }
}

// Escala visual actual: píxeles de pantalla por píxel del canvas (incluye el zoom y el ajuste a la vista).
function escalaVisual() {
  const canvas = canvasRef.value
  return canvas.getBoundingClientRect().width / canvas.width
}

// Convierte coordenadas del puntero a coordenadas del canvas (que puede estar escalado por CSS).
function puntoEnLienzo(evento) {
  const canvas = canvasRef.value
  const rect = canvas.getBoundingClientRect()
  return {
    x: ((evento.clientX - rect.left) * canvas.width) / rect.width,
    y: ((evento.clientY - rect.top) * canvas.height) / rect.height,
  }
}

// Cuántos píxeles del canvas equivalen a un píxel de pantalla (para que el grosor se vea igual).
function factorEscala() {
  const canvas = canvasRef.value
  return canvas.width / canvas.getBoundingClientRect().width
}

// --- Zoom (solo visualización) ---
function actualizarPorcentaje() {
  const canvas = canvasRef.value
  if (!canvas || !imagenCargada.value || !canvas.width) return
  porcentaje.value = Math.round(escalaVisual() * 100)
}

// Fija el zoom. Si se indica un ancla (puntero), mantiene bajo el puntero el mismo punto de la imagen.
async function fijarZoom(nuevo, ancla = null) {
  const canvas = canvasRef.value
  const wrap = lienzoWrapRef.value
  if (!canvas || !wrap || !imagenCargada.value) return
  let fraccion = null
  if (ancla) {
    const r = canvas.getBoundingClientRect()
    fraccion = { fx: (ancla.clientX - r.left) / r.width, fy: (ancla.clientY - r.top) / r.height }
  }
  zoom.value = nuevo === null ? null : Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, nuevo))
  await nextTick()
  if (fraccion) {
    const r = canvas.getBoundingClientRect()
    wrap.scrollLeft += r.left + fraccion.fx * r.width - ancla.clientX
    wrap.scrollTop += r.top + fraccion.fy * r.height - ancla.clientY
  }
  actualizarPorcentaje()
}

function acercar() {
  fijarZoom(escalaVisual() * FACTOR_ZOOM)
}

function alejar() {
  fijarZoom(escalaVisual() / FACTOR_ZOOM)
}

function ajustar() {
  fijarZoom(null)
}

function zoomCien() {
  fijarZoom(1)
}

// Ctrl + rueda: zoom centrado en el cursor. Sin Ctrl, la rueda hace scroll normal del contenedor.
function onRueda(evento) {
  if (!evento.ctrlKey || !imagenCargada.value) return
  evento.preventDefault()
  const factor = evento.deltaY < 0 ? FACTOR_ZOOM : 1 / FACTOR_ZOOM
  fijarZoom(escalaVisual() * factor, { clientX: evento.clientX, clientY: evento.clientY })
}

function copiarLienzo() {
  const canvas = canvasRef.value
  const copia = document.createElement('canvas')
  copia.width = canvas.width
  copia.height = canvas.height
  copia.getContext('2d').drawImage(canvas, 0, 0)
  return copia
}

function guardarPaso() {
  const copia = copiarLienzo()
  historial.push(copia)
  if (historial.length > props.maxHistorial) historial.shift()
  cantHistorial.value = historial.length
  return copia
}

function configurarTrazo() {
  ctx.strokeStyle = color.value
  ctx.fillStyle = color.value
  ctx.lineWidth = grosor.value * factorEscala()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
}

function dibujarForma(a) {
  const { x0, y0, x1, y1 } = a
  const canvas = canvasRef.value
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(a.base, 0, 0)
  configurarTrazo()
  ctx.beginPath()
  if (herramienta.value === 'elipse') {
    const cx = (x0 + x1) / 2
    const cy = (y0 + y1) / 2
    ctx.ellipse(cx, cy, Math.abs(x1 - x0) / 2, Math.abs(y1 - y0) / 2, 0, 0, Math.PI * 2)
  } else {
    ctx.rect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0))
  }
  ctx.stroke()
}

function colocarTexto(punto) {
  const texto = textoTexto.value.trim()
  if (!texto) {
    ayuda.value = 'Escriba el texto en el campo "Texto a insertar" y luego haga clic en la imagen.'
    return
  }
  ayuda.value = ''
  guardarPaso()
  ctx.font = `${tamanoTexto.value}px system-ui, sans-serif`
  ctx.fillStyle = color.value
  ctx.textBaseline = 'top'
  ctx.fillText(texto, punto.x, punto.y)
  emitirCambio()
}

function onDown(evento) {
  // Solo el primer dedo/puntero dibuja: un segundo toque no interrumpe el trazo en curso.
  if (!evento.isPrimary) return
  if (!imagenCargada.value || !ctx) return
  const punto = puntoEnLienzo(evento)
  if (herramienta.value === 'texto') {
    colocarTexto(punto)
    return
  }
  ayuda.value = ''
  canvasRef.value.setPointerCapture(evento.pointerId)
  const base = guardarPaso()
  arrastre = { x0: punto.x, y0: punto.y, x1: punto.x, y1: punto.y, base, movio: false }
  if (herramienta.value === 'pincel') {
    // Punto inicial: un clic sin mover deja una marca.
    configurarTrazo()
    ctx.beginPath()
    ctx.arc(punto.x, punto.y, (grosor.value * factorEscala()) / 2, 0, Math.PI * 2)
    ctx.fill()
  }
}

function onMove(evento) {
  if (!arrastre || !evento.isPrimary) return
  const punto = puntoEnLienzo(evento)
  if (herramienta.value === 'pincel') {
    configurarTrazo()
    ctx.beginPath()
    ctx.moveTo(arrastre.x1, arrastre.y1)
    ctx.lineTo(punto.x, punto.y)
    ctx.stroke()
    arrastre.x1 = punto.x
    arrastre.y1 = punto.y
  } else {
    arrastre.x1 = punto.x
    arrastre.y1 = punto.y
    arrastre.movio = true
    dibujarForma(arrastre)
  }
}

function onUp(evento) {
  if (!arrastre) return
  if (evento && evento.isPrimary === false) return
  const cerrada = arrastre
  arrastre = null
  // Una forma sin arrastre no cambia la imagen: se descarta el paso de deshacer.
  if (!cerrada.movio && herramienta.value !== 'pincel') {
    ctx.clearRect(0, 0, canvasRef.value.width, canvasRef.value.height)
    ctx.drawImage(cerrada.base, 0, 0)
    historial.pop()
    cantHistorial.value = historial.length
    return
  }
  emitirCambio()
}

// Emite la imagen actual: las ediciones se aplican automáticamente.
function emitirCambio() {
  ultimoEmitido = canvasRef.value.toDataURL(props.tipoSalida, props.calidad)
  emit('guardar', ultimoEmitido)
}

function restaurar(copia) {
  const canvas = canvasRef.value
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(copia, 0, 0)
}

function deshacer() {
  if (!historial.length) return
  restaurar(historial.pop())
  cantHistorial.value = historial.length
  ayuda.value = ''
  emitirCambio()
}

function restablecer() {
  if (!imagenOriginal) return
  const canvas = canvasRef.value
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(imagenOriginal, 0, 0)
  historial.length = 0
  cantHistorial.value = 0
  ayuda.value = ''
  emitirCambio()
}

function onTeclas(evento) {
  // Ctrl+Z / Cmd+Z deshace, salvo que el foco esté en un campo de texto.
  const enCampo = evento.target instanceof HTMLInputElement && evento.target.type === 'text'
  if ((evento.ctrlKey || evento.metaKey) && evento.key.toLowerCase() === 'z' && !enCampo) {
    evento.preventDefault()
    deshacer()
    return
  }
  // Tecla 0 (sin modificadores y fuera de campos de entrada): zoom 100%.
  const enEntrada = evento.target instanceof HTMLInputElement
  if (evento.key === '0' && !evento.ctrlKey && !evento.metaKey && !evento.altKey && !enEntrada) {
    evento.preventDefault()
    zoomCien()
  }
}

</script>
