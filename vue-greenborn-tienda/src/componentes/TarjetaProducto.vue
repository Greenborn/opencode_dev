<script setup>
import { useSinConexion } from '../pwa/ciclo.js'
import { computed, onBeforeUnmount, ref } from 'vue'
import { useTienda } from '../core/contexto.js'
import { useAvisos } from '../core/avisos.js'
import { cantidadInicial } from '../core/formato.js'
import { useCarritoStore } from '../stores/carrito.js'
import ImagenTienda from './ImagenTienda.vue'
import PrecioProducto from './PrecioProducto.vue'

const sinConexion = useSinConexion()
const props = defineProps({
  /** Item de GET /productos. */
  producto: { type: Object, required: true },
  /** La imagen se carga de inmediato (visible al abrir la página). */
  prioritaria: { type: Boolean, default: false },
  /** Porción del ancho de pantalla que ocupa la imagen (0 a 1). */
  fraccion: { type: Number, default: 0.5 },
  /** Nivel del encabezado con el nombre. */
  nivel: { type: Number, default: 3, validator: (v) => v === 2 || v === 3 },
})
const { config } = useTienda()
const carrito = useCarritoStore()
const avisos = useAvisos()
const agregando = ref(false)
const agregado = ref(false)
let temporizador = null

const agotado = computed(() => props.producto.disponibilidad === 'sin_stock')
const consulta = computed(() => config.venta.modo === 'catalogo' || props.producto.modo_venta !== 'online')
const compraDirecta = computed(() =>
  !consulta.value && Boolean(props.producto.variante_id) && Boolean(props.producto.precio) && !agotado.value)
const textoEnlace = computed(() => {
  if (consulta.value) return 'Consultar'
  if (!agotado.value && !props.producto.variante_id) return 'Elegir opciones'
  return 'Ver detalle'
})
const promocion = computed(() => props.producto.precio?.promocion_nombre)
const enlace = computed(() => ({ name: 'producto', params: { slug: props.producto.slug } }))

/** En móvil el carrito lateral taparía el listado. */
const esMovil = () => typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 767.98px)').matches

async function agregar() {
  if (agregando.value) return
  agregando.value = true
  clearTimeout(temporizador)
  agregado.value = false
  try {
    await carrito.agregar(props.producto.variante_id, cantidadInicial(props.producto))
    agregado.value = true
    temporizador = setTimeout(() => { agregado.value = false }, 2000)
    if (!esMovil()) carrito.abierto = true
  } catch (error) {
    avisos.error(error, 'agregar al carrito')
  } finally {
    agregando.value = false
  }
}
onBeforeUnmount(() => clearTimeout(temporizador))
</script>

<template>
  <article class="card h-100 tienda-tarjeta">
    <div class="tienda-tarjeta__imagen card-img-top">
      <div aria-hidden="true" :class="{ 'tienda-tarjeta__atenuada': agotado }">
        <slot name="imagen" :producto="producto">
          <ImagenTienda :imagen-id="producto.imagen_id" :alt="producto.nombre" :fraccion="fraccion"
            :prioritaria="prioritaria" ajuste="contain" />
        </slot>
      </div>
      <span v-if="agotado" class="badge text-bg-secondary tienda-tarjeta__etiqueta" data-etiqueta>Sin stock</span>
      <span v-else-if="promocion" class="badge text-bg-success tienda-tarjeta__etiqueta" data-etiqueta>{{ promocion }}</span>
    </div>
    <div class="card-body d-flex flex-column p-2 p-sm-3">
      <div class="tienda-tarjeta__marca text-body-secondary">{{ producto.marca?.nombre }}</div>
      <component :is="`h${nivel}`" class="tienda-tarjeta__nombre">
        <RouterLink :to="enlace" class="stretched-link tienda-tarjeta__enlace text-reset text-decoration-none">{{ producto.nombre }}</RouterLink>
      </component>
      <PrecioProducto :precio="producto.precio" :desde="producto.precio_desde" variante="tarjeta" class="mb-2" />
      <div v-if="producto.disponibilidad === 'ultimas_unidades'" class="tienda-tarjeta__dato fw-semibold mb-2">Últimas unidades</div>
      <div class="mt-auto">
        <div v-if="$slots.pie" class="tienda-tarjeta__pie">
          <slot name="pie" :producto="producto" />
        </div>
        <template v-else-if="compraDirecta">
          <button type="button" class="btn btn-primary w-100 tienda-tarjeta__accion"
            :aria-label="`Agregar ${producto.nombre} al carrito`" :aria-disabled="agregando" :disabled="sinConexion" @click="agregar">
            {{ agregado ? 'Agregado' : 'Agregar' }}
          </button>
          <span class="visually-hidden" role="status">{{ agregado ? `${producto.nombre} agregado al carrito` : '' }}</span>
        </template>
        <!-- Sin control propio: el toque cae en el enlace extendido del nombre. -->
        <span v-else class="btn btn-outline-primary w-100 tienda-tarjeta__ir">{{ textoEnlace }}</span>
      </div>
    </div>
  </article>
</template>
