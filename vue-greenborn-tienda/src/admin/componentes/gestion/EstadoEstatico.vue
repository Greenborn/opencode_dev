<script setup>
/** Estado del HTML estático (última pasada, pendientes y errores) y botón "Regenerar". */
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { useTienda } from '../../../core/contexto.js'
import { useAvisos } from '../../../core/avisos.js'
import TablaAdmin from '../catalogo/TablaAdmin.vue'
import { fecha } from './util.js'

const props = defineProps({ puedeEditar: { type: Boolean, required: true } })

const AVISOS = {
  imagen_predeterminada: 'Se usa la imagen neutra para compartir: cargá la imagen principal.',
  sin_https: 'La dirección pública no usa HTTPS: no se publican canónicas, sitemap ni llms.txt.',
  terminos_predeterminados: 'Se usa el texto por defecto de los términos de uso de los datos.',
}
const INTERVALO_MS = 2000
const CONSULTAS_MAXIMAS = 30
const columnas = [
  { field: 'archivo', headerName: 'Archivo', texto: (e) => (e.archivo === null ? 'Pasada completa' : e.archivo) },
  { field: 'mensaje', headerName: 'Error' },
]

const { http, config } = useTienda()
const avisos = useAvisos()
const estado = shallowRef(null)
const fallo = ref(false)
const pidiendo = ref(false)
let reloj = null
let consultas = 0
let turno = 0
let desmontado = false

const trabajando = computed(() => estado.value !== null && estado.value.disponible === true
  && (estado.value.en_curso === true || Boolean(estado.value.pendientes)))
const ultima = computed(() => estado.value?.ultima ?? null)
const errores = computed(() => (ultima.value === null ? [] : ultima.value.errores.map((e, id) => ({ ...e, id }))))
const textoAviso = (codigo) => (Object.hasOwn(AVISOS, codigo) ? AVISOS[codigo] : codigo)

async function consultar() {
  clearTimeout(reloj)
  turno += 1
  const propio = turno
  try {
    const nuevo = await http.get('/admin/estatico')
    if (desmontado || propio !== turno) return
    estado.value = nuevo
    fallo.value = false
    if (trabajando.value && consultas < CONSULTAS_MAXIMAS) {
      consultas += 1
      reloj = setTimeout(consultar, INTERVALO_MS)
    }
  } catch (error) {
    console.error('[tienda] no se pudo consultar el estado del HTML estático:', error)
    if (propio === turno) fallo.value = true
  }
}

function actualizar() {
  consultas = 0
  return consultar()
}

async function regenerar() {
  pidiendo.value = true
  try {
    await http.post('/admin/estatico/regenerar')
    avisos.exito('Regeneración pedida')
    await actualizar()
  } catch (error) {
    avisos.error(error, 'no se pudo regenerar el HTML estático')
  } finally {
    pidiendo.value = false
  }
}

onMounted(actualizar)
onBeforeUnmount(() => {
  desmontado = true
  clearTimeout(reloj)
})
defineExpose({ actualizar })
</script>

<template>
  <section class="card card-body mb-3" aria-label="Páginas para buscadores y redes" data-estatico>
    <h2 class="h6">Páginas para buscadores y redes</h2>
    <p v-if="fallo" class="text-danger small" role="alert">No se pudo consultar el estado.</p>
    <p v-if="estado !== null && !estado.disponible" class="small mb-0">La tienda no genera HTML estático.</p>
    <template v-else-if="estado !== null">
      <div role="status" class="small">
        <p v-if="!estado.publicado" class="mb-1">Falta publicar la compilación del front en el servidor.</p>
        <p v-if="estado.en_curso" class="mb-1">Generando…</p>
        <p v-else-if="estado.pendientes" class="mb-1">Hay cambios pendientes de generar.</p>
        <p v-if="ultima === null" class="mb-1">Todavía no hubo ninguna generación.</p>
        <p v-else class="mb-1">
          Última generación: {{ fecha(ultima.fin, config.region) }} · {{ ultima.escritos }} archivos escritos,
          {{ ultima.borrados }} borrados, {{ ultima.errores.length }} errores.
        </p>
      </div>
      <p v-for="codigo in ultima === null ? [] : ultima.avisos" :key="codigo" class="alert alert-warning py-2 small" data-aviso>
        {{ textoAviso(codigo) }}
      </p>
      <TablaAdmin v-if="errores.length > 0" nombre="estatico-errores" :columnas="columnas" :filas="errores" />
    </template>
    <div class="d-flex flex-wrap gap-2">
      <button type="button" class="btn btn-outline-secondary btn-sm" data-actualizar-estado @click="actualizar">Actualizar estado</button>
      <button v-if="props.puedeEditar && estado?.disponible" type="button" class="btn btn-primary btn-sm" data-regenerar
        :disabled="pidiendo" @click="regenerar">Regenerar</button>
    </div>
  </section>
</template>
