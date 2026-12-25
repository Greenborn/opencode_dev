<script setup>
import { computed } from 'vue'

const props = defineProps({ error: { type: Object, default: null } })
const mensaje = computed(() => (props.error.name === 'ErrorApi' || props.error.name === 'ErrorFormulario'
  ? props.error.message
  : 'Ocurrió un error inesperado.'))
const campos = computed(() => {
  const errores = props.error.errores
  if (errores === null || typeof errores !== 'object' || Array.isArray(errores)) return []
  return Object.entries(errores)
})
</script>

<template>
  <div v-if="error" class="alert alert-danger" role="alert">
    <p class="mb-0">{{ mensaje }}</p>
    <ul v-if="campos.length" class="mb-0">
      <li v-for="[campo, texto] in campos" :key="campo">{{ campo }}: {{ texto }}</li>
    </ul>
  </div>
</template>
