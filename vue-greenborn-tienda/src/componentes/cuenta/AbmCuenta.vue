<script setup>
// Listado y formulario de domicilios o perfiles de facturación.
import { nextTick, onMounted, ref } from 'vue'
import { useTienda } from '../../core/contexto.js'
import { useAvisos } from '../../core/avisos.js'
import EstadoCarga from '../EstadoCarga.vue'
import NavCuenta from './NavCuenta.vue'
import TablaCuenta from './TablaCuenta.vue'
import { mensajeError, useSesionCuenta } from './util.js'

const props = defineProps({
  titulo: { type: String, required: true },
  endpoint: { type: String, required: true },
  vacio: { type: String, required: true },
  /** Campos editables con su valor inicial: es exactamente lo que se envía. */
  modelo: { type: Object, required: true },
  columnas: { type: Array, required: true },
  aFila: { type: Function, required: true },
  formulario: { type: Object, required: true },
})

const { http } = useTienda()
const avisos = useAvisos()
const sesionCerrada = useSesionCuenta()
const filas = ref([])
const cargando = ref(true)
const error = ref(null)
const edicion = ref(null)
const errores = ref({})
const fallo = ref('')
const guardando = ref(false)
const elFormulario = ref(null)

async function cargar() {
  cargando.value = true
  error.value = null
  try {
    const items = await http.get(props.endpoint)
    filas.value = items.map((item) => ({ ...props.aFila(item), item }))
  } catch (e) {
    console.error(`[tienda] no se pudo cargar ${props.endpoint}:`, e)
    if (!sesionCerrada()) error.value = e
  } finally {
    cargando.value = false
  }
}

async function abrir(item) {
  errores.value = {}
  fallo.value = ''
  const datos = { ...props.modelo }
  if (item) for (const campo of Object.keys(datos)) if (item[campo] !== null) datos[campo] = item[campo]
  edicion.value = { id: item ? item.id : null, datos }
  await nextTick()
  elFormulario.value.querySelector('input, select').focus()
}

async function guardar() {
  guardando.value = true
  errores.value = {}
  fallo.value = ''
  const { id, datos } = edicion.value
  try {
    if (id === null) await http.post(props.endpoint, datos)
    else await http.put(`${props.endpoint}/${id}`, datos)
    edicion.value = null
    await cargar()
  } catch (e) {
    console.error(`[tienda] no se pudo guardar en ${props.endpoint}:`, e)
    if (sesionCerrada()) return
    if (e.errores) errores.value = e.errores
    fallo.value = mensajeError(e)
  } finally {
    guardando.value = false
  }
}

async function eliminar(item) {
  try {
    await http.delete(`${props.endpoint}/${item.id}`)
    if (edicion.value && edicion.value.id === item.id) edicion.value = null
    await cargar()
  } catch (e) {
    console.error(`[tienda] no se pudo eliminar en ${props.endpoint}:`, e)
    if (!sesionCerrada()) avisos.error(e, 'eliminar')
  }
}

const acciones = [
  { key: 'editar', icon: 'pencil', severity: 'outline-primary', label: 'Editar', onClick: (fila) => abrir(fila.item) },
  {
    key: 'eliminar',
    icon: 'trash',
    severity: 'outline-danger',
    label: 'Eliminar',
    onClick: (fila) => avisos.confirmar({ titulo: 'Eliminar', texto: '¿Querés eliminar este registro?', peligro: true, alConfirmar: () => eliminar(fila.item) }),
  },
]

onMounted(cargar)
defineExpose({ abrir, eliminar })
</script>

<template>
  <div>
    <NavCuenta />
    <h1 class="h4">{{ titulo }}</h1>
    <EstadoCarga :cargando="cargando" :error="error" @reintentar="cargar">
      <p v-if="filas.length === 0">{{ vacio }}</p>
      <TablaCuenta v-else :columnas="columnas" :filas="filas" :acciones="acciones" />
      <button v-if="!edicion" type="button" class="btn btn-primary mt-3" data-agregar @click="abrir(null)">Agregar</button>
    </EstadoCarga>
    <form v-if="edicion" ref="elFormulario" class="border rounded p-3 mt-3" novalidate @submit.prevent="guardar">
      <h2 class="h6">{{ edicion.id === null ? 'Nuevo' : 'Editar' }}</h2>
      <component :is="formulario" v-model="edicion.datos" :errores="errores" />
      <p v-if="fallo" class="alert alert-danger mt-2" role="alert">{{ fallo }}</p>
      <div class="d-flex gap-2 mt-2">
        <button type="submit" class="btn btn-primary" :disabled="guardando">Guardar</button>
        <button type="button" class="btn btn-outline-secondary" @click="edicion = null">Cancelar</button>
      </div>
    </form>
  </div>
</template>
