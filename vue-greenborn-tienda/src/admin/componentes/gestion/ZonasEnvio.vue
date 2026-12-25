<script setup>
// Zonas de envío: listado y formulario. Los rangos de códigos postales se escriben uno por línea.
import { computed, onMounted, reactive, ref } from 'vue'
import { GbMoneyInput } from '@greenborn/vue-greenborn-money-input'
import '@greenborn/vue-greenborn-money-input/style.css'
import { useTienda } from '../../../core/contexto.js'
import { useAvisos } from '../../../core/avisos.js'
import EstadoCarga from '../../../componentes/EstadoCarga.vue'
import TablaAdmin from '../catalogo/TablaAdmin.vue'
import ErroresFormulario from '../catalogo/ErroresFormulario.vue'
import { errorFormulario, useEnvio } from '../catalogo/formulario.js'
import { useRecurso } from './useRecurso.js'
import { precio, vacioANulo } from './util.js'

const { http, sso, config } = useTienda()
const avisos = useAvisos()
const { enviando, error: errorEnvio, enviar } = useEnvio('no se pudo guardar la zona')
const metodos = ref([])
const form = ref(null)

const { datos, cargando, error, cargar } = useRecurso('no se pudieron cargar las zonas', async () => {
  const [zonas, lista] = await Promise.all([
    http.get('/admin/envios/zonas'),
    http.get('/admin/envios/metodos/list', { params: { pageSize: 500, sortField: 'nombre', sortOrder: 'asc' } }),
  ])
  metodos.value = lista.rows.filter((m) => m.tipo === 'zona')
  return zonas
})
onMounted(cargar)

const nombreMetodo = (id) => {
  const metodo = metodos.value.find((m) => m.id === id)
  return metodo === undefined ? `#${id}` : metodo.nombre
}
const columnas = [
  { field: 'metodo', headerName: 'Método', texto: (z) => nombreMetodo(z.metodo_id) },
  { field: 'nombre', headerName: 'Zona' },
  { field: 'costo', headerName: 'Costo', texto: (z) => precio(z.costo_cent, config.region) },
  { field: 'gratis', headerName: 'Gratis desde', texto: (z) => precio(z.gratis_desde_cent, config.region) },
  { field: 'rangos', headerName: 'Códigos postales', texto: (z) => z.rangos.map((r) => `${r.cp_desde}-${r.cp_hasta}`).join(', ') },
  { field: 'activa', headerName: 'Activa', texto: (z) => (z.activa ? 'Sí' : 'No') },
]

const pesos = (cent) => (cent === null || cent === undefined ? null : cent / 100)
const centavos = (valor) => (valor === null ? null : Math.round(valor * 100))

async function abrir(zona) {
  errorEnvio.value = null
  // Los métodos pueden haber cambiado desde que se abrió la vista.
  await cargar()
  form.value = reactive(zona === null
    ? { id: null, metodo_id: null, nombre: '', costo: null, gratis: null, peso_maximo_g: '', plazo_texto: '', orden: 0, activa: true, rangos: '' }
    : {
      id: zona.id, metodo_id: zona.metodo_id, nombre: zona.nombre, costo: pesos(zona.costo_cent), gratis: pesos(zona.gratis_desde_cent),
      peso_maximo_g: zona.peso_maximo_g === null ? '' : zona.peso_maximo_g,
      plazo_texto: zona.plazo_texto === null ? '' : zona.plazo_texto,
      orden: zona.orden, activa: zona.activa, rangos: zona.rangos.map((r) => `${r.cp_desde}-${r.cp_hasta}`).join('\n'),
    })
}

/** "1000-1499" o "2000" por línea (o separados por coma). */
function leerRangos(texto) {
  const partes = texto.split(/[\n,;]/).map((p) => p.trim()).filter((p) => p !== '')
  if (partes.length === 0) throw errorFormulario('Cargá al menos un código postal o rango.')
  return partes.map((parte) => {
    const limites = parte.split('-').map((p) => p.trim())
    if (limites.length > 2 || limites.includes('')) throw errorFormulario(`Rango inválido: ${parte}`)
    return { cp_desde: limites[0], cp_hasta: limites[limites.length - 1] }
  })
}

