<script setup>
// Privacidad, términos y derechos ARCO (3.23): el documento lo indica la ruta.
import { ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { GbMarkdownViewer } from '@greenborn/vue-greenborn-markdown-viewer'
import '@greenborn/vue-greenborn-markdown-viewer/style.css'
import { useTienda } from '../../core/contexto.js'
import { formatearFecha } from '../../core/formato.js'
import EstadoCarga from '../../componentes/EstadoCarga.vue'
import BotonArco from '../../componentes/BotonArco.vue'

const route = useRoute()
const { http, config, documento } = useTienda()
const legal = ref(null)
const cargando = ref(false)
const error = ref(null)
let ultima = 0

async function cargar() {
  const nombre = route.meta.documento
  if (nombre === undefined) return
  const pedido = ++ultima
  const ruta = route.path
  cargando.value = true
  error.value = null
  legal.value = null
  try {
    const data = await http.get(`/legal/${nombre}`)
    if (pedido !== ultima) return
    legal.value = data
    documento.nombrar(ruta, data.titulo)
  } catch (e) {
    console.error(`[tienda] no se pudo cargar el texto "${nombre}":`, e)
    if (pedido !== ultima) return
    error.value = e
  } finally {
    if (pedido === ultima) cargando.value = false
  }
}
watch(() => route.meta.documento, cargar, { immediate: true })
</script>

<template>
  <EstadoCarga :cargando="cargando" :error="error" @reintentar="cargar">
    <article v-if="legal" class="text-break">
      <h1 class="h4">{{ legal.titulo }}</h1>
      <p class="small text-body-secondary" data-version>
        Versión {{ legal.version }} · Última actualización: {{ formatearFecha(legal.actualizado_en, config.region, { dateStyle: 'long' }) }}
      </p>
      <p v-if="legal.borrador" class="alert alert-warning py-2" data-borrador>
        BORRADOR: este texto todavía no fue revisado por un asesor legal.
      </p>
      <GbMarkdownViewer :markdown="legal.contenido_md" />
      <p v-if="legal.documento === 'derechos-arco'" class="mt-3"><BotonArco /></p>
    </article>
  </EstadoCarga>
</template>
