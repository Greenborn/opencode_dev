<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { useModal } from '@greenborn/vue-greenborn-modal-manager'
import { audioAWav16kBase64 } from '../audio.js'
import {
  eliminarModeloTranscripcion,
  instalarModeloTranscripcion,
  listarModelosTranscripcion,
  obtenerTareaInstalacion,
  transcribirAudio,
} from '../cliente.js'

const LIMITE_BYTES = 100 * 1024 * 1024
const MAX_GRABACION_SEGUNDOS = 300
const MIME_PREFERIDOS = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4']
const IDIOMAS_CANARY = ['es', 'en', 'de', 'fr']
const IDIOMAS_WHISPER = ['es', 'en', 'auto']

const MENSAJES = {
  sin_audio: 'Elegí un audio o grabá con el micrófono.',
  invalid_base64: 'El audio recibido no es válido.',
  audio_invalido: 'El archivo no es un audio válido.',
  audio_vacio: 'El audio está vacío.',
  audio_demasiado_corto: 'El audio es demasiado corto.',
  audio_demasiado_largo: 'El audio es demasiado largo.',
  audio_demasiado_grande: 'El audio supera el tamaño máximo permitido.',
  formato_no_soportado: 'Formato de audio no soportado.',
  sin_modelos_instalados: 'No hay modelos instalados. Instalá uno desde "Administrar modelos".',
  modelo_no_instalado: 'El modelo elegido no está instalado.',
  modelo_desconocido: 'El modelo elegido no existe.',
}

const props = defineProps({
  baseUrl: { type: String, default: '' },
  path: { type: String, default: '/transcripcion' },
  modelo: { type: String, default: '' },
  idioma: { type: String, default: 'es' },
  capturarMicrofono: { type: Boolean, default: true },
  administrarModelos: { type: Boolean, default: true },
  fetchImpl: { type: Function, default: undefined },
})
const emit = defineEmits(['resultado', 'error', 'modelo-instalado'])
const { mostrar_confirm } = useModal()

const modelos = ref([])
const cargandoModelos = ref(false)
const modeloActual = ref(props.modelo)
const idiomaActual = ref(props.idioma)
const mostrarModelos = ref(false)
const tareas = ref({})
const audio = ref(null)
const procesandoAudio = ref(false)
const transcribiendo = ref(false)
const resultado = ref(null)
const copiado = ref(false)
const error = ref('')
const arrastrando = ref(false)
const grabando = ref(false)
const segundosGrabacion = ref(0)

const entradaArchivo = ref(null)
let activo = true
let mediaRecorder = null
let streamMicrofono = null
let trozos = []
let relojId = null
let inicioGrabacion = 0

const opcionesApi = () => ({
  baseUrl: props.baseUrl,
  path: props.path,
  ...(props.fetchImpl ? { fetchImpl: props.fetchImpl } : {}),
})

const instalados = computed(() => modelos.value.filter((m) => m.instalado))
const disponibles = computed(() => modelos.value.filter((m) => !m.instalado))
const modelosOrdenados = computed(() => [...instalados.value, ...disponibles.value])
const modeloSeleccionado = computed(() => modelos.value.find((m) => m.id === modeloActual.value) ?? null)
const idiomaConfigurable = computed(() => ['whisper', 'canary'].includes(modeloSeleccionado.value?.tipo))
const opcionesIdioma = computed(() => {
  const tipo = modeloSeleccionado.value?.tipo
  if (tipo === 'canary') {
    return [
      { valor: 'es', texto: 'Español' },
      { valor: 'en', texto: 'Inglés' },
      { valor: 'de', texto: 'Alemán' },
      { valor: 'fr', texto: 'Francés' },
    ]
  }
  if (tipo === 'whisper') {
    return [
      { valor: 'es', texto: 'Español' },
      { valor: 'en', texto: 'Inglés' },
      { valor: 'auto', texto: 'Detectar automáticamente' },
    ]
  }
  return [{ valor: idiomaActual.value, texto: 'Español' }]
})
const tiempoGrabacion = computed(() => formatearTiempo(segundosGrabacion.value))
const textoResultado = computed(() => {
  const r = resultado.value
  if (!r) return ''
  const partes = [r.modelo, `${Number(r.duracion).toFixed(2)} s`, `${r.ms} ms`]
  if (r.rtf !== null && r.rtf !== undefined) partes.push(`RTF ${r.rtf}`)
  if (r.idiomaDetectado) partes.push(`idioma detectado: ${r.idiomaDetectado}`)
  return partes.join(' · ')
})

