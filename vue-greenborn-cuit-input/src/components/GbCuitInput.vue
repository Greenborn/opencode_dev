<template>
  <div>
    <input
      :id="id || undefined"
      type="text"
      inputmode="numeric"
      autocomplete="off"
      :placeholder="placeholder"
      :disabled="disabled"
      class="form-control"
      :class="{ 'is-invalid': error }"
      :aria-invalid="error ? 'true' : undefined"
      :value="texto"
      @input="onInput"
    />
    <div v-if="error" class="invalid-feedback d-block">{{ error }}</div>
  </div>
</template>

<script>
import { formatearCuit, normalizarCuit, validarCuit } from '../utils/cuit.js'

// Input de CUIT con máscara XX-XXXXXXXX-X. Emite `update:modelValue` solo con datos
// válidos: 11 dígitos o '' (vacío = sin CUIT). Mientras el valor está incompleto o es
// inválido, muestra el error debajo y no emite, así no se guarda un CUIT incorrecto.
export default {
  name: 'GbCuitInput',
  props: {
    modelValue: { type: String, default: '' },
    id: { type: String, default: '' },
    placeholder: { type: String, default: 'XX-XXXXXXXX-X' },
    disabled: { type: Boolean, default: false },
  },
  emits: ['update:modelValue'],
  data() {
    return { texto: formatearCuit(this.modelValue), error: '' }
  },
  watch: {
    // Sincroniza cuando el padre carga un valor (no al tipear, porque ahí texto ya coincide).
    modelValue(nuevo) {
      if (normalizarCuit(this.texto) === normalizarCuit(nuevo)) return
      this.texto = formatearCuit(nuevo)
      this.error = ''
    },
  },
  methods: {
    onInput(e) {
      this.texto = formatearCuit(e.target.value)
      e.target.value = this.texto
      const digitos = normalizarCuit(this.texto)
      if (digitos === '') {
        this.error = ''
        this.$emit('update:modelValue', '')
        return
      }
      this.error = validarCuit(digitos) || ''
      if (!this.error) this.$emit('update:modelValue', digitos)
    },
  },
}
</script>
