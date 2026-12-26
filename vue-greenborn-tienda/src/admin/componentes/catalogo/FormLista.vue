<script setup>
// Cuerpo del modal de alta y edición de una lista de precios.
import { reactive } from 'vue'
import { useModal } from '@greenborn/vue-greenborn-modal-manager'
import ErroresFormulario from './ErroresFormulario.vue'
import { errorFormulario, useEnvio } from './formulario.js'

/** `parametros`: `{ lista (null en un alta), guardar(datos) }`. */
const props = defineProps({ parametros: { type: Object, required: true } })
const { ocultar_modal } = useModal()
const { enviando, error, enviar } = useEnvio('no se pudo guardar la lista de precios')

const { lista } = props.parametros
const esPredeterminada = lista !== null && lista.es_predeterminada
const form = reactive(lista === null
  ? { codigo: '', nombre: '', activa: true, es_predeterminada: false }
  : { codigo: lista.codigo, nombre: lista.nombre, activa: lista.activa, es_predeterminada: lista.es_predeterminada })

async function guardar() {
  const ok = await enviar(async () => {
    const datos = { ...form, codigo: form.codigo.trim(), nombre: form.nombre.trim() }
    if (!/^[a-z0-9_-]+$/.test(datos.codigo)) throw errorFormulario('El código admite minúsculas, números, guion y guion bajo.')
    if (datos.nombre === '') throw errorFormulario('El nombre es obligatorio.')
    if (datos.es_predeterminada && !datos.activa) throw errorFormulario('La lista predeterminada tiene que estar activa.')
    await props.parametros.guardar(datos)
  })
  if (ok) ocultar_modal(props.parametros._modal_cod)
}
</script>

<template>
  <form novalidate @submit.prevent="guardar">
    <ErroresFormulario :error="error" />
    <div class="mb-2">
      <label for="lista-codigo" class="form-label">Código</label>
      <input id="lista-codigo" v-model="form.codigo" class="form-control" maxlength="60" required>
      <div class="form-text">Minúsculas, números, guion y guion bajo.</div>
    </div>
    <div class="mb-2">
      <label for="lista-nombre" class="form-label">Nombre</label>
      <input id="lista-nombre" v-model="form.nombre" class="form-control" maxlength="100" required>
    </div>
    <div class="form-check">
      <input id="lista-activa" v-model="form.activa" type="checkbox" class="form-check-input" :disabled="esPredeterminada">
      <label for="lista-activa" class="form-check-label">Activa</label>
    </div>
    <div class="form-check mb-3">
      <input id="lista-predeterminada" v-model="form.es_predeterminada" type="checkbox" class="form-check-input" :disabled="esPredeterminada">
      <label for="lista-predeterminada" class="form-check-label">Predeterminada</label>
      <div v-if="esPredeterminada" class="form-text">Para cambiarla, marcá otra lista como predeterminada.</div>
    </div>
    <button type="submit" class="btn btn-primary" :disabled="enviando">Guardar</button>
  </form>
</template>
