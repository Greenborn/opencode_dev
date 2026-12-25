<script setup>
defineProps({
  cargando: { type: Boolean, default: false },
  /** Error capturado (ya registrado por quien lo capturó) o `null`. */
  error: { type: Object, default: null },
})
defineEmits(['reintentar'])
</script>

<template>
  <div v-if="cargando" class="text-center py-5" role="status">
    <div class="spinner-border text-primary" aria-hidden="true"></div>
    <span class="visually-hidden">Cargando</span>
  </div>
  <div v-else-if="error" class="alert alert-danger" role="alert">
    <p class="mb-2">{{ error.name === 'ErrorApi' ? error.message : 'Ocurrió un error inesperado.' }}</p>
    <button type="button" class="btn btn-sm btn-outline-danger" @click="$emit('reintentar')">Reintentar</button>
  </div>
  <slot v-else />
</template>
