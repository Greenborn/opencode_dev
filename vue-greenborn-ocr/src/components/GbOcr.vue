<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { GbImageViewer } from '@greenborn/vue-greenborn-image-viewer'
import { detectarOcr, listarModelosOcr, blobABase64 } from '../cliente.js'
import { transcribirOcr } from '../transcripcion.js'

// Se pide al backend con este umbral y se filtra acá: mover el control de
// confianza no repite la inferencia.
const SCORE_MINIMO = 0.1

const MENSAJES = {
  invalid_image: 'El archivo no es una imagen válida.',
  image_too_large: 'La imagen es demasiado grande para procesarla por partes.',
  modelo_no_entrenado: 'El modelo elegido no está disponible.',
  error_modelos: 'El servidor no pudo listar los modelos.',
}

const props = defineProps({
  baseUrl: { type: String, required: true },
  path: { type: String, default: '/image-ocr' },
  // Modelo inicial. Con elegirModelo=false es el único que se usa.
  modelo: { type: String, default: '' },
  elegirModelo: { type: Boolean, default: true },
  confianza: { type: Number, default: 0.25 },
  tiles: { type: Boolean, default: true },
  fetchImpl: { type: Function, default: undefined },
})
const emit = defineEmits(['resultado', 'error'])

const modelos = ref([])
const modeloActual = ref(props.modelo)
const confianzaMin = ref(Math.max(SCORE_MINIMO, props.confianza))
const usarTiles = ref(props.tiles)
const verEtiquetas = ref(false)

const visor = ref(null)
const entrada = ref(null)
const imagen = ref(null) // { blob, url, ancho, alto }
const resultado = ref(null) // { detections, meta }
const procesando = ref(false)
const arrastrando = ref(false)
const copiado = ref(false)
const error = ref('')
let pedido = 0
let cargaActual = 0

const visibles = computed(() =>
  (resultado.value?.detections ?? []).filter(d => d.score >= confianzaMin.value))
const transcripcion = computed(() => transcribirOcr(visibles.value))
const conteo = computed(() => {
  const m = new Map()
  for (const d of visibles.value) m.set(d.name, (m.get(d.name) ?? 0) + 1)
  return [...m].sort((a, b) => b[1] - a[1])
})

function informarError(e) {
  console.error('GbOcr:', e)
  const codigo = String(e?.detail ?? '').split(':')[0]
  error.value = MENSAJES[codigo] ?? `No se pudo completar la operación (${e?.message ?? e}).`
  emit('error', e)
}

const opcionesApi = () => ({
  baseUrl: props.baseUrl,
  path: props.path,
  ...(props.fetchImpl ? { fetchImpl: props.fetchImpl } : {}),
})

async function cargarModelos() {
  try {
    modelos.value = await listarModelosOcr(opcionesApi())
    if (!modelos.value.some(m => m.name === modeloActual.value)) {
      modeloActual.value = modelos.value[0]?.name ?? ''
    }
  } catch (e) {
    informarError(e)
  }
}

// Carga una imagen (File/Blob) y ejecuta la detección.
async function cargarImagen(blob) {
  if (!blob) return
  const carga = ++cargaActual
  pedido++ // invalida una detección en curso de la imagen anterior
  procesando.value = false
  error.value = ''
  const url = URL.createObjectURL(blob)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    if (carga !== cargaActual) {
      URL.revokeObjectURL(url)
      return
    }
    if (imagen.value) URL.revokeObjectURL(imagen.value.url)
    resultado.value = null
    imagen.value = { blob, url, ancho: img.naturalWidth, alto: img.naturalHeight }
  } catch (e) {
    URL.revokeObjectURL(url)
    if (carga !== cargaActual) {
      console.log('GbOcr: carga de imagen reemplazada por otra:', e)
      return
    }
    e.detail = 'invalid_image'
    informarError(e)
    return
  }
  await detectar()
}

async function detectar() {
  if (!imagen.value) return
  const id = ++pedido
  procesando.value = true
  error.value = ''
  try {
    const r = await detectarOcr({
      ...opcionesApi(),
      imageB64: await blobABase64(imagen.value.blob),
      model: modeloActual.value,
      tiles: usarTiles.value,
      score: SCORE_MINIMO,
      meta: true,
    })
    if (id !== pedido) return
    resultado.value = r
    emit('resultado', { ...r, texto: transcripcion.value.texto })
  } catch (e) {
    if (id !== pedido) {
      console.log('GbOcr: falló una detección ya reemplazada:', e)
      return
    }
    resultado.value = null
    informarError(e)
  } finally {
    if (id === pedido) procesando.value = false
  }
}

