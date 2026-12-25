<script setup>
import { computed, reactive, ref } from 'vue'
import { useTienda } from '../../../../core/contexto.js'
import { useAvisos } from '../../../../core/avisos.js'
import TablaAdmin from '../TablaAdmin.vue'
import ErroresFormulario from '../ErroresFormulario.vue'
import { useEnvio } from '../formulario.js'
import { textoVariante } from './textos.js'

const props = defineProps({
  producto: { type: Object, required: true },
  atributos: { type: Array, required: true },
  puedeEditar: { type: Boolean, required: true },
})
const emit = defineEmits(['guardado'])
const { http } = useTienda()
const avisos = useAvisos()

const propios = computed(() => props.producto.atributo_ids
  .map((id) => props.atributos.find((a) => a.id === id))
  .filter(Boolean))

const columnas = [
  { field: 'sku', headerName: 'SKU' },
  { field: 'combinacion', headerName: 'Variante', texto: (v) => textoVariante(v, propios.value) },
  { field: 'codigo_barras', headerName: 'Código de barras' },
  { field: 'activa', headerName: 'Activa', texto: (v) => (v.activa ? 'Sí' : 'No') },
  { field: 'stock_fisico', headerName: 'Stock' },
  { field: 'stock_minimo', headerName: 'Stock mínimo' },
  { field: 'peso_g', headerName: 'Peso (g)' },
]

const editando = ref(undefined)
const f = reactive({})
const { enviando, error, enviar } = useEnvio('no se pudo guardar la variante')

function abrir(v) {
  error.value = null
  editando.value = v
  const valores = {}
  for (const a of propios.value) {
    const actual = v === null ? undefined : a.valores.find((x) => v.valor_ids.includes(x.id))
    valores[a.id] = actual === undefined ? '' : actual.id
  }
  Object.assign(f, v === null
    ? { sku: '', codigo_barras: '', activa: true, stock_minimo: 0, peso_g: '', valores }
    : { sku: v.sku, codigo_barras: v.codigo_barras === null ? '' : v.codigo_barras, activa: v.activa, stock_minimo: v.stock_minimo, peso_g: v.peso_g === null ? '' : v.peso_g, valores })
}

async function guardar() {
  const base = `/admin/productos/${props.producto.id}/variantes`
  const cuerpo = {
    sku: f.sku,
    codigo_barras: f.codigo_barras === '' ? null : f.codigo_barras,
    activa: f.activa,
    stock_minimo: f.stock_minimo,
    peso_g: f.peso_g === '' ? null : f.peso_g,
    valor_ids: propios.value.map((a) => f.valores[a.id]),
  }
  const bien = await enviar(() => (editando.value === null
    ? http.post(base, cuerpo)
    : http.put(`${base}/${editando.value.id}`, cuerpo)))
  if (bien) {
    editando.value = undefined
    avisos.exito('Variante guardada.')
    emit('guardado')
  }
}

function eliminar(v) {
  avisos.confirmar({
    titulo: 'Eliminar variante',
    texto: `¿Eliminar la variante ${v.sku}?`,
    peligro: true,
    alConfirmar: async () => {
      try {
        await http.delete(`/admin/productos/${props.producto.id}/variantes/${v.id}`)
        emit('guardado')
      } catch (e) {
        avisos.error(e, 'no se pudo eliminar la variante')
      }
    },
  })
}

const acciones = props.puedeEditar ? [
  { key: 'editar', label: 'Editar', severity: 'outline-primary', onClick: abrir },
  { key: 'eliminar', label: 'Eliminar', severity: 'outline-danger', onClick: eliminar },
] : []
</script>

<template>
  <div>
    <button v-if="puedeEditar" type="button" class="btn btn-success mb-2" @click="abrir(null)">Nueva variante</button>
    <form v-if="editando !== undefined" class="card card-body mb-3" data-test="form-variante" @submit.prevent="guardar">
      <h2 class="h6">{{ editando === null ? 'Nueva variante' : 'Editar variante' }}</h2>
      <div class="row g-2">
        <div class="col-12 col-md-3">
          <label for="v-sku" class="form-label">SKU</label>
          <input id="v-sku" v-model.trim="f.sku" class="form-control" required maxlength="80" />
        </div>
        <div class="col-12 col-md-3">
          <label for="v-barras" class="form-label">Código de barras</label>
          <input id="v-barras" v-model.trim="f.codigo_barras" class="form-control" maxlength="80" />
        </div>
        <div v-for="a in propios" :key="a.id" class="col-6 col-md-3">
          <label :for="`v-atr-${a.id}`" class="form-label">{{ a.nombre }}</label>
          <select :id="`v-atr-${a.id}`" v-model="f.valores[a.id]" class="form-select" required>
            <option value="" disabled>Elegir</option>
            <option v-for="x in a.valores" :key="x.id" :value="x.id">{{ x.valor }}</option>
          </select>
        </div>
        <div class="col-6 col-md-2">
          <label for="v-minimo" class="form-label">Stock mínimo</label>
          <input id="v-minimo" v-model.number="f.stock_minimo" type="number" min="0" step="1" required class="form-control" />
        </div>
        <div class="col-6 col-md-2">
          <label for="v-peso" class="form-label">Peso (g)</label>
          <input id="v-peso" v-model.number="f.peso_g" type="number" min="0" step="1" class="form-control" />
        </div>
        <div class="col-6 col-md-2 form-check align-self-end">
          <input id="v-activa" v-model="f.activa" type="checkbox" class="form-check-input" />
          <label for="v-activa" class="form-check-label">Activa</label>
        </div>
      </div>
      <ErroresFormulario :error="error" />
      <div class="d-flex gap-2 mt-2">
        <button type="submit" class="btn btn-primary" :disabled="enviando">Guardar</button>
        <button type="button" class="btn btn-outline-secondary" @click="editando = undefined">Cancelar</button>
      </div>
    </form>
    <TablaAdmin nombre="variantes" :columnas="columnas" :filas="producto.variantes" :acciones="acciones" />
    <p class="form-text">El stock se ajusta desde la sección Stock.</p>
  </div>
</template>