async function guardar() {
  const f = form.value
  const bien = await enviar(async () => {
    if (f.metodo_id === null) throw errorFormulario('Elegí el método de envío.')
    if (f.costo === null) throw errorFormulario('Indicá el costo (puede ser 0).')
    const cuerpo = {
      metodo_id: f.metodo_id, nombre: f.nombre.trim(), costo_cent: centavos(f.costo), gratis_desde_cent: centavos(f.gratis),
      peso_maximo_g: f.peso_maximo_g === '' ? null : Number(f.peso_maximo_g), plazo_texto: vacioANulo(f.plazo_texto),
      orden: Number(f.orden), activa: f.activa, rangos: leerRangos(f.rangos),
    }
    if (f.id === null) await http.post('/admin/envios/zonas', cuerpo)
    else await http.put(`/admin/envios/zonas/${f.id}`, cuerpo)
  })
  if (!bien) return
  form.value = null
  avisos.exito('Zona guardada')
  await cargar()
}

function eliminar(zona) {
  avisos.confirmar({
    titulo: 'Eliminar zona',
    texto: `¿Eliminar la zona "${zona.nombre}"?`,
    peligro: true,
    alConfirmar: async () => {
      try {
        await http.delete(`/admin/envios/zonas/${zona.id}`)
        await cargar()
      } catch (e) {
        avisos.error(e, 'no se pudo eliminar la zona')
      }
    },
  })
}

const acciones = computed(() => [
  ...(sso.tienePermiso('tienda_envios.editar') ? [{ key: 'editar', label: 'Editar', severity: 'outline-warning', onClick: abrir }] : []),
  ...(sso.tienePermiso('tienda_envios.eliminar') ? [{ key: 'eliminar', label: 'Eliminar', severity: 'outline-danger', onClick: eliminar }] : []),
])
</script>

<template>
  <section aria-label="Zonas de envío">
    <div class="d-flex align-items-center justify-content-between mb-2">
      <h2 class="h5 mb-0">Zonas</h2>
      <button v-if="sso.tienePermiso('tienda_envios.crear')" type="button" class="btn btn-sm btn-success" @click="abrir(null)">Nueva zona</button>
    </div>

    <form v-if="form" class="card card-body mb-3" @submit.prevent="guardar">
      <div class="row g-2">
        <div class="col-sm-6">
          <label class="form-label" for="zona-metodo">Método (por zona)</label>
          <select id="zona-metodo" v-model="form.metodo_id" class="form-select">
            <option :value="null">Elegir…</option>
            <option v-for="m in metodos" :key="m.id" :value="m.id">{{ m.nombre }}</option>
          </select>
        </div>
        <div class="col-sm-6">
          <label class="form-label" for="zona-nombre">Nombre</label>
          <input id="zona-nombre" v-model="form.nombre" class="form-control" maxlength="100" required />
        </div>
        <div class="col-sm-6">
          <label class="form-label" for="zona-costo">Costo</label>
          <GbMoneyInput id="zona-costo" v-model="form.costo" aria-label="Costo" />
        </div>
        <div class="col-sm-6">
          <label class="form-label" for="zona-gratis">Gratis desde (vacío: nunca)</label>
          <GbMoneyInput id="zona-gratis" v-model="form.gratis" aria-label="Gratis desde" />
        </div>
        <div class="col-sm-4">
          <label class="form-label" for="zona-peso">Peso máximo (g)</label>
          <input id="zona-peso" v-model="form.peso_maximo_g" type="number" min="0" step="1" class="form-control" />
        </div>
        <div class="col-sm-4">
          <label class="form-label" for="zona-plazo">Plazo</label>
          <input id="zona-plazo" v-model="form.plazo_texto" class="form-control" maxlength="100" />
        </div>
        <div class="col-sm-4">
          <label class="form-label" for="zona-orden">Orden</label>
          <input id="zona-orden" v-model="form.orden" type="number" step="1" class="form-control" />
        </div>
        <div class="col-12">
          <label class="form-label" for="zona-rangos">Códigos postales (uno o un rango "desde-hasta" por línea)</label>
          <textarea id="zona-rangos" v-model="form.rangos" class="form-control" rows="4" required></textarea>
        </div>
      </div>
      <div class="form-check my-2">
        <input id="zona-activa" v-model="form.activa" type="checkbox" class="form-check-input" />
        <label class="form-check-label" for="zona-activa">Activa</label>
      </div>
      <ErroresFormulario :error="errorEnvio" />
      <div class="d-flex gap-2">
        <button type="submit" class="btn btn-sm btn-primary" :disabled="enviando">Guardar</button>
        <button type="button" class="btn btn-sm btn-outline-secondary" @click="form = null">Cancelar</button>
      </div>
    </form>

    <EstadoCarga :cargando="cargando && datos === null" :error="error" @reintentar="cargar">
      <TablaAdmin v-if="datos !== null" nombre="zonas" :columnas="columnas" :filas="datos" :acciones="acciones" />
    </EstadoCarga>
  </section>
</template>
