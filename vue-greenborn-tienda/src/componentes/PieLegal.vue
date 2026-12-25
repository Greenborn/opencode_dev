<script setup>
import { useTienda } from '../core/contexto.js'
import { useInstalar } from '../pwa/oferta.js'
import BotonArco from './BotonArco.vue'
import BotonArrepentimiento from './BotonArrepentimiento.vue'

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
        <div class="d-flex flex-wrap gap-2 mb-2">
          <BotonArrepentimiento />
          <BotonArco />
        </div>
        <ul class="list-inline mb-0">
          <li class="list-inline-item"><RouterLink to="/privacidad">Política de privacidad</RouterLink></li>
          <li class="list-inline-item"><RouterLink to="/terminos-y-condiciones">Términos y condiciones</RouterLink></li>
          <li class="list-inline-item"><RouterLink to="/derechos-arco">Derechos ARCO</RouterLink></li>
          <!-- Página estática del servidor, no una ruta de la aplicación. -->
          <li class="list-inline-item"><a href="/terminos-de-uso-de-datos">Términos de uso de los datos</a></li>
        </ul>
      </nav>
    </div>
  </footer>
</template>