function alElegir(e) {
  cargarImagen(e.target.files[0])
  e.target.value = '' // permite volver a elegir el mismo archivo
}

function alSoltar(e) {
  arrastrando.value = false
  cargarImagen(e.dataTransfer.files[0])
}

function alPegar(e) {
  const item = [...(e.clipboardData?.items ?? [])].find(i => i.type.startsWith('image/'))
  if (item) cargarImagen(item.getAsFile())
}

async function copiar() {
  try {
    await navigator.clipboard.writeText(transcripcion.value.texto)
    copiado.value = true
    setTimeout(() => { copiado.value = false }, 1500)
  } catch (e) {
    informarError(e)
  }
}

function colorDe(id) {
  return `hsl(${(id * 47) % 360} 85% 42%)`
}

// Proporcional a la caja, con tope para que los objetos grandes no tapen todo.
function tamanoEtiqueta(d) {
  return Math.max(6, Math.min((d.p2.y - d.p1.y) * 0.6, imagen.value.alto / 45))
}

onMounted(() => {
  window.addEventListener('paste', alPegar)
  if (props.elegirModelo) cargarModelos()
})
onBeforeUnmount(() => {
  window.removeEventListener('paste', alPegar)
  pedido++
  cargaActual++
  if (imagen.value) URL.revokeObjectURL(imagen.value.url)
})

defineExpose({ cargarImagen, detectar, resultado, transcripcion })
</script>

<template>
  <div class="gb-ocr">
    <div class="gb-ocr-barra">
      <button type="button" class="gb-ocr-boton gb-ocr-boton-principal" @click="entrada.click()">Elegir imagen</button>
      <input ref="entrada" type="file" accept="image/*" hidden @change="alElegir">
      <slot name="origen" :cargar-imagen="cargarImagen" />
      <label v-if="elegirModelo" class="gb-ocr-campo">
        Modelo
        <select v-model="modeloActual" :disabled="!modelos.length" @change="detectar">
          <option v-for="m in modelos" :key="m.name" :value="m.name">{{ m.displayName ?? m.name }}</option>
        </select>
      </label>
      <label class="gb-ocr-campo">
        Confianza mínima
        <input v-model.number="confianzaMin" type="range" :min="SCORE_MINIMO" max="0.95" step="0.05">
        <span class="gb-ocr-valor">{{ Math.round(confianzaMin * 100) }} %</span>
      </label>
      <label class="gb-ocr-campo" title="Analiza la imagen por partes. Detecta mejor el texto chico, pero tarda más.">
        <input v-model="usarTiles" type="checkbox" @change="detectar">
        Analizar por partes
      </label>
      <label class="gb-ocr-campo">
        <input v-model="verEtiquetas" type="checkbox">
        Ver etiquetas
      </label>
    </div>

    <p v-if="error" class="gb-ocr-error" role="alert">{{ error }}</p>

    <div class="gb-ocr-cuerpo">
      <div
        class="gb-ocr-imagen"
        :class="{ 'gb-ocr-arrastrando': arrastrando }"
        @dragover.prevent="arrastrando = true"
        @dragleave="arrastrando = false"
        @drop.prevent="alSoltar"
      >
        <GbImageViewer
          v-if="imagen"
          ref="visor"
          :src="imagen.url"
          :ancho="imagen.ancho"
          :alto="imagen.alto"
        >
          <template #overlay>
            <svg
              class="gb-ocr-cajas"
              :viewBox="`0 0 ${imagen.ancho} ${imagen.alto}`"
              preserveAspectRatio="none"
              @wheel.prevent="visor.manejarRueda($event)"
              @mousedown.left="visor.iniciarPaneo($event)"
            >
              <g v-for="(d, i) in visibles" :key="i" :style="{ color: colorDe(d.id) }">
                <rect :x="d.p1.x" :y="d.p1.y" :width="d.p2.x - d.p1.x" :height="d.p2.y - d.p1.y">
                  <title>{{ d.name }} ({{ Math.round(d.score * 100) }} %)</title>
                </rect>
                <text
                  v-if="verEtiquetas"
                  :x="d.p1.x"
                  :y="d.p1.y"
                  :font-size="tamanoEtiqueta(d)"
                >{{ d.name }}</text>
              </g>
            </svg>
          </template>
        </GbImageViewer>
        <p v-else class="gb-ocr-vacio">Arrastrá una imagen acá, pegala con Ctrl + V o elegila con el botón.</p>
        <div v-if="procesando" class="gb-ocr-procesando" role="status">Reconociendo…</div>
      </div>

      <div class="gb-ocr-resultado">
        <div class="gb-ocr-encabezado">
          <strong>Texto reconocido</strong>
          <button type="button" class="gb-ocr-boton" :disabled="!transcripcion.texto" @click="copiar">
            {{ copiado ? 'Copiado' : 'Copiar' }}
          </button>
        </div>
        <pre v-if="transcripcion.texto" class="gb-ocr-texto">{{ transcripcion.texto }}</pre>
        <p v-else class="gb-ocr-vacio">{{ resultado ? 'No se detectó nada con esta confianza.' : 'Todavía no hay resultados.' }}</p>
        <template v-if="resultado">
          <p class="gb-ocr-meta">
            {{ visibles.length }} detecciones · {{ resultado.meta.width }} × {{ resultado.meta.height }} px ·
            {{ resultado.meta.tiles }} {{ resultado.meta.tiles === 1 ? 'parte' : 'partes' }} · {{ resultado.meta.ms }} ms
          </p>
          <ul class="gb-ocr-conteo">
            <li v-for="[nombre, n] in conteo" :key="nombre"><b>{{ nombre }}</b> {{ n }}</li>
          </ul>
        </template>
      </div>
    </div>
  </div>
