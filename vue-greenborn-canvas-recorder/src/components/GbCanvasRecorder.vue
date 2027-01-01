<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useCanvasRecorder } from '../composables/useCanvasRecorder.js'
import { urlAnimacion } from '../utils/cliente.js'

const props = defineProps({
  /** HTML de la animación, relativo al directorio configurado en el backend. */
  path: { type: String, required: true },
  /** Ruta donde está montado el router del backend. */
  apiBase: { type: String, required: true },
  /** Segundos de video. */
  duracion: { type: Number, required: true },
  fps: { type: Number, default: 30 },
  formato: { type: String, default: 'mp4', validator: (v) => ['mp4', 'webm', 'gif'].includes(v) },
  /** `captura` graba la pestaña en tiempo real, con sonido; no admite gif. */
  modo: { type: String, default: 'cuadros', validator: (v) => ['cuadros', 'captura'].includes(v) },
  selector: { type: String, default: 'canvas' },
  ancho: { type: Number, default: 1280 },
  alto: { type: Number, default: 720 },
  refresco: { type: Number, default: 60 },
  esperarSenal: { type: Boolean, default: false },
  fondo: { type: String, default: null },
  /** Graba al terminar de cargarse la animación. */
  autoGrabar: { type: Boolean, default: true },
  /** Descarga el video apenas está listo. */
  autoDescargar: { type: Boolean, default: true },
  /** Nombre del archivo descargado; por defecto, el del HTML. */
  nombreArchivo: { type: String, default: null },
  vistaPrevia: { type: Boolean, default: true },
  /** URL alternativa para la vista previa, si el backend no sirve las animaciones. */
  urlVista: { type: String, default: null },
  obtenerHeaders: { type: Function, default: null },
})

const emit = defineEmits(['cargada', 'inicio', 'progreso', 'lista', 'descargada', 'error', 'cancelada'])

const grabador = useCanvasRecorder({
  apiBase: () => props.apiBase,
  obtenerHeaders: () => (props.obtenerHeaders ? props.obtenerHeaders() : {}),
})
const { estado, progreso, error, grabacion, blob, urlVideo, ocupado } = grabador

const cargada = ref(false)
// Modo con el que se grabó el video mostrado: cambiar la prop después no lo altera.
const modoGrabado = ref(props.modo)
const conSonido = computed(() => modoGrabado.value === 'captura')
const urlIframe = computed(() => props.urlVista ?? urlAnimacion(props.apiBase, props.path))
const porcentaje = computed(() => Math.round(progreso.value * 100))
const proporcion = computed(() => `${props.ancho} / ${props.alto}`)
const textoEstado = computed(() => {
  switch (estado.value) {
    case 'en_cola': return 'En espera…'
    case 'grabando': return `Grabando ${porcentaje.value} %`
    case 'bajando': return 'Preparando la descarga…'
    case 'lista': return `Video listo (${grabacion.value.ancho}×${grabacion.value.alto}, ${grabacion.value.duracion.toFixed(1)} s)`
    case 'error': return error.value.message
    case 'cancelada': return 'Grabación cancelada'
    default: return cargada.value || !props.vistaPrevia ? 'Lista para grabar' : 'Cargando la animación…'
  }
})

async function grabar() {
  emit('inicio')
  modoGrabado.value = props.modo
  try {
    const datos = await grabador.grabar({
      path: props.path,
      duracion: props.duracion,
      fps: props.fps,
      formato: props.formato,
      modo: props.modo,
      selector: props.selector,
      ancho: props.ancho,
      alto: props.alto,
      refresco: props.refresco,
      esperarSenal: props.esperarSenal,
      fondo: props.fondo,
    })
    if (!datos) return
    emit('lista', { ...datos, blob: blob.value })
    if (props.autoDescargar) descargar()
  } catch (fallo) {
    console.error('[canvas-recorder] Falló la grabación:', fallo)
    emit('error', fallo)
  }
}

function cancelar() {
  if (!ocupado.value) return
  grabador.cancelar()
  emit('cancelada')
}

function descargar() {
  if (grabador.descargar(props.nombreArchivo)) emit('descargada')
}

function alCargar() {
  // Al volver del video a la vista previa el iframe se recarga: no es una animación nueva.
  if (cargada.value) return
  cargada.value = true
  emit('cargada')
  if (props.autoGrabar) grabar()
}

// Sin vista previa, la espera de la carga la hace solo el backend.
onMounted(() => {
  if (!props.vistaPrevia && props.autoGrabar) grabar()
})
watch(() => [props.path, props.urlVista, props.apiBase], () => {
  grabador.limpiar()
  cargada.value = false
  if (!props.vistaPrevia && props.autoGrabar) grabar()
})
watch(progreso, (valor) => emit('progreso', valor))

defineExpose({ grabar, cancelar, descargar, estado, progreso, error, grabacion, blob })
</script>

<template>
  <div class="gb-canvas-recorder">
    <div v-if="vistaPrevia || urlVideo" class="gb-canvas-recorder__visor" :style="{ aspectRatio: proporcion }">
      <template v-if="urlVideo">
        <img v-if="grabacion?.formato === 'gif'" :src="urlVideo" alt="Animación grabada" />
        <!-- Con sonido no hay autoplay: los navegadores lo bloquean. -->
        <video
          v-else
          :key="urlVideo"
          :src="urlVideo"
          controls
          loop
          :muted="!conSonido"
          :autoplay="!conSonido"
          playsinline
        />
      </template>
      <iframe
        v-else
        :key="`${path}|${apiBase}|${urlIframe}`"
        :src="urlIframe"
        sandbox="allow-scripts"
        title="Vista previa de la animación"
        @load="alCargar"
      />
    </div>

    <div
      v-if="ocupado"
      class="gb-canvas-recorder__progreso"
      role="progressbar"
      aria-label="Progreso de la grabación"
      aria-valuemin="0"
      aria-valuemax="100"
      :aria-valuenow="porcentaje"
    >
      <span :style="{ width: `${porcentaje}%` }" />
    </div>

    <div class="gb-canvas-recorder__barra">
      <span
        class="gb-canvas-recorder__estado"
        :class="{ 'gb-canvas-recorder__estado--error': estado === 'error' }"
        role="status"
      >{{ textoEstado }}</span>
      <slot
        name="acciones"
        v-bind="{ estado, progreso, ocupado, grabacion, grabar, cancelar, descargar }"
      >
        <button v-if="ocupado" type="button" class="gb-canvas-recorder__btn" @click="cancelar">Cancelar</button>
        <template v-else>
          <button type="button" class="gb-canvas-recorder__btn" :disabled="vistaPrevia && !cargada" @click="grabar">
            {{ estado === 'inactivo' ? 'Grabar' : 'Volver a grabar' }}
          </button>
          <button
            v-if="urlVideo"
            type="button"
            class="gb-canvas-recorder__btn gb-canvas-recorder__btn--principal"
            @click="descargar"
          >Descargar</button>
        </template>
      </slot>
    </div>
  </div>
</template>
