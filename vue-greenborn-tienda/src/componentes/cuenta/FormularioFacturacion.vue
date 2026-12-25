<script setup>
// Dueño: agente 5D.
import { computed } from 'vue'
import { GbCuitInput, soloDigitos, validarCuit } from '@greenborn/vue-greenborn-cuit-input'
import CampoTexto from './CampoTexto.vue'
import { idUnico } from './util.js'
import { CONDICIONES_IVA, TIPOS_PERSONA } from './opciones.js'

/**
 * modelValue usa los campos de la API /mi/facturacion; errores = ErrorApi.errores.
 * `alias` y `predeterminado` solo se muestran si la clave existe en modelValue.
 */
const props = defineProps({ modelValue: { type: Object, required: true }, errores: { type: Object, default: () => ({}) } })
const emit = defineEmits(['update:modelValue'])

const idDocumento = idUnico('documento')
const opciones = (mapa) => [{ valor: '', texto: 'Elegí una opción' }, ...Object.entries(mapa).map(([valor, texto]) => ({ valor, texto }))]
const soloCuit = computed(() => props.modelValue.tipo_persona === 'juridica'
  || Boolean(props.modelValue.condicion_iva && props.modelValue.condicion_iva !== 'consumidor_final'))
const tiposDocumento = computed(() => opciones(soloCuit.value ? { CUIT: 'CUIT' } : { DNI: 'DNI', CUIT: 'CUIT', CUIL: 'CUIL' }))
const conMascara = computed(() => ['CUIT', 'CUIL'].includes(props.modelValue.tipo_documento))
const exigeDomicilio = computed(() => Boolean(props.modelValue.condicion_iva && props.modelValue.condicion_iva !== 'consumidor_final'))

function cambiar(campo, valor) {
  const nuevo = { ...props.modelValue, [campo]: valor }
  const exigeCuit = nuevo.tipo_persona === 'juridica' || Boolean(nuevo.condicion_iva && nuevo.condicion_iva !== 'consumidor_final')
  if ((campo === 'tipo_persona' || campo === 'condicion_iva') && exigeCuit && nuevo.tipo_documento !== 'CUIT') {
    nuevo.tipo_documento = 'CUIT'
    nuevo.numero_documento = ''
  }
  if (campo === 'tipo_documento') nuevo.numero_documento = ''
  emit('update:modelValue', nuevo)
}

// GbCuitInput solo emite valores válidos: mientras sea inválido se guardan los dígitos
// escritos, para no enviar un CUIT anterior distinto del que se ve.
function cuitIncompleto(evento) {
  const digitos = soloDigitos(evento.target.value)
  if (digitos !== '' && validarCuit(digitos)) cambiar('numero_documento', digitos)
}

const textos = computed(() => [
  { nombre: 'domicilio_fiscal', etiqueta: exigeDomicilio.value ? 'Domicilio fiscal' : 'Domicilio fiscal (opcional)', max: 255, col: 'col-12' },
  { nombre: 'codigo_postal', etiqueta: 'Código postal (opcional)', max: 10, col: 'col-12 col-md-3' },
  { nombre: 'localidad', etiqueta: 'Localidad (opcional)', max: 100, col: 'col-12 col-md-5' },
  { nombre: 'provincia', etiqueta: 'Provincia (opcional)', max: 100, col: 'col-12 col-md-4' },
  { nombre: 'email', etiqueta: 'Email para comprobantes (opcional)', max: 191, col: 'col-12', tipo: 'email' },
])
</script>

<template>
  <div class="row g-2">
    <p class="col-12 small text-body-secondary mb-0">Estos datos se usan solo para emitir tus comprobantes.</p>
    <CampoTexto v-if="'alias' in modelValue" class="col-12" etiqueta="Nombre para identificarlo (opcional)" maxlength="60" name="alias"
      :model-value="modelValue.alias ?? ''" :error="errores.alias" @update:model-value="cambiar('alias', $event)" />
    <CampoTexto class="col-12 col-md-6" etiqueta="Tipo de persona" name="tipo_persona" :opciones="opciones(TIPOS_PERSONA)"
      :model-value="modelValue.tipo_persona ?? ''" :error="errores.tipo_persona" @update:model-value="cambiar('tipo_persona', $event)" />
    <CampoTexto class="col-12 col-md-6" etiqueta="Condición frente al IVA" name="condicion_iva" :opciones="opciones(CONDICIONES_IVA)"
      :model-value="modelValue.condicion_iva ?? ''" :error="errores.condicion_iva" @update:model-value="cambiar('condicion_iva', $event)" />
    <CampoTexto class="col-12" etiqueta="Nombre o razón social" name="razon_social" maxlength="200"
      :model-value="modelValue.razon_social ?? ''" :error="errores.razon_social" @update:model-value="cambiar('razon_social', $event)" />
    <CampoTexto class="col-12 col-md-4" etiqueta="Tipo de documento" name="tipo_documento" :opciones="tiposDocumento"
      :model-value="modelValue.tipo_documento ?? ''" :error="errores.tipo_documento" @update:model-value="cambiar('tipo_documento', $event)" />
    <div v-if="conMascara" class="col-12 col-md-8 mb-3" @input="cuitIncompleto">
      <label :for="idDocumento" class="form-label">Número de documento</label>
      <GbCuitInput :id="idDocumento" :model-value="modelValue.numero_documento ?? ''"
        @update:model-value="cambiar('numero_documento', $event)" />
      <div v-if="errores.numero_documento" class="invalid-feedback d-block">{{ errores.numero_documento }}</div>
    </div>
    <CampoTexto v-else class="col-12 col-md-8" etiqueta="Número de documento" name="numero_documento" inputmode="numeric" maxlength="16"
      :model-value="modelValue.numero_documento ?? ''" :error="errores.numero_documento"
      @update:model-value="cambiar('numero_documento', $event)" />
    <CampoTexto v-for="c in textos" :key="c.nombre" :class="c.col" :etiqueta="c.etiqueta" :tipo="c.tipo" :name="c.nombre"
      :maxlength="c.max" :model-value="modelValue[c.nombre] ?? ''" :error="errores[c.nombre]"
      @update:model-value="cambiar(c.nombre, $event)" />
    <div v-if="'predeterminado' in modelValue" class="col-12">
      <label class="form-check">
        <input type="checkbox" class="form-check-input" name="predeterminado" :checked="modelValue.predeterminado"
          @change="cambiar('predeterminado', $event.target.checked)" />
        <span class="form-check-label">Usar como perfil predeterminado</span>
      </label>
    </div>
  </div>
</template>
