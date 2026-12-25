<script setup>
import { inject, ref } from 'vue'
import { CLAVE_PREPARAR_IMAGEN, TAMANO_MAXIMO_IMAGEN } from './util.js'
import { errorFormulario, useEnvio } from './formulario.js'
import ErroresFormulario from './ErroresFormulario.vue'

/**
 * `subir(archivo, recorte?)` hace el envío. Antes pasa por el paso opcional `CLAVE_PREPARAR_IMAGEN`,
 * que devuelve el archivo, `{ archivo, recorte: { x, y, ancho, alto } }` o `null` (cancelar).
 */
const props = defineProps({
  subir: { type: Function, required: true },
  etiqueta: { type: String, default: 'Agregar imagen' },
  /** ancho / alto del recorte según el destino; `null` es libre. */
  relacion: { type: Number, default: null },
  /** Límite de la ruta de subida, en MB. */
  maximoMb: { type: Number, default: TAMANO_MAXIMO_IMAGEN / 1024 / 1024 },
})
const preparar = inject(CLAVE_PREPARAR_IMAGEN, null)
const id = `imagen-${Math.random().toString(36).slice(2)}`
const entrada = ref(null)
const { enviando, error, enviar } = useEnvio('no se pudo subir la imagen')

function revisarTamano(archivo) {
  if (archivo.size > props.maximoMb * 1024 * 1024) throw errorFormulario(`La imagen supera los ${props.maximoMb} MB.`)
}

async function elegir(evento) {
  const [archivo] = evento.target.files
  if (archivo === undefined) return
  await enviar(async () => {
    // Se revisa antes de abrir el recorte: se envía el original completo.
    revisarTamano(archivo)
    const preparada = preparar === null ? archivo : await preparar(archivo, { relacion: props.relacion })
    if (preparada === null) return
    if (preparada instanceof Blob) {
      revisarTamano(preparada)
      await props.subir(preparada)
    } else await props.subir(preparada.archivo, preparada.recorte)
  })
  entrada.value.value = ''
}
</script>

<template>
  <div class="mb-3">
    <label :for="id" class="form-label">{{ etiqueta }}</label>
    <input :id="id" ref="entrada" type="file" accept="image/jpeg,image/png,image/webp,image/gif" class="form-control"
      :disabled="enviando" @change="elegir" />
    <div v-if="enviando" class="form-text" role="status">Subiendo…</div>
    <ErroresFormulario :error="error" />
  </div>
</template>