</template>

<style>
.gb-ocr { display: flex; flex-direction: column; gap: 12px; height: 100%; min-height: 0; font: 14px/1.4 system-ui, sans-serif; color: #1f2933; }
.gb-ocr-barra { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 18px; }
.gb-ocr-campo { display: inline-flex; align-items: center; gap: 6px; }
.gb-ocr-valor { min-width: 3.2em; font-variant-numeric: tabular-nums; }
.gb-ocr-boton { padding: 6px 12px; border: 1px solid #9aa5b1; border-radius: 4px; background: #fff; color: inherit; font: inherit; cursor: pointer; }
.gb-ocr-boton:disabled { opacity: .5; cursor: default; }
.gb-ocr-boton-principal { background: #1f6f43; border-color: #1f6f43; color: #fff; }
.gb-ocr-error { margin: 0; padding: 8px 12px; border-radius: 4px; background: #fdecea; color: #8a1c13; }
.gb-ocr-cuerpo { display: grid; grid-template-columns: minmax(0, 2fr) minmax(260px, 1fr); gap: 12px; flex: 1; min-height: 0; }
.gb-ocr-imagen { position: relative; display: flex; min-height: 320px; overflow: hidden; border: 1px solid #cbd2d9; border-radius: 4px; background: #f5f7fa; }
.gb-ocr-imagen > * { flex: 1; min-width: 0; }
.gb-ocr-arrastrando { outline: 2px dashed #1f6f43; outline-offset: -6px; }
.gb-ocr-cajas { position: absolute; inset: 0; width: 100%; height: 100%; cursor: grab; }
.gb-ocr-cajas:active { cursor: grabbing; }
.gb-ocr-cajas rect { fill: transparent; stroke: currentColor; stroke-width: 1.5; vector-effect: non-scaling-stroke; }
.gb-ocr-cajas text { fill: currentColor; font-weight: 700; pointer-events: none; user-select: none; }
.gb-ocr-vacio { margin: auto; padding: 24px; text-align: center; color: #52606d; }
.gb-ocr-procesando { position: absolute; inset: auto 0 0; padding: 8px; background: rgb(31 41 51 / .85); color: #fff; text-align: center; }
.gb-ocr-resultado { display: flex; flex-direction: column; gap: 8px; min-height: 0; padding: 12px; overflow: auto; border: 1px solid #cbd2d9; border-radius: 4px; background: #fff; }
.gb-ocr-encabezado { display: flex; align-items: center; justify-content: space-between; }
.gb-ocr-texto { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; font: 14px/1.5 ui-monospace, monospace; }
.gb-ocr-meta { margin: 0; color: #52606d; font-size: 13px; }
.gb-ocr-conteo { display: flex; flex-wrap: wrap; gap: 4px; margin: 0; padding: 0; list-style: none; font-size: 13px; }
.gb-ocr-conteo li { padding: 1px 6px; border-radius: 3px; background: #eef1f4; }
@media (max-width: 800px) { .gb-ocr-cuerpo { grid-template-columns: 1fr; } }
</style>
