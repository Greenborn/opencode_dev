<script setup>
import { useSinConexion } from '../../pwa/ciclo.js'
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { GbMarkdownViewer } from '@greenborn/vue-greenborn-markdown-viewer'
import '@greenborn/vue-greenborn-markdown-viewer/style.css'
import { useTienda } from '../../core/contexto.js'
import { useAvisos } from '../../core/avisos.js'
import { cantidadInicial } from '../../core/formato.js'
import { useCatalogoStore } from '../../stores/catalogo.js'
import { useCarritoStore } from '../../stores/carrito.js'
import EstadoCarga from '../../componentes/EstadoCarga.vue'
import PrecioProducto from '../../componentes/PrecioProducto.vue'
import SelectorCantidad from '../../componentes/SelectorCantidad.vue'
import GaleriaProducto from '../../componentes/catalogo/GaleriaProducto.vue'
import SelectorVariante from '../../componentes/catalogo/SelectorVariante.vue'
import CotizadorEnvio from '../../componentes/catalogo/CotizadorEnvio.vue'

const sinConexion = useSinConexion()
const route = useRoute()
const { config, sso, documento } = useTienda()
const catalogo = useCatalogoStore()
const carrito = useCarritoStore()
const avisos = useAvisos()

const producto = ref(null)
const cargando = ref(false)
const error = ref(null)
const varianteId = ref(null)
const cantidad = ref(1)
const codigoPostal = ref('')
const agregando = ref(false)
let ultima = 0

async function cargar() {
  const slug = route.params.slug
  if (route.name !== 'producto') return
  const pedido = ++ultima
  const ruta = route.path
  cargando.value = true
  error.value = null
  try {
    const data = await catalogo.producto(slug)
    if (pedido !== ultima) return
    const inicial = data.variantes.find((v) => v.predeterminada && v.disponibilidad !== 'sin_stock')
      ?? data.variantes.find((v) => v.disponibilidad !== 'sin_stock')
      ?? data.variantes[0]
    producto.value = data
    varianteId.value = inicial.id
    cantidad.value = cantidadInicial(data)
    documento.nombrar(ruta, data.nombre)
  } catch (e) {
    console.error(`[tienda] no se pudo cargar el producto "${slug}":`, e)
    if (pedido !== ultima) return
    producto.value = null
    error.value = e
    if (e.http === 404) documento.noEncontrada(ruta)
  } finally {
    if (pedido === ultima) cargando.value = false
  }
}
watch(() => [route.params.slug, sso.isAuthenticated.value], cargar, { immediate: true })

const variante = computed(() => producto.value?.variantes.find((v) => v.id === varianteId.value))
const agotado = computed(() => variante.value?.disponibilidad === 'sin_stock')
const vendeEnLinea = computed(() => config.venta.modo !== 'catalogo' && producto.value?.modo_venta === 'online')
const puedeAgregar = computed(() => vendeEnLinea.value && Boolean(variante.value?.precio) && !agotado.value)
const conEnvios = computed(() => Object.values(config.envios).some(Boolean))
const consulta = computed(() => {
  const numero = config.marca.contacto.whatsapp
  if (!numero || !producto.value) return null
  const sku = variante.value ? ` (${variante.value.sku})` : ''
  return `https://wa.me/${numero}?text=${encodeURIComponent(`Hola, quiero consultar por ${producto.value.nombre}${sku}`)}`
})

async function agregar() {
  agregando.value = true
  try {
    await carrito.agregar(varianteId.value, cantidad.value)
    carrito.abierto = true
  } catch (e) {
    avisos.error(e, 'agregar al carrito')
  } finally {
    agregando.value = false
  }
}
</script>

<template>
  <EstadoCarga :cargando="cargando" :error="error" @reintentar="cargar">
    <article v-if="producto">
      <nav v-if="producto.migas.length" aria-label="Ruta">
        <ol class="breadcrumb small">
          <li v-for="c in producto.migas" :key="c.id" class="breadcrumb-item">
            <RouterLink :to="{ name: 'categoria', params: { slug: c.slug } }">{{ c.nombre }}</RouterLink>
          </li>
        </ol>
      </nav>
      <div class="row g-3 g-lg-4">
        <div class="col-12 col-md-6">
          <GaleriaProducto :key="producto.id" :imagenes="producto.imagenes" :variante-id="varianteId" :nombre="producto.nombre" />
        </div>
        <div class="col-12 col-md-6">
          <div v-if="producto.marca" class="small text-body-secondary">{{ producto.marca.nombre }}</div>
          <h1 class="h4 text-break">{{ producto.nombre }}</h1>
          <p v-if="variante" class="small text-body-secondary mb-2">Código: {{ variante.sku }}</p>
          <PrecioProducto :precio="variante ? variante.precio : null" variante="ficha" class="mb-3" />
          <SelectorVariante v-model="varianteId" :producto="producto" />
          <div role="status">
            <span v-if="agotado" class="badge text-bg-secondary mb-2">Sin stock</span>
            <span v-else-if="variante && variante.disponibilidad === 'ultimas_unidades'" class="badge text-bg-warning mb-2">Últimas unidades</span>
          </div>
          <div v-if="puedeAgregar" class="d-flex flex-wrap align-items-center gap-2 mb-3">
            <SelectorCantidad v-model="cantidad" :min="cantidadInicial(producto)"
              :max="producto.cantidad_maxima === null ? null : producto.cantidad_maxima" :paso="producto.multiplo" />
            <button type="button" class="btn btn-primary flex-grow-1" data-agregar :disabled="agregando || sinConexion" @click="agregar">
              Agregar al carrito
            </button>
          </div>
          <p v-if="puedeAgregar && (producto.cantidad_minima > 1 || producto.multiplo > 1)" class="small text-body-secondary">
            Compra mínima: {{ cantidadInicial(producto) }}<template v-if="producto.multiplo > 1">, de a {{ producto.multiplo }}</template>.
          </p>
          <a v-if="!vendeEnLinea && consulta" :href="consulta" target="_blank" rel="noopener noreferrer"
            class="btn btn-success mb-3">Consultar por WhatsApp</a>
          <p v-else-if="!vendeEnLinea && config.marca.contacto.email" class="small">
            Consultanos a <a :href="`mailto:${config.marca.contacto.email}`">{{ config.marca.contacto.email }}</a>.
          </p>
          <CotizadorEnvio v-if="puedeAgregar && conEnvios" v-model:codigo-postal="codigoPostal"
            :items="[{ variante_id: varianteId, cantidad }]" />
        </div>
      </div>
      <section v-if="producto.descripcion_md" class="mt-4 text-break">
        <h2 class="h5">Descripción</h2>
        <GbMarkdownViewer :markdown="producto.descripcion_md" />
      </section>
    </article>
  </EstadoCarga>
</template>
