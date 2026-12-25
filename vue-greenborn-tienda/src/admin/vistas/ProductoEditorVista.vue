<script setup>
import { computed, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { useTienda } from '../../core/contexto.js'
import EstadoCarga from '../../componentes/EstadoCarga.vue'
import TabDatos from '../componentes/catalogo/producto/TabDatos.vue'
import TabVariantes from '../componentes/catalogo/producto/TabVariantes.vue'
import TabImagenes from '../componentes/catalogo/producto/TabImagenes.vue'
import TabPrecios from '../componentes/catalogo/producto/TabPrecios.vue'
import TabSeo from '../componentes/catalogo/producto/TabSeo.vue'
import { useListas } from '../componentes/catalogo/useListas.js'

const { http, sso } = useTienda()
const route = useRoute()
const { categorias, marcas } = useListas()

const producto = ref(null)
const atributos = ref([])
const cargando = ref(false)
const error = ref(null)

const pestanas = [
  { id: 'datos', titulo: 'Datos' },
  { id: 'variantes', titulo: 'Variantes' },
  { id: 'imagenes', titulo: 'Imágenes' },
  ...(sso.tienePermiso('tienda_precios.ver') ? [{ id: 'precios', titulo: 'Precios' }] : []),
  { id: 'seo', titulo: 'SEO' },
]
const activa = ref('datos')
const puedeEditar = computed(() => sso.tienePermiso('tienda_productos.editar'))

/** `inicial` muestra el indicador; al refrescar tras guardar se conservan las pestañas. */
async function cargar({ inicial = false } = {}) {
  if (inicial) cargando.value = true
  error.value = null
  try {
    if (sso.tienePermiso('tienda_atributos.listar')) atributos.value = await http.get('/admin/atributos/con-valores')
    producto.value = await http.get(`/admin/productos/${route.params.id}`)
  } catch (e) {
    console.error('[tienda] no se pudo cargar el producto:', e)
    error.value = e
  } finally {
    cargando.value = false
  }
}

watch(() => route.params.id, () => cargar({ inicial: true }), { immediate: true })
</script>

<template>
  <div class="container-fluid py-3">
    <RouterLink :to="{ name: 'admin-productos' }">Volver a productos</RouterLink>
    <EstadoCarga :cargando="cargando" :error="error" @reintentar="cargar({ inicial: true })">
      <template v-if="producto">
        <h1 class="h4 my-2">{{ producto.nombre }} <span class="badge text-bg-secondary">{{ producto.estado }}</span></h1>
        <ul class="nav nav-tabs mb-3" role="tablist">
          <li v-for="p in pestanas" :key="p.id" class="nav-item" role="presentation">
            <button :id="`tab-${p.id}`" type="button" role="tab" class="nav-link" :class="{ active: activa === p.id }"
              :aria-selected="activa === p.id" :aria-controls="`panel-${p.id}`" @click="activa = p.id">{{ p.titulo }}</button>
          </li>
        </ul>
        <div :id="`panel-${activa}`" role="tabpanel" :aria-labelledby="`tab-${activa}`">
          <TabDatos v-if="activa === 'datos'" :producto="producto" :categorias="categorias" :marcas="marcas"
            :atributos="atributos" :puede-editar="puedeEditar" @guardado="cargar()" />
          <TabVariantes v-else-if="activa === 'variantes'" :producto="producto" :atributos="atributos"
            :puede-editar="puedeEditar" @guardado="cargar()" />
          <TabImagenes v-else-if="activa === 'imagenes'" :producto="producto" :puede-editar="puedeEditar" @guardado="cargar()" />
          <TabPrecios v-else-if="activa === 'precios'" :producto="producto" @guardado="cargar()" />
          <TabSeo v-else :producto="producto" :puede-editar="puedeEditar" @guardado="cargar()" />
        </div>
      </template>
    </EstadoCarga>
  </div>
</template>
