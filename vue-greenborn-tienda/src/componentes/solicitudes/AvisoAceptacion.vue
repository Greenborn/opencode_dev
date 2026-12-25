<script setup>
defineProps({ accion: { type: String, required: true } })
</script>

<template>
  <!-- En otra pestaña para no perder lo cargado en el formulario. -->
  <p class="small" data-aceptacion>
    {{ accion }} aceptás los
    <RouterLink to="/terminos-y-condiciones" target="_blank">términos y condiciones</RouterLink>
    y la <RouterLink to="/privacidad" target="_blank">política de privacidad</RouterLink>.
  </p>
</template>
