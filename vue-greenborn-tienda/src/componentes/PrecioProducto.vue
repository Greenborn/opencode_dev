<script setup>
import { computed } from 'vue'
import { useTienda } from '../core/contexto.js'
import { formatearPrecio } from '../core/formato.js'

const props = defineProps({
  /** `precio` de la API (`precio_cent`, `precio_tachado_cent`, `por_medio`...) o `null`. */
  precio: { type: Object, default: null },
  /** Muestra "Desde" cuando las variantes tienen precios distintos. */
  desde: { type: Boolean, default: false },
  /**
   * `simple`: precio, tachado y promoción. `ficha`: además todos los medios y sin impuestos.
   * `tarjeta`: apilado, con el mejor medio, cuotas y sin impuestos, sin enlaces ni promoción
   * (la tarjeta la muestra sobre la imagen).
   */
  variante: { type: String, default: 'simple', validator: (v) => ['simple', 'tarjeta', 'ficha'].includes(v) },
})
const { config, sso } = useTienda()
const f = (cent) => formatearPrecio(cent, config.region)
const tachado = computed(() => {
  const p = props.precio
  if (!p) return null
  const mayor = [p.precio_tachado_cent, p.precio_lista_cent].find((v) => Number.isSafeInteger(v) && v > p.precio_cent)
  return mayor === undefined ? null : mayor
})
const sinImpuestos = computed(() =>
  config.precios.mostrarSinImpuestos && Number.isSafeInteger(props.precio?.sin_impuestos_cent))
/** El medio más barato, solo si mejora el precio final. */
const mejorMedio = computed(() => (props.precio?.por_medio ?? [])
  .filter((m) => m.precio_cent < props.precio.precio_cent)
  .sort((a, b) => a.precio_cent - b.precio_cent)[0])
const cuotas = computed(() => (props.precio?.por_medio ?? []).find((m) => m.texto_cuotas)?.texto_cuotas)
const exigeIngreso = computed(() => config.venta.mostrarPrecios === 'registrados' && !sso.isAuthenticated.value)
</script>

<template>
  <div class="tienda-precio">
    <template v-if="precio && variante === 'tarjeta'">
      <div v-if="tachado !== null" class="tienda-tarjeta__anterior text-body-secondary">
        <span class="visually-hidden">Precio anterior </span><del>{{ f(tachado) }}</del>
      </div>
      <div v-if="desde" class="tienda-tarjeta__dato">Desde</div>
      <div class="tienda-tarjeta__precio">
        <span class="visually-hidden">Precio actual </span>{{ f(precio.precio_cent) }}
      </div>
      <div v-if="mejorMedio" class="tienda-tarjeta__medio" data-medio>{{ f(mejorMedio.precio_cent) }} con {{ mejorMedio.nombre }}</div>
      <div v-if="cuotas" class="tienda-tarjeta__dato text-body-secondary" data-cuotas>{{ cuotas }}</div>
      <div v-if="sinImpuestos" class="tienda-tarjeta__dato text-body-secondary" data-sin-impuestos>
        Precio sin impuestos nacionales: {{ f(precio.sin_impuestos_cent) }}
      </div>
    </template>
    <template v-else-if="precio">
      <template v-if="tachado !== null">
        <span class="visually-hidden">Precio anterior </span><del class="text-body-secondary small me-2">{{ f(tachado) }}</del>
      </template>
      <span v-if="desde" class="small me-1">Desde</span>
      <span class="visually-hidden">Precio actual </span><strong class="fs-5">{{ f(precio.precio_cent) }}</strong>
      <span v-if="precio.promocion_nombre" class="badge text-bg-success ms-2">{{ precio.promocion_nombre }}</span>
      <template v-if="variante === 'ficha'">
        <ul v-if="precio.por_medio && precio.por_medio.length" class="list-unstyled small mb-1">
          <li v-for="medio in precio.por_medio" :key="medio.codigo">
            {{ f(medio.precio_cent) }} con {{ medio.nombre }}
            <span v-if="medio.texto_cuotas" class="text-body-secondary">· {{ medio.texto_cuotas }}</span>
          </li>
        </ul>
        <div v-if="sinImpuestos" class="small text-body-secondary">
          Precio sin impuestos nacionales: {{ f(precio.sin_impuestos_cent) }}
        </div>
      </template>
    </template>
    <template v-else-if="exigeIngreso">
      <span v-if="variante === 'tarjeta'" class="small text-body-secondary">Ingresá para ver precios</span>
      <RouterLink v-else :to="{ name: 'ingresar' }" class="small">Ingresá para ver precios</RouterLink>
    </template>
    <span v-else class="small text-body-secondary">Consultar precio</span>
  </div>
</template>
