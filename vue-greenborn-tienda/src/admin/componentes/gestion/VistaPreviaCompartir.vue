<script setup>
/** Cómo se ve la tienda al compartir su enlace; misma cadena de textos que el generador del back. */
import { computed } from 'vue'
import { useTienda } from '../../../core/contexto.js'
import ImagenTienda from '../../../componentes/ImagenTienda.vue'

const props = defineProps({ valores: { type: Object, required: true } })
const { config } = useTienda()

const primero = (...candidatos) => candidatos.find((c) => typeof c === 'string' && c.trim() !== '')
const nombre = computed(() => primero(props.valores['marca.nombre'], config.marca.nombre))
const titulo = computed(() => primero(props.valores['seo.titulo'], nombre.value))
const descripcion = computed(() => {
  const texto = primero(props.valores['seo.descripcion'], props.valores['textos.inicio'], `Tienda en línea de ${nombre.value}`)
  return texto.length > 160 ? `${texto.slice(0, 159)}…` : texto
})
const imagen = computed(() => {
  const id = primero(props.valores['seo.imagenId'])
  return id === undefined ? null : id
})
const dominio = computed(() => (typeof config.marca.urlPublica === 'string'
  ? config.marca.urlPublica.replace(/^https?:\/\//, '').replace(/\/.*$/, '')
  : ''))
</script>

<template>
  <figure class="mb-3" aria-label="Vista previa al compartir" style="max-width: 24rem" data-vista-previa>
    <figcaption class="form-label">Vista previa al compartir</figcaption>
    <p v-if="imagen === null" class="alert alert-warning py-2 small" data-imagen-neutra>
      Sin imagen principal se comparte una imagen neutra.
    </p>
    <div class="border rounded overflow-hidden">
      <div class="bg-white">
        <ImagenTienda :imagen-id="imagen" alt="Imagen para compartir" proporcion="1200 / 630" ajuste="contain" />
      </div>
      <div class="p-2 bg-body-tertiary text-break">
        <div class="small text-body-secondary">{{ dominio }}</div>
        <div class="fw-bold">{{ titulo }}</div>
        <div class="small">{{ descripcion }}</div>
      </div>
    </div>
  </figure>
</template>
