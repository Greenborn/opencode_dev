<template>
  <div class="rc-intro">
    <p>Así se reporta un elemento desde el móvil:</p>
    <ol>
      <li>Se resaltan los elementos de la pantalla (cajas, campos y botones).</li>
      <li>Toque el elemento que quiere reportar.</li>
      <li>Confirme la selección y escriba la nota de desarrollo.</li>
    </ol>
    <label class="rc-check">
      <input type="checkbox" v-model="noMostrar" />
      No mostrar más
    </label>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { useModal } from '@greenborn/vue-greenborn-modal-manager'
import { guardarPreferenciaOcultarIntro } from '../utils/modoMovil.js'

const props = defineProps({
  parametros: { type: Object, required: true },
})

const { ocultar_modal } = useModal()
const noMostrar = ref(false)

// El pie invoca esta función (patrón _modalState de vue-greenborn-modal-manager).
props.parametros._modalState.aceptar = () => {
  guardarPreferenciaOcultarIntro(noMostrar.value)
  ocultar_modal(props.parametros._modal_cod)
  props.parametros.alAceptar?.()
}
</script>
