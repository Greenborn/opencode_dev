<script setup>
import { reactive } from 'vue'
import { useTienda } from '../../../../core/contexto.js'
import { useAvisos } from '../../../../core/avisos.js'
import ErroresFormulario from '../ErroresFormulario.vue'
import { useEnvio } from '../formulario.js'

const props = defineProps({
  producto: { type: Object, required: true },
  puedeEditar: { type: Boolean, required: true },
})
const emit = defineEmits(['guardado'])
const { http } = useTienda()
const avisos = useAvisos()
const texto = (v) => (v === null ? '' : v)
const f = reactive({ seo_titulo: texto(props.producto.seo_titulo), seo_descripcion: texto(props.producto.seo_descripcion) })
const { enviando, error, enviar } = useEnvio('no se pudo guardar el SEO')

async function guardar() {
  const nulo = (v) => (v === '' ? null : v)
  const bien = await enviar(() => http.put(`/admin/productos/${props.producto.id}`, {
    seo_titulo: nulo(f.seo_titulo), seo_descripcion: nulo(f.seo_descripcion),
  }))
  if (bien) {
    avisos.exito('SEO guardado.')
    emit('guardado')
  }
}
</script>

<template>
  <form data-test="form-seo" @submit.prevent="guardar">
    <fieldset :disabled="!puedeEditar">
      <div class="mb-3">
        <label for="seo-titulo" class="form-label">Título</label>
        <input id="seo-titulo" v-model.trim="f.seo_titulo" maxlength="200" class="form-control" />
        <div class="form-text">Vacío: se usa el nombre.</div>
      </div>
      <div class="mb-3">
        <label for="seo-descripcion" class="form-label">Descripción</label>
        <textarea id="seo-descripcion" v-model.trim="f.seo_descripcion" maxlength="320" rows="3" class="form-control"></textarea>
        <div class="form-text">{{ f.seo_descripcion.length }} / 320</div>
      </div>
      <p class="small text-body-secondary">Dirección: /producto/{{ producto.slug }}</p>
      <ErroresFormulario :error="error" />
      <button type="submit" class="btn btn-primary" :disabled="enviando">Guardar SEO</button>
    </fieldset>
  </form>
</template>
