<script setup>
import { computed, useId } from 'vue'

/** `producto`: ficha de GET /productos/:slug. `modelValue`: id de la variante elegida. */
const props = defineProps({ producto: { type: Object, required: true }, modelValue: { type: Number, default: null } })
const emit = defineEmits(['update:modelValue'])
const id = useId()

const actual = computed(() => props.producto.variantes.find((v) => v.id === props.modelValue))
const atributos = computed(() => props.producto.atributos.filter((a) => a.valores.length > 0))
const elegido = (valor) => Boolean(actual.value) && actual.value.valor_ids.includes(valor.id)

/** Variante con ese valor que más coincide con lo ya elegido; a igualdad, la que tiene stock. */
function candidata(valor) {
  const previos = actual.value ? actual.value.valor_ids : []
  const puntaje = (v) => v.valor_ids.filter((x) => previos.includes(x)).length * 2 + (v.disponibilidad === 'sin_stock' ? 0 : 1)
  return props.producto.variantes.filter((v) => v.valor_ids.includes(valor.id)).sort((a, b) => puntaje(b) - puntaje(a))[0]
}

/** Hay stock con ese valor manteniendo lo elegido en los demás atributos. */
function disponible(atributo, valor) {
  const delAtributo = atributo.valores.map((v) => v.id)
  const resto = actual.value ? actual.value.valor_ids.filter((x) => !delAtributo.includes(x)) : []
  return props.producto.variantes.some((v) =>
    v.disponibilidad !== 'sin_stock' && v.valor_ids.includes(valor.id) && resto.every((x) => v.valor_ids.includes(x)))
}

function elegir(valor) {
  const variante = candidata(valor)
  if (variante) emit('update:modelValue', variante.id)
}

const color = (hex) => (typeof hex === 'string' && /^#[0-9a-f]{3,8}$/i.test(hex) ? hex : null)
</script>

<template>
  <div v-if="producto.variantes.length > 1">
    <template v-if="atributos.length">
      <fieldset v-for="a in atributos" :key="a.id" class="mb-3">
        <legend class="fs-6 fw-semibold mb-2">{{ a.nombre }}</legend>
        <div class="d-flex flex-wrap gap-2">
          <template v-for="v in a.valores" :key="v.id">
            <input :id="`${id}-${v.id}`" type="radio" class="btn-check" :name="`${id}-${a.id}`" :value="v.id"
              :checked="elegido(v)" @change="elegir(v)" />
            <label class="btn btn-outline-primary btn-sm d-inline-flex align-items-center gap-1" :for="`${id}-${v.id}`"
              :class="{ 'tienda-sin-stock': !disponible(a, v) }">
              <span v-if="color(v.color_hex)" class="rounded-circle border" aria-hidden="true"
                style="width: 1rem; height: 1rem" :style="{ backgroundColor: color(v.color_hex) }"></span>
              {{ v.valor }}<span v-if="!disponible(a, v)" class="visually-hidden"> (sin stock)</span>
            </label>
          </template>
        </div>
      </fieldset>
    </template>
    <div v-else class="mb-3">
      <label :for="`${id}-var`" class="form-label fw-semibold">Variante</label>
      <select :id="`${id}-var`" class="form-select" :value="modelValue"
        @change="emit('update:modelValue', Number($event.target.value))">
        <option v-for="v in producto.variantes" :key="v.id" :value="v.id">
          {{ v.sku }}{{ v.disponibilidad === 'sin_stock' ? ' (sin stock)' : '' }}
        </option>
      </select>
    </div>
  </div>
</template>

<style scoped>
.tienda-sin-stock { border-style: dashed; text-decoration: line-through; }
.btn-check:focus-visible + .btn { outline: 3px solid var(--bs-primary); outline-offset: 2px; }
</style>
