<template>
  <button
    v-if="esMovil"
    type="button"
    class="rc-boton-movil"
    title="Reportar elemento"
    aria-label="Reportar elemento"
    @click="iniciarReporteMovil()"
  >
    <svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true" focusable="false">
      <ellipse cx="8" cy="9.5" rx="4" ry="4.8" fill="currentColor" />
      <circle cx="8" cy="3" r="2" fill="currentColor" />
      <path
        d="M4 6 L1.5 4.5 M4 9 H1 M4 12 L1.5 13.5 M12 6 L14.5 4.5 M12 9 H15 M12 12 L14.5 13.5"
        stroke="currentColor"
        stroke-width="1.3"
        stroke-linecap="round"
        fill="none"
      />
    </svg>
  </button>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import { esDispositivoMovil } from '../utils/infoElemento.js'
import { iniciarReporteMovil } from '../utils/modoMovil.js'

// Solo se muestra en móviles. El consumidor lo ubica en la topbar o en el menú.
const esMovil = ref(false)

onMounted(() => {
  esMovil.value = esDispositivoMovil()
})
</script>
