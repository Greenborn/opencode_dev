<script setup>
import { onBeforeUnmount, ref, useId, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useCatalogoStore } from '../../stores/catalogo.js'
import ImagenTienda from '../ImagenTienda.vue'

const route = useRoute()
const router = useRouter()
const catalogo = useCatalogoStore()
const id = useId()
const texto = ref('')
const sugerencias = ref([])
const abierto = ref(false)
const activa = ref(-1)
let espera = null
let ultima = 0

function cerrar() {
  clearTimeout(espera)
  ultima += 1
  abierto.value = false
  activa.value = -1
}

watch(() => route.query.q, (q) => { texto.value = typeof q === 'string' ? q : '' }, { immediate: true })
watch(() => route.fullPath, cerrar)
onBeforeUnmount(cerrar)

function escribir() {
  cerrar()
  const q = texto.value.trim()
  if (q.length < 2) {
    sugerencias.value = []
    return
  }
  const pedido = ultima
  espera = setTimeout(async () => {
    try {
      const data = await catalogo.sugerencias(q)
      if (pedido !== ultima) return
      sugerencias.value = data
      abierto.value = data.length > 0
    } catch (error) {
      // Las sugerencias son una ayuda: el formulario de búsqueda sigue funcionando.
      console.error('[tienda] no se pudieron obtener sugerencias:', error)
      if (pedido === ultima) sugerencias.value = []
    }
  }, 250)
}

function ir(sugerencia) {
  cerrar()
  router.push({ name: 'producto', params: { slug: sugerencia.slug } })
}

function buscar() {
  cerrar()
  const q = texto.value.trim()
  router.push({ name: 'buscar', query: q ? { q } : {} })
}

function tecla(evento) {
  if (!abierto.value) return
  const total = sugerencias.value.length
  if (evento.key === 'ArrowDown') activa.value = (activa.value + 1) % total
  else if (evento.key === 'ArrowUp') activa.value = activa.value <= 0 ? total - 1 : activa.value - 1
  else if (evento.key === 'Escape') cerrar()
  else if (evento.key === 'Enter' && activa.value >= 0) ir(sugerencias.value[activa.value])
  else return
  evento.preventDefault()
}
</script>

<template>
  <form role="search" class="position-relative" @submit.prevent="buscar">
    <div class="input-group">
      <input v-model="texto" type="search" class="form-control" placeholder="Buscar productos" aria-label="Buscar productos"
        maxlength="100" autocomplete="off" role="combobox" aria-autocomplete="list" :aria-expanded="abierto"
        :aria-controls="`${id}-lista`" :aria-activedescendant="abierto && activa >= 0 ? `${id}-${activa}` : undefined"
        @input="escribir" @keydown="tecla" @blur="cerrar" />
      <button type="submit" class="btn btn-outline-primary">Buscar</button>
    </div>
    <ul v-show="abierto" :id="`${id}-lista`" class="list-group position-absolute w-100 shadow" style="z-index: 1050"
      role="listbox" aria-label="Sugerencias">
      <li v-for="(s, i) in sugerencias" :id="`${id}-${i}`" :key="s.slug" role="option" :aria-selected="i === activa"
        class="list-group-item list-group-item-action d-flex align-items-center gap-2" :class="{ active: i === activa }"
        style="cursor: pointer" @mousedown.prevent="ir(s)" @mouseenter="activa = i">
        <span style="width: 2.5rem" class="flex-shrink-0"><ImagenTienda :imagen-id="s.imagen_id" alt="" :fraccion="0.1" /></span>
        <span class="text-break">{{ s.nombre }}</span>
      </li>
    </ul>
  </form>
</template>