watch(modeloActual, (id) => {
  const modelo = modelos.value.find((m) => m.id === id)
  if (!modelo) return
  if (modelo.tipo === 'canary' && !IDIOMAS_CANARY.includes(idiomaActual.value)) idiomaActual.value = 'es'
  if (modelo.tipo === 'whisper' && !IDIOMAS_WHISPER.includes(idiomaActual.value)) idiomaActual.value = 'es'
})

function formatearBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '?'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`
}

function formatearDuracion(segundos) {
  if (!Number.isFinite(segundos)) return ''
  if (segundos >= 60) {
    const minutos = Math.floor(segundos / 60)
    const resto = Math.round(segundos % 60)
    return `${minutos}:${String(resto).padStart(2, '0')} min`
  }
  return `${segundos.toFixed(1)} s`
}

function formatearTiempo(segundos) {
  const m = Math.floor(segundos / 60)
  const s = segundos % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

function textoIdiomas(modelo) {
  if (modelo.idiomas.includes('multi')) return 'multilingüe'
  return modelo.idiomas.map((codigo) => codigo.toUpperCase()).join(' · ')
}

function tareaDe(id) {
  return tareas.value[id] ?? null
}

function actualizarTarea(id, datos) {
  tareas.value = { ...tareas.value, [id]: { ...(tareas.value[id] ?? {}), ...datos } }
}

function quitarTarea(id) {
  const copia = { ...tareas.value }
  delete copia[id]
  tareas.value = copia
}

function porcentajeProgreso(id) {
  const fraccion = tareas.value[id]?.fraccion
  if (!Number.isFinite(fraccion)) return 0
  return Math.max(0, Math.min(100, Math.round(fraccion * 100)))
}

function progresoIndeterminado(id) {
  const tarea = tareas.value[id]
  return tarea?.estado === 'en_curso' && !Number.isFinite(tarea.fraccion)
}

function textoProgreso(id) {
  const tarea = tareas.value[id]
  if (!tarea) return ''
  if (tarea.estado === 'listo') return 'Instalado.'
  if (tarea.estado === 'error') return `Error: ${tarea.error ?? 'no se pudo instalar'}`
  if (tarea.etapa === 'descargando') {
    const porcentaje = Math.round((tarea.fraccion ?? 0) * 100)
    const detalle = tarea.total ? ` (${formatearBytes(tarea.bytes ?? 0)} de ${formatearBytes(tarea.total)})` : ''
    return `Descargando… ${porcentaje} %${detalle}`
  }
  if (tarea.etapa === 'extrayendo') return 'Extrayendo…'
  if (tarea.etapa === 'iniciando') return 'Iniciando…'
  return 'Instalando…'
}

function mensajeDeError(e) {
  const codigo = String(e?.detail ?? '').split(':')[0]
  if (MENSAJES[codigo]) return MENSAJES[codigo]
  if (codigo === 'error_modelos') return 'El servidor no pudo listar los modelos.'
  if (codigo === 'error_instalacion') return 'El servidor no pudo iniciar la instalación.'
  if (codigo === 'error_eliminar') return 'El servidor no pudo eliminar el modelo.'
  if (codigo === 'instalacion_en_curso') return 'Hay una instalación en curso para ese modelo.'
  if (codigo === 'error_transcripcion') return 'El servidor no pudo transcribir el audio.'
  return `No se pudo completar la operación (${e?.message ?? e}).`
}

function informarError(e) {
  console.error('GbTranscripcion:', e)
  error.value = mensajeDeError(e)
  emit('error', e)
}

function normalizarSeleccion() {
  const ids = new Set(instalados.value.map((m) => m.id))
  if (modeloActual.value && ids.has(modeloActual.value)) return
  if (props.modelo && ids.has(props.modelo)) {
    modeloActual.value = props.modelo
    return
  }
  modeloActual.value = instalados.value[0]?.id ?? ''
}

async function cargarModelos() {
  cargandoModelos.value = true
  try {
    modelos.value = await listarModelosTranscripcion(opcionesApi())
    normalizarSeleccion()
  } catch (e) {
    informarError(e)
  } finally {
    cargandoModelos.value = false
  }
}

const esperar = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function seguirTarea(id, tareaId) {
  while (activo) {
    let t
    try {
      t = await obtenerTareaInstalacion({ ...opcionesApi(), tareaId })
    } catch (e) {
      if (activo) actualizarTarea(id, { estado: 'error', error: mensajeDeError(e) })
      return
    }
    if (!activo) return
    if (t.estado === 'en_curso') {
      actualizarTarea(id, t)
      await esperar(400)
      continue
    }
    actualizarTarea(id, t)
    if (t.estado === 'listo') {
      await cargarModelos()
      if (!modeloActual.value) modeloActual.value = id
      emit('modelo-instalado', id)
      setTimeout(() => {
        if (activo && tareas.value[id]?.estado === 'listo') quitarTarea(id)
      }, 1500)
    }
    return
  }
}

async function instalar(id) {
  if (tareas.value[id]?.estado === 'en_curso') return
  error.value = ''
  try {
    const respuesta = await instalarModeloTranscripcion({ ...opcionesApi(), id })
    if (respuesta.yaInstalado || respuesta.estado === 'instalado') {
      await cargarModelos()
      if (!modeloActual.value) modeloActual.value = id
      emit('modelo-instalado', id)
      return
    }
    tareas.value = {
      ...tareas.value,
      [id]: { tareaId: respuesta.tareaId, estado: 'en_curso', etapa: 'iniciando', fraccion: 0, bytes: 0, total: null, error: null },
    }
    await seguirTarea(id, respuesta.tareaId)
  } catch (e) {
    informarError(e)
  }
}

async function eliminar(id) {
  if (tareas.value[id]?.estado === 'en_curso') return
  const modelo = modelos.value.find((m) => m.id === id)
  mostrar_confirm({
    title: 'Eliminar modelo',
    text: `¿Eliminar el modelo "${modelo?.nombre ?? id}" del servidor?`,
    texto_plano: true,
    severity_confirmar: 'danger',
    confirmar_accion: () => confirmarEliminacion(id),
  })
}

async function confirmarEliminacion(id) {
  error.value = ''
  try {
    await eliminarModeloTranscripcion({ ...opcionesApi(), id })
    quitarTarea(id)
    await cargarModelos()
  } catch (e) {
    informarError(e)
  }
}

async function cargarAudio(blob, nombre = '') {
  if (!blob) return
  if (blob.size > LIMITE_BYTES) {
    error.value = `El archivo supera el máximo de ${formatearBytes(LIMITE_BYTES)}.`
    return
  }
  error.value = ''
  resultado.value = null
  copiado.value = false
  procesandoAudio.value = true
  try {
    const preparado = await audioAWav16kBase64(blob)
    const url = URL.createObjectURL(blob)
    if (audio.value) URL.revokeObjectURL(audio.value.url)
    audio.value = {
      blobOriginal: blob,
      url,
      nombre: nombre || blob.name || 'audio',
      audioB64: preparado.audioB64,
      duracion: preparado.duracion,
      bytes: blob.size,
    }
  } catch (e) {
    console.error('GbTranscripcion: no se pudo preparar el audio:', e)
    error.value = 'No se pudo leer el audio. Probá con WAV, MP3, OGG o M4A, o grabá desde el micrófono.'
    emit('error', e)
  } finally {
    procesandoAudio.value = false
  }
}

function alElegirArchivo(evento) {
  const archivo = evento.target.files?.[0]
  evento.target.value = ''
  if (archivo) cargarAudio(archivo, archivo.name)
}

function alSoltar(evento) {
  arrastrando.value = false
  const archivo = evento.dataTransfer?.files?.[0]
  if (archivo) cargarAudio(archivo, archivo.name)
}

function limpiarAudio() {
  if (audio.value) URL.revokeObjectURL(audio.value.url)
  audio.value = null
  resultado.value = null
  error.value = ''
}

function mimeGrabacion() {
  if (typeof MediaRecorder === 'undefined') return null
  if (typeof MediaRecorder.isTypeSupported !== 'function') return ''
  for (const tipo of MIME_PREFERIDOS) {
    if (MediaRecorder.isTypeSupported(tipo)) return tipo
  }
  return ''
}

function liberarMicrofono() {
  if (streamMicrofono) {
    for (const pista of streamMicrofono.getTracks()) pista.stop()
  }
  streamMicrofono = null
  mediaRecorder = null
}

function detenerReloj() {
  if (relojId !== null) {
    clearInterval(relojId)
    relojId = null
  }
}

function iniciarReloj() {
  detenerReloj()
  inicioGrabacion = Date.now()
  segundosGrabacion.value = 0
  relojId = setInterval(() => {
    segundosGrabacion.value = Math.floor((Date.now() - inicioGrabacion) / 1000)
    if (segundosGrabacion.value >= MAX_GRABACION_SEGUNDOS) detenerGrabacion()
  }, 250)
}

async function iniciarGrabacion() {
  if (!props.capturarMicrofono) return
  error.value = ''
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
    error.value = 'El navegador no permite grabar audio desde el micrófono.'
    return
  }
  try {
    streamMicrofono = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true },
    })
    const mime = mimeGrabacion()
    mediaRecorder = mime ? new MediaRecorder(streamMicrofono, { mimeType: mime }) : new MediaRecorder(streamMicrofono)
    trozos = []
    mediaRecorder.ondataavailable = (evento) => {
      if (evento.data?.size) trozos.push(evento.data)
    }
    mediaRecorder.onerror = (evento) => {
      error.value = 'Ocurrió un error al grabar el audio.'
      console.error('GbTranscripcion grabación:', evento.error ?? evento)
    }
    mediaRecorder.onstop = () => {
      const tipo = mediaRecorder?.mimeType || mime || 'audio/webm'
      const blob = new Blob(trozos, { type: tipo })
      trozos = []
      liberarMicrofono()
      detenerReloj()
      grabando.value = false
      if (!blob.size) {
        error.value = 'La grabación quedó vacía.'
        return
      }
      cargarAudio(blob, 'grabación')
    }
    mediaRecorder.start()
    grabando.value = true
    iniciarReloj()
  } catch (e) {
    liberarMicrofono()
    detenerReloj()
    grabando.value = false
    if (e?.name === 'NotAllowedError' || e?.name === 'SecurityError') {
      error.value = 'No se dio permiso para usar el micrófono.'
    } else if (e?.name === 'NotFoundError') {
      error.value = 'No se encontró un micrófono disponible.'
    } else {
      informarError(e)
    }
  }
}

function detenerGrabacion() {
  if (mediaRecorder && mediaRecorder.state !== 'inactive') {
    mediaRecorder.stop()
  } else {
    liberarMicrofono()
    detenerReloj()
    grabando.value = false
  }
}

async function transcribir() {
  if (!audio.value || transcribiendo.value) return
  if (!modeloActual.value) {
    error.value = MENSAJES.sin_modelos_instalados
    mostrarModelos.value = true
    return
  }
  transcribiendo.value = true
  error.value = ''
  copiado.value = false
  try {
    const respuesta = await transcribirAudio({
      ...opcionesApi(),
      audioB64: audio.value.audioB64,
      modelo: modeloActual.value,
      ...(idiomaConfigurable.value ? { idioma: idiomaActual.value } : {}),
    })
    resultado.value = respuesta
    emit('resultado', respuesta)
  } catch (e) {
    resultado.value = null
    informarError(e)
  } finally {
    transcribiendo.value = false
  }
}

async function copiar() {
  if (!resultado.value?.texto) return
  try {
    await navigator.clipboard.writeText(resultado.value.texto)
    copiado.value = true
    setTimeout(() => { copiado.value = false }, 1500)
  } catch (e) {
    informarError(e)
  }
}

function elegirArchivo() {
  entradaArchivo.value?.click()
}

onMounted(() => {
  cargarModelos()
})

onBeforeUnmount(() => {
  activo = false
  detenerReloj()
  if (mediaRecorder && mediaRecorder.state !== 'inactive') {
    mediaRecorder.onstop = null
    try {
      mediaRecorder.stop()
    } catch (e) {
      console.log('GbTranscripcion: no se pudo detener la grabación al desmontar:', e)
    }
  }
  liberarMicrofono()
  if (audio.value) URL.revokeObjectURL(audio.value.url)
})

defineExpose({
  cargarAudio,
  cargarModelos,
  instalar,
  eliminar,
  transcribir,
  iniciarGrabacion,
  detenerGrabacion,
  audio,
  resultado,
  modelos,
  modeloActual,
})
</script>

<template>
  <div class="gb-transcripcion">
    <div class="gb-transcripcion-barra">
      <button type="button" class="gb-transcripcion-boton gb-transcripcion-boton-principal" :disabled="procesandoAudio || transcribiendo" @click="elegirArchivo">Elegir audio</button>
      <input ref="entradaArchivo" type="file" accept="audio/*" hidden @change="alElegirArchivo">
      <button
        v-if="capturarMicrofono"
        type="button"
        class="gb-transcripcion-boton"
        :class="{ 'gb-transcripcion-boton-grabando': grabando }"
        :disabled="procesandoAudio || transcribiendo"
        @click="grabando ? detenerGrabacion() : iniciarGrabacion()"
      >
        <span v-if="grabando" class="gb-transcripcion-punto" aria-hidden="true" />
        {{ grabando ? `Detener (${tiempoGrabacion})` : 'Grabar con micrófono' }}
      </button>
      <span v-if="grabando" class="gb-transcripcion-reloj" role="status">Grabando… {{ tiempoGrabacion }}</span>
      <label class="gb-transcripcion-campo">
        Modelo
        <select v-model="modeloActual" :disabled="!instalados.length || transcribiendo">
          <option v-if="!instalados.length" value="">Sin modelos instalados</option>
          <option v-for="m in instalados" :key="m.id" :value="m.id">{{ m.nombre }} ({{ m.tamanoMB }} MB)</option>
        </select>
      </label>
      <label v-if="idiomaConfigurable" class="gb-transcripcion-campo">
        Idioma
        <select v-model="idiomaActual" :disabled="transcribiendo">
          <option v-for="opcion in opcionesIdioma" :key="opcion.valor" :value="opcion.valor">{{ opcion.texto }}</option>
        </select>
      </label>
      <button v-if="administrarModelos" type="button" class="gb-transcripcion-boton" @click="mostrarModelos = !mostrarModelos">
        {{ mostrarModelos ? 'Ocultar modelos' : 'Administrar modelos' }}
      </button>
    </div>

    <p v-if="error" class="gb-transcripcion-error" role="alert">{{ error }}</p>

    <section v-if="administrarModelos && mostrarModelos" class="gb-transcripcion-modelos">
      <header class="gb-transcripcion-modelos-cabecera">
        <strong>Modelos disponibles</strong>
        <span class="gb-transcripcion-meta">{{ instalados.length }} de {{ modelos.length }} instalados · se guardan en el servidor, fuera de git</span>
        <button type="button" class="gb-transcripcion-boton" :disabled="cargandoModelos" @click="cargarModelos">
          {{ cargandoModelos ? 'Actualizando…' : 'Actualizar' }}
        </button>
      </header>
      <p v-if="!modelos.length && !cargandoModelos" class="gb-transcripcion-vacio">No se pudo obtener el catálogo de modelos.</p>
      <ul class="gb-transcripcion-lista">
        <li
          v-for="m in modelosOrdenados"
          :key="m.id"
          class="gb-transcripcion-modelo"
          :class="{ 'gb-transcripcion-modelo-activo': m.id === modeloActual && m.instalado }"
        >
          <div class="gb-transcripcion-modelo-info">
            <div class="gb-transcripcion-modelo-titulo">
              <strong>{{ m.nombre }}</strong>
              <span v-if="m.recomendado" class="gb-transcripcion-etiqueta gb-transcripcion-etiqueta-recomendado">Recomendado</span>
              <span v-if="m.instalado" class="gb-transcripcion-etiqueta gb-transcripcion-etiqueta-instalado">Instalado</span>
              <span class="gb-transcripcion-etiqueta">{{ m.tamanoMB >= 1000 ? `${(m.tamanoMB / 1000).toFixed(1)} GB` : `${m.tamanoMB} MB` }}</span>
              <span class="gb-transcripcion-etiqueta">{{ textoIdiomas(m) }}</span>
              <span class="gb-transcripcion-etiqueta" title="Calidad estimada">Calidad {{ m.calidad }}/5</span>
              <span class="gb-transcripcion-etiqueta" title="Velocidad estimada">Velocidad {{ m.velocidad }}/5</span>
            </div>
            <p class="gb-transcripcion-modelo-desc">{{ m.descripcion }}</p>
            <p v-if="m.nota" class="gb-transcripcion-modelo-nota">{{ m.nota }}</p>
            <div v-if="tareaDe(m.id)" class="gb-transcripcion-progreso">
              <template v-if="tareaDe(m.id).estado === 'en_curso'">
                <div class="gb-transcripcion-barra-progreso">
                  <span
                    :class="{ 'gb-transcripcion-barra-indeterminada': progresoIndeterminado(m.id) }"
                    :style="{ width: `${progresoIndeterminado(m.id) ? 100 : porcentajeProgreso(m.id)}%` }"
                  />
                </div>
                <span class="gb-transcripcion-meta">{{ textoProgreso(m.id) }}</span>
              </template>
              <span v-else-if="tareaDe(m.id).estado === 'error'" class="gb-transcripcion-error-inline">{{ textoProgreso(m.id) }}</span>
              <span v-else-if="tareaDe(m.id).estado === 'listo'" class="gb-transcripcion-meta">{{ textoProgreso(m.id) }}</span>
            </div>
          </div>
          <div class="gb-transcripcion-modelo-acciones">
            <template v-if="m.instalado">
              <button
                type="button"
                class="gb-transcripcion-boton"
                :disabled="m.id === modeloActual || transcribiendo"
                @click="modeloActual = m.id"
              >{{ m.id === modeloActual ? 'En uso' : 'Usar' }}</button>
              <button
                type="button"
                class="gb-transcripcion-boton gb-transcripcion-boton-peligro"
                :disabled="tareaDe(m.id)?.estado === 'en_curso' || transcribiendo"
                @click="eliminar(m.id)"
              >Eliminar</button>
            </template>
            <template v-else>
              <button
                type="button"
                class="gb-transcripcion-boton gb-transcripcion-boton-principal"
                :disabled="tareaDe(m.id)?.estado === 'en_curso'"
                @click="instalar(m.id)"
              >{{ tareaDe(m.id)?.estado === 'en_curso' ? 'Instalando…' : tareaDe(m.id)?.estado === 'error' ? 'Reintentar' : 'Instalar' }}</button>
            </template>
          </div>
        </li>
      </ul>
    </section>

    <div class="gb-transcripcion-cuerpo">
      <div
        class="gb-transcripcion-audio"
        :class="{ 'gb-transcripcion-arrastrando': arrastrando }"
        @dragover.prevent="arrastrando = true"
        @dragleave="arrastrando = false"
        @drop.prevent="alSoltar"
      >
        <template v-if="audio">
          <p class="gb-transcripcion-archivo">
            <strong>{{ audio.nombre }}</strong> · {{ formatearDuracion(audio.duracion) }}
          </p>
          <audio class="gb-transcripcion-reproductor" :src="audio.url" controls />
          <div class="gb-transcripcion-acciones">
            <button
              type="button"
              class="gb-transcripcion-boton gb-transcripcion-boton-principal"
              :disabled="transcribiendo || !modeloActual"
              @click="transcribir"
            >{{ transcribiendo ? 'Transcribiendo…' : 'Transcribir' }}</button>
            <button type="button" class="gb-transcripcion-boton" :disabled="transcribiendo || grabando" @click="limpiarAudio">Quitar</button>
          </div>
          <p v-if="!modeloActual" class="gb-transcripcion-meta">Instalá y elegí un modelo para transcribir.</p>
        </template>
        <p v-else class="gb-transcripcion-vacio">Arrastrá un audio acá, elegilo con el botón o grabá desde el micrófono.</p>
        <div v-if="procesandoAudio" class="gb-transcripcion-capa" role="status">Preparando audio…</div>
        <div v-if="transcribiendo" class="gb-transcripcion-capa" role="status">Transcribiendo…</div>
        <div v-if="grabando" class="gb-transcripcion-capa gb-transcripcion-capa-grabando" role="status">Grabando… {{ tiempoGrabacion }}</div>
      </div>

      <div class="gb-transcripcion-resultado">
        <div class="gb-transcripcion-encabezado">
          <strong>Texto transcripto</strong>
          <button type="button" class="gb-transcripcion-boton" :disabled="!resultado?.texto" @click="copiar">{{ copiado ? 'Copiado' : 'Copiar' }}</button>
        </div>
        <pre v-if="resultado?.texto" class="gb-transcripcion-texto">{{ resultado.texto }}</pre>
        <p v-else class="gb-transcripcion-vacio">{{ resultado ? 'El modelo no devolvió texto.' : 'Todavía no hay resultados.' }}</p>
        <p v-if="resultado" class="gb-transcripcion-meta">{{ textoResultado }}</p>
      </div>
    </div>
  </div>
</template>

<style>
.gb-transcripcion { display: flex; flex-direction: column; gap: 12px; height: 100%; min-height: 0; font: 14px/1.4 system-ui, sans-serif; color: #1f2933; }
.gb-transcripcion-barra { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; }
.gb-transcripcion-campo { display: inline-flex; align-items: center; gap: 6px; }
.gb-transcripcion-boton { display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px; border: 1px solid #9aa5b1; border-radius: 4px; background: #fff; color: inherit; font: inherit; cursor: pointer; }
.gb-transcripcion-boton:disabled { opacity: .5; cursor: default; }
.gb-transcripcion-boton-principal { background: #1f6f43; border-color: #1f6f43; color: #fff; }
.gb-transcripcion-boton-peligro { border-color: #c0392b; color: #a5281b; }
.gb-transcripcion-boton-grabando { border-color: #c0392b; color: #a5281b; }
.gb-transcripcion-punto { width: 9px; height: 9px; border-radius: 50%; background: #c0392b; animation: gb-transcripcion-latido 1s infinite; }
.gb-transcripcion-reloj { font-variant-numeric: tabular-nums; color: #a5281b; font-weight: 600; }
.gb-transcripcion-error { margin: 0; padding: 8px 12px; border-radius: 4px; background: #fdecea; color: #8a1c13; }
.gb-transcripcion-error-inline { color: #8a1c13; font-size: 13px; }
.gb-transcripcion-modelos { display: flex; flex-direction: column; gap: 8px; padding: 12px; border: 1px solid #cbd2d9; border-radius: 4px; background: #fff; max-height: 42vh; overflow: auto; }
.gb-transcripcion-modelos-cabecera { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; }
.gb-transcripcion-modelos-cabecera .gb-transcripcion-boton { margin-left: auto; }
.gb-transcripcion-lista { display: flex; flex-direction: column; gap: 8px; margin: 0; padding: 0; list-style: none; }
.gb-transcripcion-modelo { display: flex; gap: 12px; align-items: flex-start; justify-content: space-between; padding: 8px 10px; border: 1px solid #e1e6eb; border-radius: 4px; }
.gb-transcripcion-modelo-activo { border-color: #1f6f43; background: #f2f8f4; }
.gb-transcripcion-modelo-info { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.gb-transcripcion-modelo-titulo { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.gb-transcripcion-modelo-desc { margin: 0; font-size: 13px; }
.gb-transcripcion-modelo-nota { margin: 0; color: #52606d; font-size: 12px; }
.gb-transcripcion-etiqueta { padding: 1px 6px; border-radius: 3px; background: #eef1f4; color: #3e4c59; font-size: 12px; white-space: nowrap; }
.gb-transcripcion-etiqueta-recomendado { background: #dff1e5; color: #1f6f43; font-weight: 600; }
.gb-transcripcion-etiqueta-instalado { background: #e3effb; color: #1b5e9b; font-weight: 600; }
.gb-transcripcion-modelo-acciones { display: flex; flex-wrap: wrap; gap: 6px; flex-shrink: 0; }
.gb-transcripcion-progreso { display: flex; align-items: center; gap: 8px; }
.gb-transcripcion-barra-progreso { position: relative; width: 180px; height: 8px; border-radius: 4px; background: #e1e6eb; overflow: hidden; }
.gb-transcripcion-barra-progreso > span { display: block; height: 100%; background: #1f6f43; transition: width .2s; }
.gb-transcripcion-barra-indeterminada { background: linear-gradient(90deg, #e1e6eb 0%, #1f6f43 50%, #e1e6eb 100%); background-size: 200% 100%; animation: gb-transcripcion-mover 1.2s linear infinite; }
.gb-transcripcion-cuerpo { display: grid; grid-template-columns: minmax(0, 1fr) minmax(280px, 1fr); gap: 12px; flex: 1; min-height: 0; }
.gb-transcripcion-audio { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; min-height: 240px; padding: 16px; overflow: hidden; border: 1px solid #cbd2d9; border-radius: 4px; background: #f5f7fa; }
.gb-transcripcion-arrastrando { outline: 2px dashed #1f6f43; outline-offset: -6px; }
.gb-transcripcion-archivo { margin: 0; text-align: center; overflow-wrap: anywhere; }
.gb-transcripcion-reproductor { width: 100%; max-width: 420px; }
.gb-transcripcion-acciones { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; }
.gb-transcripcion-vacio { margin: auto; padding: 24px; text-align: center; color: #52606d; }
.gb-transcripcion-capa { position: absolute; inset: auto 0 0; padding: 8px; background: rgb(31 41 51 / .85); color: #fff; text-align: center; }
.gb-transcripcion-capa-grabando { background: rgb(165 40 27 / .9); }
.gb-transcripcion-resultado { display: flex; flex-direction: column; gap: 8px; min-height: 0; padding: 12px; overflow: auto; border: 1px solid #cbd2d9; border-radius: 4px; background: #fff; }
.gb-transcripcion-encabezado { display: flex; align-items: center; justify-content: space-between; }
.gb-transcripcion-texto { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; font: 14px/1.5 ui-monospace, monospace; }
.gb-transcripcion-meta { margin: 0; color: #52606d; font-size: 13px; }
@keyframes gb-transcripcion-latido { 50% { opacity: .35; } }
@keyframes gb-transcripcion-mover { from { background-position: 200% 0; } to { background-position: -200% 0; } }
@media (max-width: 800px) {
  .gb-transcripcion-cuerpo { grid-template-columns: 1fr; }
  .gb-transcripcion-modelo { flex-direction: column; }
  .gb-transcripcion-modelo-acciones { width: 100%; }
}
</style>
