<script setup>
import { onBeforeUnmount, ref } from 'vue'
import { useModal } from '@greenborn/vue-greenborn-modal-manager'
import { GbImageCropper } from '@greenborn/vue-greenborn-image-editor'
import '@greenborn/vue-greenborn-image-editor/style.css'

/** Cuerpo del modal. `parametros`: `{ archivo, relacion, resolver }`. */
const props = defineProps({ parametros: { type: Object, required: true } })
const { ocultar_modal } = useModal()
const recorte = ref(null)
let resuelto = false

function terminar(resultado) {
  if (resuelto) return
  resuelto = true
  props.parametros.resolver(resultado)
}
const cerrar = () => ocultar_modal(props.parametros._modal_cod)

function subir() {
  const { archivo } = props.parametros
  terminar(recorte.value === null ? archivo : { archivo, recorte: recorte.value })
  cerrar()
}
function cancelar() {
  terminar(null)
  cerrar()
}
// Cerrar con la cruz equivale a cancelar.
onBeforeUnmount(() => terminar(null))
</script>

<template>
  <div>
    <GbImageCropper v-model="recorte" :src="parametros.archivo" :relacion="parametros.relacion" />
    <div class="d-flex flex-wrap gap-2 justify-content-end mt-2">
      <button type="button" class="btn btn-outline-secondary" data-cancelar @click="cancelar">Cancelar</button>
      <button type="button" class="btn btn-primary" data-subir @click="subir">Subir imagen</button>
    </div>
  </div>
</template>
