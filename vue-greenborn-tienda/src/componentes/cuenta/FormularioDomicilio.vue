<script setup>
// Dueño: agente 5D.
import CampoTexto from './CampoTexto.vue'

/**
 * modelValue usa los campos de la API /mi/domicilios; errores = ErrorApi.errores.
 * `alias` y `predeterminado` solo se muestran si la clave existe en modelValue.
 */
const props = defineProps({ modelValue: { type: Object, required: true }, errores: { type: Object, default: () => ({}) } })
const emit = defineEmits(['update:modelValue'])

const campos = [
  { nombre: 'destinatario', etiqueta: 'Destinatario', max: 150, col: 'col-12 col-md-8', autocompletar: 'name', requerido: true },
  { nombre: 'telefono', etiqueta: 'Teléfono (opcional)', max: 40, col: 'col-12 col-md-4', autocompletar: 'tel', tipo: 'tel' },
  { nombre: 'calle', etiqueta: 'Calle', max: 150, col: 'col-12 col-md-6', autocompletar: 'address-line1', requerido: true },
  { nombre: 'numero', etiqueta: 'Número', max: 20, col: 'col-4 col-md-2', autocompletar: 'off', requerido: true },
  { nombre: 'piso', etiqueta: 'Piso', max: 20, col: 'col-4 col-md-2', autocompletar: 'off' },
  { nombre: 'depto', etiqueta: 'Depto.', max: 20, col: 'col-4 col-md-2', autocompletar: 'off' },
  { nombre: 'codigo_postal', etiqueta: 'Código postal', max: 10, col: 'col-12 col-md-3', autocompletar: 'postal-code', requerido: true },
  { nombre: 'localidad', etiqueta: 'Localidad', max: 100, col: 'col-12 col-md-5', autocompletar: 'address-level2', requerido: true },
  { nombre: 'provincia', etiqueta: 'Provincia', max: 100, col: 'col-12 col-md-4', autocompletar: 'address-level1', requerido: true },
  { nombre: 'referencias', etiqueta: 'Referencias (opcional)', max: 255, col: 'col-12', autocompletar: 'off' },
]

const cambiar = (campo, valor) => emit('update:modelValue', { ...props.modelValue, [campo]: valor })
</script>

<template>
  <div class="row g-2">
    <CampoTexto v-if="'alias' in modelValue" class="col-12" etiqueta="Nombre para identificarlo (opcional)" maxlength="60" name="alias"
      :model-value="modelValue.alias ?? ''" :error="errores.alias" @update:model-value="cambiar('alias', $event)" />
    <CampoTexto v-for="c in campos" :key="c.nombre" :class="c.col" :etiqueta="c.etiqueta" :tipo="c.tipo" :name="c.nombre"
      :maxlength="c.max" :autocomplete="c.autocompletar" :required="c.requerido" :model-value="modelValue[c.nombre] ?? ''"
      :error="errores[c.nombre]" @update:model-value="cambiar(c.nombre, $event)" />
    <div v-if="'predeterminado' in modelValue" class="col-12">
      <label class="form-check">
        <input type="checkbox" class="form-check-input" name="predeterminado" :checked="modelValue.predeterminado"
          @change="cambiar('predeterminado', $event.target.checked)" />
        <span class="form-check-label">Usar como domicilio predeterminado</span>
      </label>
    </div>
  </div>
</template>
