<script setup>
import { reactive, ref } from 'vue'
import { CrudModulo } from '@greenborn/vue-greenborn-crud'
import '@greenborn/vue-greenborn-crud/style.css'
import { useTienda } from '../../core/contexto.js'
import { useAvisos } from '../../core/avisos.js'
import TablaAdmin from '../componentes/catalogo/TablaAdmin.vue'
import ErroresFormulario from '../componentes/catalogo/ErroresFormulario.vue'
import { useEnvio } from '../componentes/catalogo/formulario.js'

const { http, sso } = useTienda()
const avisos = useAvisos()

const campos = [
  { field: 'nombre', headerName: 'Nombre', type: 'text', required: true, sortable: true },
  { field: 'codigo', headerName: 'Código (vacío: automático)', type: 'text', sortable: true },
  { field: 'tipo', headerName: 'Tipo', type: 'select', required: true, options: [{ value: 'texto', label: 'Texto' }, { value: 'color', label: 'Color' }] },
  { field: 'orden', headerName: 'Orden', type: 'number', required: true, sortable: true },
]

const atributo = ref(null)
const valores = ref([])
const editando = ref(undefined)
const f = reactive({ valor: '', color_hex: '#000000', orden: 0 })
const { enviando, error, enviar } = useEnvio('no se pudo guardar el valor')
const base = () => `/admin/atributos/${atributo.value.id}/valores`

async function cargar() {
  try {
    valores.value = await http.get(base())
  } catch (e) {
    avisos.error(e, 'no se pudieron cargar los valores')
  }
}
function abrirValores(fila) {
  atributo.value = fila
  editando.value = undefined
  valores.value = []
  cargar()
}
function abrir(v) {
  error.value = null
  editando.value = v
  Object.assign(f, v === null
    ? { valor: '', color_hex: '#000000', orden: valores.value.length }
    : { valor: v.valor, color_hex: v.color_hex === null ? '#000000' : v.color_hex, orden: v.orden })
}
async function guardar() {
  const cuerpo = { valor: f.valor, orden: f.orden }
  if (atributo.value.tipo === 'color') cuerpo.color_hex = f.color_hex
  const bien = await enviar(() => (editando.value === null
    ? http.post(base(), cuerpo)
    : http.put(`${base()}/${editando.value.id}`, cuerpo)))
  if (bien) {
    editando.value = undefined
    await cargar()
  }
}
function eliminar(v) {
  avisos.confirmar({
    titulo: 'Eliminar valor',
    texto: `¿Eliminar el valor "${v.valor}"?`,
    peligro: true,
    alConfirmar: async () => {
      try {
        await http.delete(`${base()}/${v.id}`)
        await cargar()
      } catch (e) {
        avisos.error(e, 'no se pudo eliminar el valor')
      }
    },
  })
}

const puedeCrear = sso.tienePermiso('tienda_atributos.crear')
const accionesValores = [
  ...(sso.tienePermiso('tienda_atributos.editar') ? [{ key: 'editar', label: 'Editar', severity: 'outline-primary', onClick: abrir }] : []),
  ...(sso.tienePermiso('tienda_atributos.eliminar') ? [{ key: 'eliminar', label: 'Eliminar', severity: 'outline-danger', onClick: eliminar }] : []),
]
const columnas = [
  { field: 'valor', headerName: 'Valor' },
  { field: 'color_hex', headerName: 'Color' },
  { field: 'orden', headerName: 'Orden' },
]
const accionesExtra = sso.tienePermiso('tienda_atributos.ver')
  ? [{ key: 'valores', label: 'Valores', severity: 'outline-secondary', onClick: abrirValores }]
  : []
</script>

<template>
  <div class="container-fluid py-3">
    <h1 class="h4">Atributos</h1>
    <CrudModulo recurso="tienda_atributos" endpoint="/admin/atributos" :http="http.crud" :permisos="sso.permisos.value"
      :campos="campos" :elemento="{ singular: 'Atributo', gender: 'M' }" :acciones-extra="accionesExtra" />

    <section v-if="atributo" class="card card-body mt-3" aria-label="Valores del atributo">
      <div class="d-flex justify-content-between flex-wrap gap-2 mb-2">
        <h2 class="h5 mb-0">Valores de {{ atributo.nombre }}</h2>
        <div class="d-flex gap-2">
          <button v-if="puedeCrear" type="button" class="btn btn-sm btn-success" @click="abrir(null)">Nuevo valor</button>
          <button type="button" class="btn btn-sm btn-outline-secondary" @click="atributo = null">Cerrar</button>
        </div>
      </div>
      <form v-if="editando !== undefined" class="row g-2 align-items-end mb-2" data-test="form-valor" @submit.prevent="guardar">
        <div class="col-12 col-md-4">
          <label for="val-valor" class="form-label">Valor</label>
          <input id="val-valor" v-model.trim="f.valor" class="form-control" required maxlength="100" />
        </div>
        <div v-if="atributo.tipo === 'color'" class="col-4 col-md-2">
          <label for="val-color" class="form-label">Color</label>
          <input id="val-color" v-model="f.color_hex" type="color" class="form-control form-control-color" />
        </div>
        <div class="col-4 col-md-2">
          <label for="val-orden" class="form-label">Orden</label>
          <input id="val-orden" v-model.number="f.orden" type="number" min="0" step="1" required class="form-control" />
        </div>
        <div class="col-auto">
          <button type="submit" class="btn btn-primary" :disabled="enviando">Guardar</button>
          <button type="button" class="btn btn-link" @click="editando = undefined">Cancelar</button>
        </div>
        <ErroresFormulario :error="error" />
      </form>
      <TablaAdmin :key="atributo.id" nombre="atributo-valores" :columnas="columnas" :filas="valores" :acciones="accionesValores" />
    </section>
  </div>
</template>
