<script setup>
import { ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { GbMarkdownViewer } from '@greenborn/vue-greenborn-markdown-viewer'
import '@greenborn/vue-greenborn-markdown-viewer/style.css'
import { useTienda } from '../../core/contexto.js'
import { useCatalogoStore } from '../../stores/catalogo.js'
import EstadoCarga from '../../componentes/EstadoCarga.vue'

const route = useRoute()
const { documento } = useTienda()
const catalogo = useCatalogoStore()
const pagina = ref(null)
const cargando = ref(false)
const error = ref(null)
let ultima = 0

async function cargar() {
  if (route.name !== 'pagina') return
  const slug = route.params.slug
  const pedido = ++ultima
  const ruta = route.path
  cargando.value = true
  error.value = null
  try {
    const data = await catalogo.pagina(slug)
    if (pedido !== ultima) return
    pagina.value = data
    documento.nombrar(ruta, data.titulo)
  } catch (e) {
    console.error(`[tienda] no se pudo cargar la página "${slug}":`, e)
    if (pedido !== ultima) return
    pagina.value = null
    error.value = e
    if (e.http === 404) documento.noEncontrada(ruta)
  } finally {
    if (pedido === ultima) cargando.value = false
  }
}
watch(() => route.params.slug, cargar, { immediate: true })
</script>

<template>
  <EstadoCarga :cargando="cargando" :error="error" @reintentar="cargar">
    <article v-if="pagina" class="text-break">
      <h1 class="h4">{{ pagina.titulo }}</h1>
      <GbMarkdownViewer :markdown="pagina.contenido_md" />
    </article>
  </EstadoCarga>
</template>
