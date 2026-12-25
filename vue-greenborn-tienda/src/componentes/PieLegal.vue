<script setup>
import { useTienda } from '../core/contexto.js'
import { useInstalar } from '../pwa/oferta.js'

const { config, pwa } = useTienda()
const instalar = useInstalar()
</script>

<template>
  <footer class="border-top bg-body-tertiary py-4 mt-4">
    <div class="container small">
      <p v-if="config.textos && config.textos.pie" class="mb-2" style="white-space: pre-line">{{ config.textos.pie }}</p>
      <p class="mb-2">
        {{ config.marca.nombre }} · <a :href="`mailto:${config.marca.contacto.email}`">{{ config.marca.contacto.email }}</a>
      </p>
      <p v-if="pwa !== null && pwa.disponible.value" class="mb-2">
        <button type="button" class="btn btn-link btn-sm p-0" data-instalar-app @click="instalar">Instalar app</button>
      </p>
      <nav aria-label="Legales">
        <RouterLink :to="{ name: 'arrepentimiento' }" class="btn btn-outline-secondary btn-sm">Botón de arrepentimiento</RouterLink>
      </nav>
    </div>
  </footer>
</template>
