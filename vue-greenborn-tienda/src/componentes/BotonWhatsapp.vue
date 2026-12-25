<script setup>
import { computed } from 'vue'
import { useTienda } from '../core/contexto.js'

const props = defineProps({ texto: { type: String, default: null } })
const { config } = useTienda()
const href = computed(() => {
  const numero = config.marca.contacto.whatsapp
  if (!numero) return null
  return `https://wa.me/${numero}${props.texto ? `?text=${encodeURIComponent(props.texto)}` : ''}`
})
</script>

<template>
  <a v-if="href" :href="href" target="_blank" rel="noopener noreferrer"
    class="btn btn-success rounded-pill position-fixed bottom-0 end-0 m-3 shadow" style="z-index: 1030">WhatsApp</a>
</template>
