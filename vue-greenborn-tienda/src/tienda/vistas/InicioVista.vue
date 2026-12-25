<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useTienda } from '../../core/contexto.js'
import { useCatalogoStore } from '../../stores/catalogo.js'
import EstadoCarga from '../../componentes/EstadoCarga.vue'
import ImagenTienda from '../../componentes/ImagenTienda.vue'
import GrillaProductos from '../../componentes/GrillaProductos.vue'

const { config, sso } = useTienda()
const catalogo = useCatalogoStore()
const conPrecios = computed(() => config.venta.mostrarPrecios !== 'registrados' || sso.isAuthenticated.value)
const banners = ref([])
const bloque = (titulo, parametros) => reactive({ titulo, parametros, items: [], cargando: false, error: null })
const destacados = bloque('Destacados', { destacado: true })
const ofertas = bloque('Ofertas', { oferta: true })

async function cargarBloque(b) {
  b.cargando = true
  b.error = null
  try {
    b.items = (await catalogo.listar({ ...b.parametros, por_pagina: 8 })).items
  } catch (error) {
    console.error(`[tienda] no se pudo cargar "${b.titulo}":`, error)
    b.error = error
  } finally {
    b.cargando = false
  }
}

async function cargarBanners() {
  if (!config.modulos.banners) return
  try {
    banners.value = await catalogo.banners()
  } catch (error) {
    // Los banners son decorativos: el inicio se muestra sin ellos.
    console.error('[tienda] no se pudieron cargar los banners:', error)
  }
}

/** Solo rutas internas o enlaces http(s); cualquier otro esquema se descarta. */
function destino(enlace) {
  if (typeof enlace !== 'string') return null
  if (enlace.startsWith('/') && !enlace.startsWith('//')) return { interno: enlace }
  return /^https?:\/\//i.test(enlace) ? { externo: enlace } : null
}

const bloques = computed(() => (conPrecios.value ? [destacados, ofertas] : [destacados]))
const primero = computed(() => bloques.value.find((b) => b.cargando || b.error || b.items.length))
const sinNada = computed(() => bloques.value.every((b) => !b.cargando && !b.error && b.items.length === 0))

cargarBanners()
// Los precios dependen de la sesión.
watch(() => sso.isAuthenticated.value, () => bloques.value.forEach(cargarBloque), { immediate: true })
</script>

<template>
  <div>
    <h1 class="visually-hidden">{{ config.marca.nombre }}</h1>
    <p v-if="config.textos && config.textos.inicio" class="lead text-break" style="white-space: pre-line">{{ config.textos.inicio }}</p>

    <section v-if="banners.length" class="row g-3 mb-4" aria-label="Novedades">
      <div v-for="(b, i) in banners" :key="b.id" :class="i === 0 ? 'col-12' : 'col-12 col-md-6'">
        <component :is="destino(b.enlace) ? (destino(b.enlace).interno ? 'RouterLink' : 'a') : 'div'"
          v-bind="destino(b.enlace) ? (destino(b.enlace).interno ? { to: destino(b.enlace).interno } : { href: destino(b.enlace).externo, target: '_blank', rel: 'noopener noreferrer' }) : {}"
          class="d-block position-relative rounded overflow-hidden text-decoration-none">
          <div :class="{ 'd-none d-md-block': b.imagen_movil_id }">
            <ImagenTienda :imagen-id="b.imagen_id" :alt="b.titulo" proporcion="16 / 6" :fraccion="i === 0 ? 1 : 0.5" />
          </div>
          <div v-if="b.imagen_movil_id" class="d-md-none">
            <ImagenTienda :imagen-id="b.imagen_movil_id" :alt="b.titulo" proporcion="4 / 3" :fraccion="1" />
          </div>
          <span class="d-block p-2 fw-semibold text-body text-break">{{ b.titulo }}</span>
        </component>
      </div>
    </section>

    <template v-for="b in bloques" :key="b.titulo">
      <section v-if="b.cargando || b.error || b.items.length" class="mb-4" :data-bloque="b.titulo">
        <h2 class="h5">{{ b.titulo }}</h2>
        <EstadoCarga :error="b.error" @reintentar="cargarBloque(b)">
          <GrillaProductos :productos="b.items" :cargando="b.cargando" :esperados="8" :prioritaria="b === primero" />
        </EstadoCarga>
      </section>
    </template>

    <p v-if="sinNada" class="text-body-secondary">Todavía no hay productos destacados.</p>
    <p class="text-center">
      <RouterLink :to="{ name: 'productos' }" class="btn btn-outline-primary">Ver todos los productos</RouterLink>
    </p>
  </div>
</template>
