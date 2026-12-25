<script setup>
// Filtrar -> simular -> aplicar -> revertir.
import { computed, reactive, ref, watch } from 'vue'
import { GbMoneyInput } from '@greenborn/vue-greenborn-money-input'
import '@greenborn/vue-greenborn-money-input/style.css'
import { useTienda } from '../../../core/contexto.js'
import { useAvisos } from '../../../core/avisos.js'
import { formatearFecha, formatearPrecio } from '../../../core/formato.js'
import TablaAdmin from './TablaAdmin.vue'
import ErroresFormulario from './ErroresFormulario.vue'
import { errorFormulario, useEnvio } from './formulario.js'
import { aCentesimos } from './util.js'

const props = defineProps({
  listaId: { type: Number, required: true },
  categorias: { type: Array, required: true },
  marcas: { type: Array, required: true },
})
const emit = defineEmits(['cambiado'])
const { http, config } = useTienda()
const avisos = useAvisos()

const f = reactive({ q: '', categoria_id: '', marca_id: '', tipo: 'porcentaje', sentido: 'subir', valor: null, redondeo: '', tachado: 'mantener' })
const simulacion = ref(null)
let cuerpoSimulado = null
const lotes = ref(null)
const { enviando, error, enviar } = useEnvio('actualización masiva de precios')

// Cualquier cambio invalida la simulación: solo se aplica lo que se vio.
watch(f, () => { simulacion.value = null })
watch(() => f.tipo, () => { f.valor = null })

function cuerpo() {
  const filtro = {}
  for (const clave of ['q', 'categoria_id', 'marca_id']) if (f[clave] !== '') filtro[clave] = f[clave]
  let valor = aCentesimos(f.valor)
  if (valor === null) throw errorFormulario('Ingresá el valor del cambio.')
  if (f.tipo !== 'fijar' && f.sentido === 'bajar') valor = -valor
  const operacion = { tipo: f.tipo, valor, tachado: f.tachado }
  if (f.redondeo !== '') operacion.redondeo_cent = f.redondeo
  return { lista_id: props.listaId, filtro, operacion }
}

const simular = () => enviar(async () => {
  cuerpoSimulado = cuerpo()
  simulacion.value = await http.post('/admin/precios/masivo/previsualizar', cuerpoSimulado)
})

function aplicar() {
  avisos.confirmar({
    titulo: 'Aplicar cambio de precios',
    texto: `Se van a modificar ${simulacion.value.total} precios. ¿Continuar?`,
    alConfirmar: () => enviar(async () => {
      const r = await http.post('/admin/precios/masivo/aplicar', { ...cuerpoSimulado, huella: simulacion.value.huella })
      simulacion.value = null
      avisos.exito(`Se actualizaron ${r.total} precios.`)
      emit('cambiado')
      if (lotes.value) lotes.value.recargar()
    }),
  })
}

async function revertirLote(lote, omitir_modificados) {
  try {
    const r = await http.post(`/admin/precios/masivo/lotes/${lote.lote_id}/revertir`, { omitir_modificados })
    avisos.exito(`Se revirtieron ${r.revertidos} precios; ${r.omitidos.length} omitidos.`)
    emit('cambiado')
    lotes.value.recargar()
  } catch (e) {
    if (e.codigo !== 'LOTE_MODIFICADO') {
      avisos.error(e, 'no se pudo revertir el lote')
      return
    }
    console.warn('[tienda] el lote tiene precios modificados:', e)
    avisos.confirmar({
      titulo: 'Hay precios modificados',
      texto: 'Algunos precios cambiaron después del lote. ¿Revertir solo los que siguen iguales?',
      peligro: true,
      alConfirmar: () => revertirLote(lote, true),
    })
  }
}

function revertir(lote) {
  if (lote.revertido_en !== null) {
    avisos.info('Ese lote ya fue revertido.')
    return
  }
  avisos.confirmar({
    titulo: 'Revertir lote',
    texto: `¿Restaurar los ${lote.total} precios anteriores de este lote?`,
    peligro: true,
    alConfirmar: () => revertirLote(lote, false),
  })
}

const cargarLotes = (pagina) => http.get('/admin/precios/masivo/lotes', { params: pagina })
const dinero = (cent) => (cent === null ? 'Sin precio' : formatearPrecio(cent, config.region))
const columnas = [
  { field: 'nombre', headerName: 'Producto' },
  { field: 'variante_texto', headerName: 'Variante' },
  { field: 'sku', headerName: 'SKU' },
  { field: 'anterior', headerName: 'Precio actual', texto: (c) => dinero(c.anterior_cent) },
  { field: 'nuevo', headerName: 'Precio nuevo', texto: (c) => dinero(c.nuevo_cent) },
]
const filas = computed(() => (simulacion.value === null ? [] : simulacion.value.items))
const columnasOmitidos = [
  { field: 'nombre', headerName: 'Producto' },
  { field: 'sku', headerName: 'SKU' },
  { field: 'motivo', headerName: 'Motivo' },
]
const columnasLotes = [
  { field: 'creado_en', headerName: 'Fecha', texto: (l) => formatearFecha(l.creado_en, config.region) },
  { field: 'operacion', headerName: 'Operación', texto: (l) => `${l.operacion.tipo} ${l.operacion.valor / 100}` },
  { field: 'total', headerName: 'Precios' },
  { field: 'estado', headerName: 'Estado', texto: (l) => (l.revertido_en === null ? 'Aplicado' : 'Revertido') },
]
const accionesLotes = [{ key: 'revertir', label: 'Revertir', severity: 'outline-danger', onClick: revertir }]
const verLotes = ref(false)
</script>

