<template>
  <div class="gic">
    <p v-if="error" class="gic-error" role="alert">{{ error }}</p>
    <template v-else>
      <label class="gic-activar">
        <input type="checkbox" :checked="recorte !== null" :disabled="!natural || disabled" @change="alternar" />
        {{ textoActivar }}
      </label>

      <div class="gic-marco">
        <img v-if="url" ref="imagen" class="gic-imagen" :src="url" :alt="alt" draggable="false" @load="cargada" @error="fallida" />
        <div
          v-if="recorte"
          class="gic-caja"
          :style="estilo"
          tabindex="0"
          role="group"
          aria-label="Área de recorte. Flechas para moverla, más y menos para cambiar el tamaño; con Mayúsculas las flechas avanzan de a más."
          @pointerdown="iniciar($event, 'mover')"
          @pointermove="arrastrar"
          @pointerup="terminar"
          @pointercancel="terminar"
          @keydown="tecla($event, 'mover')"
        >
          <button
            v-for="esquina in esquinas"
            :key="esquina.id"
            type="button"
            class="gic-tirador"
            :class="`gic-tirador-${esquina.id}`"
            :aria-label="`Esquina ${esquina.nombre} del recorte. Flechas para ajustar.`"
            :disabled="disabled"
            @pointerdown.stop="iniciar($event, esquina.id)"
            @keydown.stop="tecla($event, esquina.id)"
          ></button>
        </div>
      </div>

      <p class="gic-estado" aria-live="polite">
        <template v-if="recorte">Recorte: {{ pixeles.ancho }} x {{ pixeles.alto }} px (desde {{ pixeles.x }}, {{ pixeles.y }})</template>
        <template v-else-if="natural">Sin recorte: {{ natural.ancho }} x {{ natural.alto }} px</template>
      </p>
    </template>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { ajustar, aPixeles, escalar, mover, recorteInicial, redimensionar } from '../recorte.js'

const props = defineProps({
  /** Archivo original (File/Blob) o URL. Las coordenadas se miden sobre esta imagen. */
  src: { type: [String, Blob], required: true },
  /** `{ x, y, ancho, alto }` en píxeles del original, o `null` sin recorte. */
  modelValue: { type: Object, default: null },
  /** ancho / alto; `null` para proporción libre. */
  relacion: { type: Number, default: null },
  /** Lado mínimo del recorte, en píxeles del original. */
  minimo: { type: Number, default: 16 },
  alt: { type: String, default: 'Imagen a recortar' },
  textoActivar: { type: String, default: 'Recortar la imagen' },
  disabled: { type: Boolean, default: false },
})
const emit = defineEmits(['update:modelValue', 'cargada', 'error'])

const esquinas = [
  { id: 'no', nombre: 'superior izquierda' },
  { id: 'ne', nombre: 'superior derecha' },
  { id: 'so', nombre: 'inferior izquierda' },
  { id: 'se', nombre: 'inferior derecha' },
]

const imagen = ref(null)
const url = ref('')
const natural = ref(null)
const recorte = ref(null) // Con decimales mientras se arrastra; se emite en enteros.
const error = ref('')
let urlPropia = ''
let arrastre = null

const pixeles = computed(() => aPixeles(recorte.value, natural.value.ancho, natural.value.alto))
const estilo = computed(() => {
  const { x, y, ancho, alto } = recorte.value
  const { ancho: W, alto: H } = natural.value
  return { left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%`, width: `${(ancho / W) * 100}%`, height: `${(alto / H) * 100}%` }
})

function liberar() {
  if (urlPropia) URL.revokeObjectURL(urlPropia)
  urlPropia = ''
}

function emitir() {
  const valor = recorte.value === null ? null : { ...pixeles.value }
  emit('update:modelValue', valor)
}

function ajustado(valor) {
  const { ancho, alto } = natural.value
  return ajustar(valor, ancho, alto, props.relacion, props.minimo)
}

watch(() => props.src, (src, anterior) => {
  liberar()
  natural.value = null
  recorte.value = null
  error.value = ''
  arrastre = null
  // Un recorte de la imagen anterior no vale para la nueva.
  if (anterior !== undefined && props.modelValue !== null) emit('update:modelValue', null)
  if (typeof src === 'string') {
    url.value = src
  } else {
    urlPropia = URL.createObjectURL(src)
    url.value = urlPropia
  }
}, { immediate: true })

watch(() => props.modelValue, (valor) => {
  if (!natural.value) return
  if (valor === null) {
    recorte.value = null
    return
  }
  // Es el eco de lo que se emitió: no pisar los decimales del arrastre.
  if (recorte.value && ['x', 'y', 'ancho', 'alto'].every((k) => valor[k] === pixeles.value[k])) return
  recorte.value = ajustado(valor)
})

watch(() => props.relacion, () => {
  if (!recorte.value) return
  recorte.value = recorteInicial(natural.value.ancho, natural.value.alto, props.relacion)
  emitir()
})

onBeforeUnmount(liberar)

function cargada() {
  // Las medidas naturales ya consideran la orientación EXIF, igual que el servidor.
  natural.value = { ancho: imagen.value.naturalWidth, alto: imagen.value.naturalHeight }
  emit('cargada', { ...natural.value })
  if (props.modelValue !== null) {
    recorte.value = ajustado(props.modelValue)
    emitir()
  }
}

function fallida(evento) {
  console.error('[GbImageCropper] No se pudo cargar la imagen', evento)
  error.value = 'No se pudo abrir la imagen. Probá con otro archivo.'
  emit('error', evento)
}

function alternar(evento) {
  recorte.value = evento.target.checked
    ? recorteInicial(natural.value.ancho, natural.value.alto, props.relacion)
    : null
  emitir()
}

function aplicar(base, modo, dx, dy) {
  const { ancho, alto } = natural.value
  recorte.value = modo === 'mover'
    ? mover(base, dx, dy, ancho, alto)
    : redimensionar(base, modo, dx, dy, ancho, alto, props.relacion, props.minimo)
  emitir()
}

function iniciar(evento, modo) {
  if (props.disabled || evento.button !== 0) return
  evento.preventDefault()
  // La captura queda en la caja: los eventos siguen llegando aunque el dedo salga de ella.
  const caja = evento.target.closest('.gic-caja')
  caja.setPointerCapture(evento.pointerId)
  caja.focus({ preventScroll: true })
  arrastre = { id: evento.pointerId, modo, x: evento.clientX, y: evento.clientY, base: { ...recorte.value } }
}

function arrastrar(evento) {
  if (!arrastre || evento.pointerId !== arrastre.id) return
  const factor = natural.value.ancho / imagen.value.getBoundingClientRect().width
  aplicar(arrastre.base, arrastre.modo, (evento.clientX - arrastre.x) * factor, (evento.clientY - arrastre.y) * factor)
}

function terminar() {
  arrastre = null
}

function tecla(evento, modo) {
  if (props.disabled || evento.ctrlKey || evento.metaKey || evento.altKey) return
  const { ancho, alto } = natural.value
  const paso = Math.max(1, Math.round(Math.max(ancho, alto) * (evento.shiftKey ? 0.1 : 0.01)))
  const direccion = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[evento.key]
  if (direccion) {
    aplicar(recorte.value, modo, direccion[0] * paso, direccion[1] * paso)
  } else if (['+', '=', '-', '_'].includes(evento.key)) {
    const factor = evento.key === '+' || evento.key === '=' ? 1.05 : 0.95
    recorte.value = escalar(recorte.value, factor, ancho, alto, props.relacion, props.minimo)
    emitir()
  } else {
    return
  }
  evento.preventDefault()
}
</script>
