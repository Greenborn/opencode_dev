<script setup>
// Contenido del modal de alta: los archivos elegidos forman una sola fuente.
import { reactive, ref } from 'vue'
import { useModal } from '@greenborn/vue-greenborn-modal-manager'
import CamposFuente from './CamposFuente.vue'

const props = defineProps({ parametros: { type: Object, required: true } })
const { biblioteca, categorias, alCambiar, _modal_cod } = props.parametros
const { ocultar_modal, mostrar_alerta } = useModal()

const datos = reactive({ nombre: '', autor: '', licencia: '', categoria: '', etiquetas: '' })
const archivos = ref([])
const ocupado = ref(false)
const error = ref('')

async function guardar() {
  ocupado.value = true
  error.value = ''
  try {
    const { errores } = await biblioteca.crear(archivos.value, { ...datos })
    alCambiar()
    ocultar_modal(_modal_cod)
    if (errores.length) {
      mostrar_alerta(`Se descartaron archivos:\n${errores.map((e) => `${e.archivo}: ${e.error}`).join('\n')}`,
        { tipo: 'warning', texto_plano: true })
    }
  } catch (e) {
    console.log('[fuentes] No se pudo subir:', e.message)
    error.value = e.message
  } finally {
    ocupado.value = false
  }
}
</script>

<template>
  <form class="gb-fuentes gb-fuentes__ficha" @submit.prevent="guardar">
    <label class="gb-fuentes__campo">
      Archivos de la fuente (TTF, OTF, WOFF o un ZIP que los contenga)
      <input type="file" multiple required accept=".ttf,.otf,.woff,.zip" @change="archivos = [...$event.target.files]" />
    </label>
    <CamposFuente :datos="datos" :categorias="categorias" nombre-opcional />
    <p v-if="error" class="gb-fuentes__aviso gb-fuentes__aviso--error" role="alert">{{ error }}</p>
    <div class="gb-fuentes__pie">
      <button type="button" class="gb-fuentes__boton" @click="ocultar_modal(_modal_cod)">Cancelar</button>
      <button class="gb-fuentes__boton gb-fuentes__boton--primario" :disabled="ocupado">{{ ocupado ? 'Subiendo…' : 'Subir' }}</button>
    </div>
  </form>
</template>