<template>
  <section class="card card-body" aria-label="Actualización masiva de precios">
    <h2 class="h5">Actualización masiva</h2>
    <form data-test="form-masivo" @submit.prevent="simular">
      <div class="row g-2">
        <div class="col-12 col-md-4">
          <label for="m-q" class="form-label">Nombre o SKU contiene</label>
          <input id="m-q" v-model.trim="f.q" class="form-control" maxlength="100" />
        </div>
        <div class="col-6 col-md-4">
          <label for="m-categoria" class="form-label">Categoría</label>
          <select id="m-categoria" v-model="f.categoria_id" class="form-select">
            <option value="">Todas</option>
            <option v-for="c in categorias" :key="c.id" :value="c.id">{{ c.etiqueta }}</option>
          </select>
        </div>
        <div class="col-6 col-md-4">
          <label for="m-marca" class="form-label">Marca</label>
          <select id="m-marca" v-model="f.marca_id" class="form-select">
            <option value="">Todas</option>
            <option v-for="m in marcas" :key="m.id" :value="m.id">{{ m.nombre }}</option>
          </select>
        </div>
        <div class="col-6 col-md-3">
          <label for="m-tipo" class="form-label">Operación</label>
          <select id="m-tipo" v-model="f.tipo" class="form-select">
            <option value="porcentaje">Porcentaje</option>
            <option value="monto">Monto</option>
            <option value="fijar">Fijar precio</option>
          </select>
        </div>
        <div v-if="f.tipo !== 'fijar'" class="col-6 col-md-2">
          <label for="m-sentido" class="form-label">Sentido</label>
          <select id="m-sentido" v-model="f.sentido" class="form-select">
            <option value="subir">Subir</option>
            <option value="bajar">Bajar</option>
          </select>
        </div>
        <div class="col-6 col-md-3">
          <label for="m-valor" class="form-label">{{ f.tipo === 'porcentaje' ? 'Porcentaje' : 'Importe' }}</label>
          <input v-if="f.tipo === 'porcentaje'" id="m-valor" v-model.number="f.valor" type="number" min="0" step="0.01" class="form-control" />
          <GbMoneyInput v-else id="m-valor" v-model="f.valor" aria-label="Importe" />
        </div>
        <div class="col-6 col-md-2">
          <label for="m-redondeo" class="form-label">Redondear a</label>
          <select id="m-redondeo" v-model="f.redondeo" class="form-select">
            <option value="">Sin redondeo</option>
            <option :value="100">1</option>
            <option :value="1000">10</option>
            <option :value="10000">100</option>
          </select>
        </div>
        <div class="col-6 col-md-2">
          <label for="m-tachado" class="form-label">Precio tachado</label>
          <select id="m-tachado" v-model="f.tachado" class="form-select">
            <option value="mantener">Mantener</option>
            <option value="anterior">Usar el anterior</option>
            <option value="borrar">Borrar</option>
          </select>
        </div>
      </div>
      <ErroresFormulario :error="error" />
      <button type="submit" class="btn btn-outline-primary mt-2" :disabled="enviando">Simular</button>
    </form>

    <div v-if="simulacion" class="mt-3" data-test="simulacion">
      <p role="status">{{ simulacion.total }} precios a modificar, {{ simulacion.omitidos.length }} omitidos.</p>
      <TablaAdmin nombre="masivo-simulacion" clave="variante_id" :columnas="columnas" :filas="filas" />
      <details v-if="simulacion.omitidos.length" class="my-2">
        <summary>Ver omitidos</summary>
        <TablaAdmin nombre="masivo-omitidos" clave="variante_id" :columnas="columnasOmitidos" :filas="simulacion.omitidos" />
      </details>
      <button type="button" class="btn btn-primary mt-2" data-test="aplicar" :disabled="enviando || simulacion.total === 0" @click="aplicar">Aplicar</button>
    </div>

    <div class="mt-3">
      <button type="button" class="btn btn-link p-0" :aria-expanded="verLotes" @click="verLotes = !verLotes">Cambios aplicados (revertir)</button>
      <TablaAdmin v-if="verLotes" ref="lotes" nombre="masivo-lotes" clave="lote_id" :columnas="columnasLotes" :cargar="cargarLotes"
        :acciones="accionesLotes" />
    </div>
  </section>
</template>
