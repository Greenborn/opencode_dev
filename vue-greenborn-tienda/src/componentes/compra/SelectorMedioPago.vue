<script setup>
import { useId } from 'vue'

defineProps({ medios: { type: Array, required: true }, modelValue: { type: String, default: null } })
defineEmits(['update:modelValue'])
const id = useId()

/** `ajuste_bp`: puntos básicos sobre los productos (negativo es descuento). */
const ajuste = (bp) => `${Math.abs(bp) / 100}% de ${bp < 0 ? 'descuento' : 'recargo'}`
</script>

<template>
  <fieldset>
    <legend class="visually-hidden">Medio de pago</legend>
    <p v-if="medios.length === 0" class="mb-0">No hay medios de pago disponibles.</p>
    <div class="list-group">
      <label v-for="m in medios" :key="m.codigo" class="list-group-item d-flex gap-2 align-items-start">
        <input type="radio" class="form-check-input flex-shrink-0" :name="`${id}-medio`" :value="m.codigo"
          :checked="modelValue === m.codigo" @change="$emit('update:modelValue', m.codigo)" />
        <span class="text-break">
          <span class="d-block">{{ m.nombre }}</span>
          <span v-if="m.ajuste_bp" class="d-block small text-body-secondary">{{ ajuste(m.ajuste_bp) }}</span>
          <span v-if="m.texto_cuotas" class="d-block small text-body-secondary">{{ m.texto_cuotas }}</span>
        </span>
      </label>
    </div>
  </fieldset>
</template>
