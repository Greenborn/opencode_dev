<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useTienda } from '../../core/contexto.js'
import { useCatalogoStore } from '../../stores/catalogo.js'
import EstadoCarga from '../../componentes/EstadoCarga.vue'
import GrillaProductos from '../../componentes/GrillaProductos.vue'
import FiltrosCatalogo from '../../componentes/catalogo/FiltrosCatalogo.vue'
import { ORDENES, aplanar, filtrosDeRuta, parametrosApi, rutaDeFiltros } from '../../componentes/catalogo/filtros.js'

const RUTAS = ['productos', 'categoria', 'buscar']
const route = useRoute()
const router = useRouter()
const { config, sso, documento } = useTienda()
const catalogo = useCatalogoStore()
const verFiltros = ref(false)
const filtros = ref(filtrosDeRuta(route))

const conPrecios = computed(() => config.venta.mostrarPrecios !== 'registrados' || sso.isAuthenticated.value)
const ordenes = computed(() => ORDENES.filter(([v]) =>
  (v !== 'relevancia' || filtros.value.q !== '') && (conPrecios.value || !v.startsWith('precio_'))))
const ordenActual = computed(() => {
  if (filtros.value.orden) return filtros.value.orden
  return filtros.value.q ? 'relevancia' : 'destacados'
})
const categoria = computed(() => aplanar(catalogo.categorias).find((x) => x.slug === filtros.value.categoria))
const titulo = computed(() => {
  if (filtros.value.categoria) return categoria.value ? categoria.value.nombre : 'Categoría'
  return filtros.value.q ? `Resultados para "${filtros.value.q}"` : 'Productos'
})
const paginas = computed(() => Math.max(1, Math.ceil(catalogo.resultado.total / catalogo.resultado.por_pagina)))

const buscar = () => catalogo.buscar(parametrosApi(filtros.value, conPrecios.value))

watch(() => [route.fullPath, sso.isAuthenticated.value], () => {
  // Al salir del listado el componente sigue montado un instante.
  if (!RUTAS.includes(route.name)) return
  filtros.value = filtrosDeRuta(route)
  buscar()
}, { immediate: true })

// El nombre de la categoría llega con el catálogo base.
watch([categoria, () => route.path, () => catalogo.categorias.length], () => {
  if (route.name !== 'categoria') return
  if (categoria.value) documento.nombrar(route.path, categoria.value.nombre)
  else if (catalogo.categorias.length > 0) documento.noEncontrada(route.path)
}, { immediate: true })

const cambiar = (nuevos) => router.push(rutaDeFiltros(nuevos))
const ordenar = (orden) => cambiar({ ...filtros.value, orden, pagina: 1 })
const irAPagina = (pagina) => cambiar({ ...filtros.value, pagina })

// Sin las listas de filtros el listado sigue funcionando.
catalogo.cargarBase().catch((error) => console.error('[tienda] no se pudieron cargar los filtros:', error))
</script>

<template>
  <div>
    <h1 class="h4 text-break">{{ titulo }}</h1>
    <div class="row g-3">
      <aside class="col-12 col-lg-3" aria-label="Filtros">
        <button type="button" class="btn btn-outline-secondary btn-sm d-lg-none" aria-controls="tienda-filtros"
          :aria-expanded="verFiltros" @click="verFiltros = !verFiltros">{{ verFiltros ? 'Ocultar filtros' : 'Filtros' }}</button>
        <div id="tienda-filtros" class="d-lg-block mt-2 mt-lg-0" :class="{ 'd-none': !verFiltros }">
          <FiltrosCatalogo :filtros="filtros" @cambiar="cambiar" />
        </div>
      </aside>
      <section class="col-12 col-lg-9" aria-label="Productos">
        <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
          <span class="small text-body-secondary" role="status">
            {{ catalogo.cargando ? 'Buscando…' : `${catalogo.resultado.total} productos` }}
          </span>
          <label class="d-flex align-items-center gap-2 small">
            Ordenar
            <select class="form-select form-select-sm w-auto" data-orden :value="ordenActual" @change="ordenar($event.target.value)">
              <option v-for="[valor, nombre] in ordenes" :key="valor" :value="valor">{{ nombre }}</option>
            </select>
          </label>
        </div>
        <EstadoCarga :error="catalogo.cargando ? null : catalogo.error" @reintentar="buscar">
          <p v-if="!catalogo.cargando && catalogo.resultado.items.length === 0" class="text-body-secondary">No encontramos productos con esos filtros.</p>
          <GrillaProductos v-else :productos="catalogo.resultado.items" :cargando="catalogo.cargando"
            :esperados="catalogo.resultado.por_pagina" :nivel="2" prioritaria con-filtros />
          <nav v-if="paginas > 1 || filtros.pagina > 1" class="d-flex justify-content-center align-items-center gap-3 mt-3"
            aria-label="Paginación">
            <button type="button" class="btn btn-outline-secondary btn-sm" data-pagina="anterior" :disabled="filtros.pagina <= 1"
              @click="irAPagina(filtros.pagina - 1)">Anterior</button>
            <span class="small">Página {{ filtros.pagina }} de {{ paginas }}</span>
            <button type="button" class="btn btn-outline-secondary btn-sm" data-pagina="siguiente" :disabled="filtros.pagina >= paginas"
              @click="irAPagina(filtros.pagina + 1)">Siguiente</button>
          </nav>
        </EstadoCarga>
      </section>
    </div>
  </div>
</template>
