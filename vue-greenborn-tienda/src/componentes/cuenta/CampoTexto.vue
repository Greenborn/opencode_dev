<script setup>
import { computed } from 'vue'
import { idUnico } from './util.js'

const props = defineProps({
  modelValue: { type: String, default: '' },
  etiqueta: { type: String, required: true },
  error: { type: String, default: '' },
  tipo: { type: String, default: 'text' },
  opciones: { type: Array, default: null },
})
defineEmits(['update:modelValue'])
defineOptions({ inheritAttrs: false })
const id = idUnico('campo')
const invalido = computed(() => props.error !== '')
</script>

<template>
  <div class="mb-3">
    <label :for="id" class="form-label">{{ etiqueta }}</label>
    <select v-if="opciones" :id="id" v-bind="$attrs" class="form-select" :class="{ 'is-invalid': invalido }" :value="modelValue"
      :aria-invalid="invalido" :aria-describedby="invalido ? `${id}-error` : undefined"
      @change="$emit('update:modelValue', $event.target.value)">
      <option v-for="o in opciones" :key="o.valor" :value="o.valor">{{ o.texto }}</option>
    </select>
    <input v-else :id="id" v-bind="$attrs" :type="tipo" class="form-control" :class="{ 'is-invalid': invalido }" :value="modelValue"
      :aria-invalid="invalido" :aria-describedby="invalido ? `${id}-error` : undefined"
      @input="$emit('update:modelValue', $event.target.value)" />
    <div v-if="invalido" :id="`${id}-error`" class="invalid-feedback d-block">{{ error }}</div>
  </div>
</template>
