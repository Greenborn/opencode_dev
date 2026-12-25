<script setup>
import { computed, onMounted, ref } from 'vue'
import { useTienda } from '../../core/contexto.js'
import { useCarritoStore } from '../../stores/carrito.js'
import EstadoCarga from '../../componentes/EstadoCarga.vue'
import LineaCarrito from '../../componentes/compra/LineaCarrito.vue'
import ResumenCompra from '../../componentes/compra/ResumenCompra.vue'

const { config } = useTienda()
const carrito = useCarritoStore()
const cargando = ref(true)
const error = ref(null)
const codigo = ref('')
const errorCupon = ref('')
const aplicando = ref(false)
const bloqueado = computed(() => carrito.items.some((i) => i.disponible === false))
const avisos = computed(() => [...new Set(carrito.avisos.map((a) => a.mensaje))])

async function cargar() {
  cargando.value = true
  error.value = null
  try {
    await carrito.cargar()
  } catch (e) {
    console.error('[tienda] no se pudo cargar el carrito:', e)
    error.value = e
  } finally {
    cargando.value = false
  }
}
onMounted(cargar)

async function cupon(accion) {
  errorCupon.value = ''
  aplicando.value = true
  try {
    await accion()
    codigo.value = ''
  } catch (e) {
    console.error('[tienda] no se pudo cambiar el cupón:', e)
    errorCupon.value = e.name === 'ErrorApi' ? e.message : 'Ocurrió un error inesperado. Probá de nuevo.'
  } finally {
    aplicando.value = false
  }
}
function aplicar() {
  const valor = codigo.value.trim()
  if (valor === '') errorCupon.value = 'Ingresá el código del cupón.'
  else cupon(() => carrito.ponerCupon(valor))
}
</script>

<template>
  <div>
    <h1 class="h4">Carrito</h1>
    <EstadoCarga :cargando="cargando" :error="error" @reintentar="cargar">
      <template v-if="carrito.items.length === 0">
        <p>El carrito está vacío.</p>
        <RouterLink :to="{ name: 'productos' }" class="btn btn-primary">Ver productos</RouterLink>
      </template>
      <div v-else class="row g-3">
        <div class="col-12 col-lg-8">
          <div v-if="avisos.length" class="alert alert-warning" role="status">
            <div v-for="a in avisos" :key="a">{{ a }}</div>
          </div>
          <ul class="list-group list-group-flush">
            <LineaCarrito v-for="item in carrito.items" :key="item.id" :item="item" />
          </ul>
        </div>
        <div class="col-12 col-lg-4">
          <form v-if="config.modulos.cupones" class="mb-3" data-cupon @submit.prevent="aplicar">
            <label for="cupon" class="form-label">Cupón de descuento</label>
            <div v-if="carrito.carrito.cupon_codigo" class="d-flex flex-wrap gap-2 align-items-center">
              <span class="badge text-bg-success">{{ carrito.carrito.cupon_codigo }}</span>
              <button id="cupon" type="button" class="btn btn-link btn-sm" :disabled="aplicando"
                @click="cupon(() => carrito.quitarCupon())">Quitar cupón</button>
            </div>
            <div v-else class="input-group">
              <input id="cupon" v-model="codigo" class="form-control" maxlength="40" autocomplete="off" />
              <button type="submit" class="btn btn-outline-primary" :disabled="aplicando">Aplicar</button>
            </div>
            <div v-if="errorCupon" class="small text-danger" role="alert">{{ errorCupon }}</div>
          </form>
          <ResumenCompra v-if="carrito.totales" :cotizacion="carrito.totales" />
          <p v-else class="small">
            <RouterLink :to="{ name: 'ingresar', query: { volver: '/carrito' } }">Ingresá para ver precios</RouterLink>
          </p>
          <p class="small text-body-secondary mt-2">El envío se calcula al finalizar la compra.</p>
          <p v-if="bloqueado" class="small text-danger">Ajustá o quitá los productos no disponibles para continuar.</p>
          <button v-if="bloqueado" type="button" class="btn btn-primary w-100" disabled>Finalizar compra</button>
          <RouterLink v-else :to="{ name: 'checkout' }" class="btn btn-primary w-100">Finalizar compra</RouterLink>
        </div>
      </div>
    </EstadoCarga>
  </div>
</template>
