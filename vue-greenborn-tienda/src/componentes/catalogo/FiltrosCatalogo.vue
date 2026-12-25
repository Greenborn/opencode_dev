<script setup>
import { computed, ref, useId, watch } from 'vue'
import { GbMoneyInput } from '@greenborn/vue-greenborn-money-input'
import '@greenborn/vue-greenborn-money-input/style.css'
import { useTienda } from '../../core/contexto.js'
import { useCatalogoStore } from '../../stores/catalogo.js'
import { aplanar } from './filtros.js'

/** `filtros`: ver filtros.js. 'cambiar' emite los filtros nuevos, ya en la página 1. */
const props = defineProps({ filtros: { type: Object, required: true } })
const emit = defineEmits(['cambiar'])
const { config, sso } = useTienda()
const catalogo = useCatalogoStore()
const id = useId()

const conPrecios = computed(() => config.venta.mostrarPrecios !== 'registrados' || sso.isAuthenticated.value)
const categorias = computed(() => aplanar(catalogo.categorias))
const aPesos = (cent) => (cent === null ? null : cent / 100)
const aCentavos = (pesos) => (typeof pesos === 'number' && pesos > 0 ? Math.round(pesos * 100) : null)
const minimo = ref(null)
const maximo = ref(null)
watch(() => [props.filtros.precio_min, props.filtros.precio_max], ([a, b]) => {
  minimo.value = aPesos(a)
  maximo.value = aPesos(b)
}, { immediate: true })

const cambiar = (cambios) => emit('cambiar', { ...props.filtros, ...cambios, pagina: 1 })
const alternar = (campo, valor) => {
  const actual = props.filtros[campo]
  cambiar({ [campo]: actual.includes(valor) ? actual.filter((v) => v !== valor) : [...actual, valor] })
}
const aplicarPrecio = () => cambiar({ precio_min: aCentavos(minimo.value), precio_max: aCentavos(maximo.value) })
const limpiar = () => cambiar({
  categoria: '', marca: [], atributos: [], precio_min: null, precio_max: null, oferta: false, disponible: false,
})
</script>

<template>
  <div class="tienda-filtros">
    <div class="mb-3">
      <label :for="`${id}-cat`" class="form-label fw-semibold">Categoría</label>
      <select :id="`${id}-cat`" class="form-select" data-filtro="categoria" :value="filtros.categoria"
        @change="cambiar({ categoria: $event.target.value })">
        <option value="">Todas</option>
        <option v-for="c in categorias" :key="c.id" :value="c.slug">{{ '— '.repeat(c.nivel) }}{{ c.nombre }}</option>
      </select>
    </div>

    <fieldset v-if="catalogo.marcas.length" class="mb-3">
      <legend class="fs-6 fw-semibold">Marca</legend>
      <div v-for="m in catalogo.marcas" :key="m.id" class="form-check">
        <input :id="`${id}-m${m.id}`" type="checkbox" class="form-check-input" :value="m.slug"
          :checked="filtros.marca.includes(m.slug)" @change="alternar('marca', m.slug)" />
        <label :for="`${id}-m${m.id}`" class="form-check-label">{{ m.nombre }}</label>
      </div>
    </fieldset>

    <fieldset v-for="a in catalogo.atributos" :key="a.id" class="mb-3">
      <legend class="fs-6 fw-semibold">{{ a.nombre }}</legend>
      <div v-for="v in a.valores" :key="v.id" class="form-check">
        <input :id="`${id}-v${v.id}`" type="checkbox" class="form-check-input" :value="v.id"
          :checked="filtros.atributos.includes(v.id)" @change="alternar('atributos', v.id)" />
        <label :for="`${id}-v${v.id}`" class="form-check-label">{{ v.valor }}</label>
      </div>
    </fieldset>

    <form v-if="conPrecios" class="mb-3" data-filtro="precio" @submit.prevent="aplicarPrecio">
      <fieldset>
        <legend class="fs-6 fw-semibold">Precio</legend>
        <div class="mb-2"><GbMoneyInput v-model="minimo" aria-label="Precio mínimo" placeholder="Mínimo" /></div>
        <div class="mb-2"><GbMoneyInput v-model="maximo" aria-label="Precio máximo" placeholder="Máximo" /></div>
        <button type="submit" class="btn btn-outline-primary btn-sm">Aplicar precio</button>
      </fieldset>
    </form>

    <div v-if="conPrecios" class="form-check">
      <input :id="`${id}-oferta`" type="checkbox" class="form-check-input" data-filtro="oferta" :checked="filtros.oferta"
        @change="cambiar({ oferta: $event.target.checked })" />
      <label :for="`${id}-oferta`" class="form-check-label">En oferta</label>
    </div>
    <div class="form-check mb-3">
      <input :id="`${id}-disp`" type="checkbox" class="form-check-input" data-filtro="disponible" :checked="filtros.disponible"
        @change="cambiar({ disponible: $event.target.checked })" />
      <label :for="`${id}-disp`" class="form-check-label">Solo disponibles</label>
    </div>
    <button type="button" class="btn btn-link btn-sm p-0" @click="limpiar">Limpiar filtros</button>
  </div>
</template>
