<template>
  <form id="rc-form" class="rc-form" @submit.prevent="enviar">
    <label class="rc-label" for="rc-notas">Notas <span class="rc-req">*</span></label>
    <textarea id="rc-notas" v-model="form.notas" class="rc-input" rows="5" maxlength="5000" required></textarea>

    <label class="rc-label">Captura de pantalla <span class="rc-muted">(opcional)</span></label>
    <div class="rc-captura">
      <GbImageEditor
        v-if="editando"
        :src="form.captura_pantalla"
        @guardar="aplicarEdicion"
        @cancelar="editando = false"
      />
      <template v-else>
        <img v-if="form.captura_pantalla" :src="form.captura_pantalla" class="rc-captura-preview" alt="Captura de pantalla" />
        <div class="rc-captura-acciones">
          <button v-if="puedeCapturar" type="button" class="rc-btn rc-btn-secundario" :disabled="capturando" @click="tomarCaptura">
            {{ capturando ? 'Capturando…' : form.captura_pantalla ? 'Tomar otra captura' : 'Tomar captura' }}
          </button>
          <button v-else type="button" class="rc-btn rc-btn-secundario" @click="abrirSelectorImagen">
            {{ form.captura_pantalla ? 'Subir otra imagen' : 'Subir imagen' }}
          </button>
          <input ref="selectorImagen" type="file" accept="image/*" style="display: none" @change="subirImagen" />
          <button v-if="form.captura_pantalla" type="button" class="rc-btn rc-btn-secundario" @click="editando = true">
            Editar captura
          </button>
          <button v-if="form.captura_pantalla" type="button" class="rc-btn rc-btn-secundario" @click="form.captura_pantalla = ''">
            Quitar
          </button>
        </div>
      </template>
      <div v-if="errorCaptura" class="rc-error" role="alert">{{ errorCaptura }}</div>
    </div>

    <div class="rc-info">
      <div class="rc-info-titulo"><strong>Detalles del elemento</strong></div>
      <div><strong>Elemento:</strong> <code>{{ info.tag }}</code></div>
      <div v-if="info.texto"><strong>Texto:</strong> {{ info.texto }}</div>
      <div v-if="info.id_elemento"><strong>ID:</strong> <code>{{ info.id_elemento }}</code></div>
      <div v-if="info.clases_elemento"><strong>Clase:</strong> <code>{{ info.clases_elemento }}</code></div>
      <div v-if="Object.keys(info.atributos_data || {}).length"><strong>Atributos data:</strong>
        <ul class="rc-atributos">
          <li v-for="(valor, nombre) in info.atributos_data" :key="nombre"><code>{{ nombre }}="{{ valor }}"</code></li>
        </ul>
      </div>
      <div class="rc-muted"><code>{{ info.selector }}</code></div>
    </div>

    <div v-if="estado.error" class="rc-error" role="alert">{{ estado.error }}</div>
  </form>
</template>

<script setup>
import { reactive, ref } from 'vue'
import { useModal } from '@greenborn/vue-greenborn-modal-manager'
import { GbImageEditor } from '@greenborn/vue-greenborn-image-editor'
import { enviarReporte } from '../utils/reporteApi.js'

const props = defineProps({
  parametros: { type: Object, required: true },
})

const { mostrar_alerta, ocultar_modal } = useModal()

const info = props.parametros.info
const estado = props.parametros.estado

const form = reactive({
  slug_proyecto: props.parametros.slugProyecto ?? '',
  localizacion_componente: info.localizacion,
  url: info.url,
  version: props.parametros.version ?? '',
  notas: '',
  captura_pantalla: '',
})

const capturando = ref(false)
const errorCaptura = ref('')
// Editor de la captura (pincel, figuras, texto). Lo que se envía al SGI es la imagen editada.
const editando = ref(false)

// Cada edición del editor llega acá y se guarda de inmediato en la captura que se envía.
function aplicarEdicion(dataUrl) {
  form.captura_pantalla = dataUrl
}

