<template>
  <div class="rc-footer">
    <button type="button" class="gmm-btn gmm-btn-secondary" @click="cancelar">Cancelar</button>
    <button type="button" class="gmm-btn gmm-btn-success" @click="aceptar">Entendido</button>
  </div>
</template>

<script setup>
import { useModal } from '@greenborn/vue-greenborn-modal-manager'

const props = defineProps({
  parametros: { type: Object, required: true },
})

const { ocultar_modal } = useModal()

function aceptar() {
  props.parametros._modalState.aceptar?.()
}

function cancelar() {
  ocultar_modal(props.parametros._modal_cod)
}
</script>
