<script setup>
import { computed, inject, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { CLAVE_CONFIG } from './config.js'
import { elegirAncho, pixelesNecesarios, urlMiniatura } from './logica.js'
import { errorHttp } from './portero.js'
import { usePantalla } from './usePantalla.js'

const props = defineProps({
  /** Id de la imagen guardada, o el objeto que devuelve el backend (evita saltos de diseño). */
  imagen: { type: [String, Object], required: true },
  /** Texto alternativo. Vacío si la imagen es decorativa. */
  alt: { type: String, required: true },
  /** Porción del ancho de pantalla que ocupa la imagen (0 a 1). */
  fraccion: { type: Number, default: 1, validator: (valor) => valor > 0 && valor <= 1 },
  /** Ancho máximo, en píxeles CSS, con el que se muestra. */
  anchoMaximo: { type: Number, default: null, validator: (valor) => valor === null || valor > 0 },
  /** Relación de aspecto CSS, por ejemplo "16 / 9". Por defecto, la de la imagen. */
  proporcion: { type: String, default: null },
  ajuste: { type: String, default: 'cover', validator: (valor) => ['cover', 'contain'].includes(valor) },
  /** Carga inmediata, para imágenes visibles al abrir la página. */
  prioritaria: { type: Boolean, default: false },
})
const emit = defineEmits(['carga', 'error'])

const config = inject(CLAVE_CONFIG, null)
if (!config) throw new Error('[vue-greenborn-imagenes] Falta app.use(GbImagenes, { base })')

const pantalla = usePantalla()
const raiz = ref(null)
const montado = ref(false)
const visible = ref(props.prioritaria)
const estado = ref('cargando')
const src = shallowRef(null)

const datos = computed(() => (typeof props.imagen === 'string' ? { id: props.imagen } : props.imagen))
const id = computed(() => datos.value.id)

// Al achicar la ventana se conserva la miniatura mayor: ya está descargada.
const ancho = ref(0)
watch(
  [id, () => datos.value.anchos, () => pantalla.ancho, () => pantalla.densidad, () => props.fraccion, () => props.anchoMaximo],
  ([idNuevo], [idAnterior] = []) => {
    if (pantalla.ancho === 0) return
    const elegido = elegirAncho(
      datos.value.anchos ?? config.anchos,
      pixelesNecesarios({
        pantalla: pantalla.ancho,
        densidad: pantalla.densidad,
        fraccion: props.fraccion,
        anchoMaximo: props.anchoMaximo,
      })
    )
    ancho.value = idNuevo === idAnterior ? Math.max(ancho.value, elegido) : elegido
  },
  { immediate: true }
)

// Con accessToken reactivo, la imagen se vuelve a pedir al iniciar o cerrar sesión.
const token = computed(() => {
  if (!config.sso || datos.value.publica === true) return null
  return config.sso.accessToken ? config.sso.accessToken.value : config.sso.getToken()
})
const url = computed(() =>
  montado.value && visible.value && ancho.value > 0
    ? urlMiniatura({ base: config.base, id: id.value, ancho: ancho.value })
    : null
)

let urlLocal = null
let pedido = null

function liberar() {
  if (urlLocal) URL.revokeObjectURL(urlLocal)
  urlLocal = null
}

function fallar(error) {
  console.error(`[vue-greenborn-imagenes] No se pudo mostrar la imagen ${id.value}:`, error)
  estado.value = 'error'
  src.value = null
  liberar()
  emit('error', error)
}

// <img> no puede enviar cabeceras: las imágenes restringidas se piden con fetch.
async function pedirConSesion(destino, bearer) {
  const control = new AbortController()
  pedido = control
  try {
    const uniqueId = config.sso.getUniqueId?.()
    const completa = uniqueId ? `${destino}&unique_id=${encodeURIComponent(uniqueId)}` : destino
    const respuesta = await config.pedir(bearer, () =>
      fetch(completa, { headers: { Authorization: `Bearer ${bearer}` }, signal: control.signal })
    )
    if (!respuesta.ok) throw errorHttp(respuesta.status, `El servidor respondió ${respuesta.status}`)
    const contenido = await respuesta.blob()
    if (control.signal.aborted) return
    liberar()
    urlLocal = URL.createObjectURL(contenido)
    src.value = urlLocal
  } catch (error) {
    if (control.signal.aborted) {
      // Esperado: la imagen cambió o el componente se desmontó antes de terminar.
      console.debug('[vue-greenborn-imagenes] Pedido cancelado:', error.message)
      return
    }
    fallar(error)
  }
}

watch([url, token, id], ([destino, bearer, idNuevo], [, tokenAnterior, idAnterior] = []) => {
  pedido?.abort()
  pedido = null
  // Con otra imagen u otra sesión no puede quedar a la vista la anterior.
  if (idNuevo !== idAnterior || bearer !== tokenAnterior) {
    src.value = null
    liberar()
    estado.value = 'cargando'
  }
  if (!destino) return
  if (bearer) {
    pedirConSesion(destino, bearer)
  } else if (datos.value.publica === false) {
    fallar(errorHttp(401, 'La imagen no es pública y no hay una sesión iniciada'))
  } else {
    src.value = destino
  }
}, { immediate: true })

function alCargar() {
  estado.value = 'lista'
  emit('carga', { id: id.value, ancho: ancho.value })
}

let observador = null
onMounted(() => {
  montado.value = true
  if (visible.value) return
  observador = new IntersectionObserver(
    (entradas) => {
      if (!entradas.some((entrada) => entrada.isIntersecting)) return
      visible.value = true
      observador.disconnect()
    },
    { rootMargin: '300px' }
  )
  observador.observe(raiz.value)
})
onBeforeUnmount(() => {
  observador?.disconnect()
  pedido?.abort()
  liberar()
})

const estilo = computed(() => ({
  maxWidth: props.anchoMaximo === null ? undefined : `${props.anchoMaximo}px`,
  aspectRatio:
    props.proporcion ?? (datos.value.ancho && datos.value.alto ? `${datos.value.ancho} / ${datos.value.alto}` : undefined),
}))
</script>

<template>
  <span ref="raiz" class="gb-imagen" :class="`gb-imagen--${estado}`" :style="estilo" :aria-busy="estado === 'cargando'">
    <img
      v-if="src"
      class="gb-imagen__img"
      :src="src"
      :alt="alt"
      :style="{ objectFit: ajuste }"
      :fetchpriority="prioritaria ? 'high' : undefined"
      decoding="async"
      @load="alCargar"
      @error="fallar(new Error('No existe, no es accesible o no es una imagen'))"
    />
    <span v-if="estado === 'error'" class="gb-imagen__aviso">
      <slot name="error">{{ alt || 'Imagen no disponible' }}</slot>
    </span>
    <span v-else-if="estado === 'cargando' && $slots.cargando" class="gb-imagen__aviso">
      <slot name="cargando" />
    </span>
  </span>
</template>