// Toma una captura de la pantalla/pestaña vía getDisplayMedia (sin dependencias nuevas).
// Oculta el stack de modales (gmm-stack, de vue-greenborn-modal-manager) mientras el usuario
// elige qué compartir, así la captura resultante no incluye este propio modal.
async function tomarCaptura() {
  errorCaptura.value = ''
  capturando.value = true
  const stack = document.querySelector('.gmm-stack')
  const visibilidadPrevia = stack?.style.visibility ?? ''
  if (stack) stack.style.visibility = 'hidden'

  let stream = null
  try {
    stream = await navigator.mediaDevices.getDisplayMedia({ video: true })
    const video = document.createElement('video')
    video.srcObject = stream
    await video.play()
    await new Promise((resolve) => {
      if (video.readyState >= 2) return resolve()
      video.onloadeddata = () => resolve()
    })

    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    canvas.getContext('2d').drawImage(video, 0, 0)
    // webp pesa bastante menos que png para este tipo de imagen; si el navegador no lo
    // soporta, toDataURL ignora el mime pedido y devuelve png igual (fallback automático).
    form.captura_pantalla = canvas.toDataURL('image/webp', 0.85)
  } catch (err) {
    if (err?.name !== 'NotAllowedError') {
      console.log('[reporte-contextual] Error al tomar la captura:', err)
      errorCaptura.value = 'No se pudo tomar la captura de pantalla.'
    }
  } finally {
    stream?.getTracks().forEach((track) => track.stop())
    if (stack) stack.style.visibility = visibilidadPrevia
    capturando.value = false
  }
}

// Sin getDisplayMedia (p. ej. Chrome en Android, también en PWA) no hay captura de pantalla
// permitida para páginas web: se ofrece subir una imagen desde el sistema. Queda en el mismo
// editor que una captura, así que se puede editar igual.
const puedeCapturar = typeof navigator !== 'undefined' && typeof navigator.mediaDevices?.getDisplayMedia === 'function'
const selectorImagen = ref(null)
const DIMENSION_MAXIMA_IMAGEN = 1600

function abrirSelectorImagen() {
  errorCaptura.value = ''
  selectorImagen.value?.click()
}

async function subirImagen(event) {
  const input = event.target
  const archivo = input.files?.[0]
  input.value = ''
  if (!archivo) return
  if (!archivo.type.startsWith('image/')) {
    errorCaptura.value = 'El archivo seleccionado no es una imagen.'
    return
  }
  errorCaptura.value = ''
  try {
    form.captura_pantalla = await imagenADataUrl(archivo)
  } catch (err) {
    console.log('[reporte-contextual] Error al leer la imagen:', err)
    errorCaptura.value = 'No se pudo leer la imagen. Pruebe con otro formato (jpg o png).'
  }
}

// Reduce la imagen para respetar el límite del backend (captura_pantalla ~2M caracteres).
async function imagenADataUrl(archivo) {
  const url = URL.createObjectURL(archivo)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const escala = Math.min(1, DIMENSION_MAXIMA_IMAGEN / Math.max(img.naturalWidth, img.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(img.naturalWidth * escala)
    canvas.height = Math.round(img.naturalHeight * escala)
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/webp', 0.85)
  } finally {
    URL.revokeObjectURL(url)
  }
}

async function enviar() {
  estado.error = ''
  estado.enviando = true
  try {
    const respuesta = await enviarReporte({
      apiBaseUrl: props.parametros.apiBaseUrl,
      payload: {
        tipo_proyecto: 'PROYECTO',
        slug_proyecto: form.slug_proyecto.trim(),
        captura_pantalla: form.captura_pantalla || null,
        localizacion_componente: form.localizacion_componente,
        url: form.url,
        version: form.version,
        notas: form.notas,
        navegador: info.navegador,
        ancho_viewport: info.ancho_viewport,
        alto_viewport: info.alto_viewport,
        es_movil: info.es_movil,
        id_elemento: info.id_elemento,
        clases_elemento: info.clases_elemento,
        atributos_data: info.atributos_data,
      },
    })
    if (!respuesta.status) {
      estado.error = respuesta.error
      return
    }
    ocultar_modal(props.parametros._modal_cod)
    mostrar_alerta('Reporte registrado. ¡Gracias!')
  } catch (err) {
    console.log('[reporte-contextual] Error al enviar el reporte:', err)
    estado.error = 'No se pudo enviar el reporte. Intente nuevamente.'
  } finally {
    estado.enviando = false
  }
}
</script>
