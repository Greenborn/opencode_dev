<script setup>
const props = defineProps({
  modelValue: { type: Number, required: true },
  min: { type: Number, default: 1 },
  max: { type: Number, default: null },
  paso: { type: Number, default: 1 },
  etiqueta: { type: String, default: 'Cantidad' },
  deshabilitado: { type: Boolean, default: false },
})
const emit = defineEmits(['update:modelValue'])

/** Ajusta al múltiplo, mínimo y máximo. */
function fijar(valor) {
  let n = Number.isFinite(valor) ? Math.round(valor / props.paso) * props.paso : props.min
  n = Math.max(n, Math.ceil(props.min / props.paso) * props.paso)
  if (props.max !== null) n = Math.min(n, Math.floor(props.max / props.paso) * props.paso)
  if (n !== props.modelValue) emit('update:modelValue', n)
  return n
}
const escribir = (evento) => {
  evento.target.value = String(fijar(evento.target.valueAsNumber))
}
</script>

<template>
  <div class="input-group input-group-sm" style="max-width: 9rem">
    <button type="button" class="btn btn-outline-secondary" :disabled="deshabilitado || modelValue <= min"
      :aria-label="`Restar ${etiqueta}`" @click="fijar(modelValue - paso)">−</button>
    <input type="number" class="form-control text-center" :value="modelValue" :min="min" :max="max === null ? undefined : max"
      :step="paso" :disabled="deshabilitado" :aria-label="etiqueta" @change="escribir" />
    <button type="button" class="btn btn-outline-secondary" :disabled="deshabilitado || (max !== null && modelValue >= max)"
      :aria-label="`Sumar ${etiqueta}`" @click="fijar(modelValue + paso)">+</button>
  </div>
</template>
