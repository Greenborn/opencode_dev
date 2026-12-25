<script setup>
// Estado de los textos publicados (3.23) y copia del vigente para editarlo.
import { onMounted, ref } from 'vue'
import { useTienda } from '../../../core/contexto.js'
import { useAvisos } from '../../../core/avisos.js'
import { fecha } from './util.js'

defineProps({ puedeEditar: { type: Boolean, default: false } })
const emit = defineEmits(['cargar'])
const { http, config } = useTienda()
const avisos = useAvisos()
const CLAVES = { privacidad: 'legal.privacidad', 'terminos-y-condiciones': 'legal.terminos', 'derechos-arco': 'legal.arco' }
const documentos = ref([])

async function actualizar() {
  try {
    documentos.value = await http.get('/legal')
  } catch (e) {
    avisos.error(e, 'no se pudieron consultar los textos legales')
  }
}

async function copiar(documento) {
  try {
    const { contenido_md } = await http.get(`/legal/${documento}`)
    emit('cargar', CLAVES[documento], contenido_md)
  } catch (e) {
    avisos.error(e, 'no se pudo copiar el texto vigente')
  }
}

onMounted(actualizar)
defineExpose({ actualizar })
</script>

<template>
  <div class="mb-3">
    <p class="alert alert-warning py-2 small">
      Las plantillas y los plazos son un BORRADOR sin revisión de un abogado. Hacelos revisar antes de publicar.
    </p>
    <ul class="list-unstyled small mb-0">
      <li v-for="d in documentos" :key="d.documento" class="mb-1" :data-documento="d.documento">
        <a :href="`/${d.documento}`" target="_blank" rel="noopener">{{ d.titulo }}</a>:
        versión {{ d.version }}, {{ fecha(d.actualizado_en, config.region) }}
        <span v-if="d.borrador" class="badge text-bg-warning">BORRADOR</span>
        <button v-if="puedeEditar" type="button" class="btn btn-link btn-sm py-0" :data-copiar="d.documento" @click="copiar(d.documento)">
          Copiar el texto vigente para editarlo
        </button>
      </li>
    </ul>
  </div>
</template>
