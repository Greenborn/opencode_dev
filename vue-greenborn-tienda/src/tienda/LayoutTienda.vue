<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ModalContainer } from '@greenborn/vue-greenborn-modal-manager'
import '@greenborn/vue-greenborn-modal-manager/style.css'
import { useTienda } from '../core/contexto.js'
import { useDocumentoDeRutas } from '../core/documento.js'
import { useCarritoStore } from '../stores/carrito.js'
import { useCatalogoStore } from '../stores/catalogo.js'
import ImagenTienda from '../componentes/ImagenTienda.vue'
import BuscadorTienda from '../componentes/catalogo/BuscadorTienda.vue'
import MiniCarrito from '../componentes/compra/MiniCarrito.vue'
import PieLegal from '../componentes/PieLegal.vue'
import BotonWhatsapp from '../componentes/BotonWhatsapp.vue'
import AvisoCookies from '../componentes/AvisoCookies.vue'
import AvisoInstalacion from '../componentes/pwa/AvisoInstalacion.vue'
import AvisoActualizacion from '../componentes/pwa/AvisoActualizacion.vue'
import AvisoSinConexion from '../componentes/pwa/AvisoSinConexion.vue'

const route = useRoute()
const router = useRouter()
const { config, sso, pwa } = useTienda()
const carrito = useCarritoStore()
useDocumentoDeRutas()
const catalogo = useCatalogoStore()
const menu = ref(false)
const conCarrito = computed(() => config.venta.modo !== 'catalogo')

watch(() => route.fullPath, () => { menu.value = false })
watch(() => sso.isAuthenticated.value, (autenticado) => {
  if (!autenticado && route.meta.requiereSesion) router.push({ name: 'ingresar', query: { volver: route.fullPath } })
})

onMounted(async () => {
  try {
    await sso.bootstrap()
    await Promise.all([catalogo.cargarBase(), conCarrito.value ? carrito.cargar() : null])
  } catch (error) {
    // La navegación sigue disponible; cada vista muestra su propio error.
    console.error('[tienda] no se pudieron cargar los datos iniciales:', error)
  }
})

async function salir() {
  try {
    await pwa?.anularPush()
    await sso.logout()
    carrito.olvidar()
  } catch (error) {
    console.error('[tienda] no se pudo cerrar la sesión:', error)
  }
  router.push({ name: 'inicio' })
}
</script>

<template>
  <div class="d-flex flex-column min-vh-100">
    <a href="#contenido" class="visually-hidden-focusable p-2">Saltar al contenido</a>
    <slot name="cabecera">
      <header class="border-bottom bg-body sticky-top">
        <div v-if="config.textos && config.textos.aviso" class="text-center small py-1 text-bg-primary">{{ config.textos.aviso }}</div>
        <div class="container py-2 d-flex flex-wrap align-items-center gap-2">
          <button type="button" class="btn btn-outline-secondary btn-sm" :aria-expanded="menu" aria-controls="tienda-menu"
            @click="menu = !menu">Menú</button>
          <RouterLink :to="{ name: 'inicio' }" class="fw-bold text-decoration-none me-auto d-flex align-items-center gap-2 text-break">
            <span v-if="config.marca.logoImagenId" style="width: 2.5rem">
              <ImagenTienda :imagen-id="config.marca.logoImagenId" alt="" :fraccion="0.1" />
            </span>
            {{ config.marca.nombre }}
          </RouterLink>
          <BuscadorTienda class="order-last order-md-0 flex-grow-1 tienda-buscador" />
          <RouterLink v-if="sso.isAuthenticated.value" :to="{ name: 'cuenta' }" class="btn btn-link btn-sm">Mi cuenta</RouterLink>
          <RouterLink v-else :to="{ name: 'ingresar' }" class="btn btn-link btn-sm">Ingresar</RouterLink>
          <button v-if="conCarrito" type="button" class="btn btn-primary btn-sm" @click="carrito.abierto = true">
            Carrito <span class="badge text-bg-light">{{ carrito.cantidadTotal }}</span>
          </button>
        </div>
        <nav v-if="menu" id="tienda-menu" class="container pb-2" aria-label="Categorías">
          <ul class="nav flex-column flex-md-row flex-wrap">
            <li class="nav-item"><RouterLink :to="{ name: 'productos' }" class="nav-link">Todos los productos</RouterLink></li>
            <li v-for="c in catalogo.categorias" :key="c.id" class="nav-item">
              <RouterLink :to="{ name: 'categoria', params: { slug: c.slug } }" class="nav-link">{{ c.nombre }}</RouterLink>
            </li>
            <li v-if="sso.isAuthenticated.value" class="nav-item">
              <button type="button" class="btn btn-link nav-link" @click="salir">Salir</button>
            </li>
          </ul>
        </nav>
      </header>
    </slot>
    <main id="contenido" class="container py-3 flex-grow-1">
      <RouterView />
    </main>
    <slot name="pie"><PieLegal /></slot>
    <MiniCarrito v-if="conCarrito" />
    <BotonWhatsapp />
    <!-- Apilados en un solo bloque para que los avisos no tapen el de cookies. -->
    <div class="position-sticky bottom-0" style="z-index: 1031">
      <AvisoSinConexion />
      <AvisoActualizacion />
      <AvisoInstalacion />
      <AvisoCookies />
    </div>
    <ModalContainer />
  </div>
</template>

<style>
@media (max-width: 767.98px) {
  .tienda-buscador { flex-basis: 100%; }
}
</style>
