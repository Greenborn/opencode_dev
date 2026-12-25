<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useTienda } from '../../core/contexto.js'
import { useAvisos } from '../../core/avisos.js'
import EstadoCarga from '../../componentes/EstadoCarga.vue'
import { ETIQUETAS_ESTADO, ETIQUETAS_PAGO } from '../../componentes/EstadoPedido.vue'
import TablaAdmin from '../componentes/catalogo/TablaAdmin.vue'
import ErroresFormulario from '../componentes/catalogo/ErroresFormulario.vue'
import { useEnvio } from '../componentes/catalogo/formulario.js'
import { useRecurso } from '../componentes/gestion/useRecurso.js'
import { fecha, precio, unir, vacioANulo } from '../componentes/gestion/util.js'

const { http, sso, config } = useTienda()
const avisos = useAvisos()
const route = useRoute()
const router = useRouter()
const conPedidos = config.venta.modo !== 'catalogo'
const listas = ref(null)
const form = reactive({ nombre: '', apellido: '', telefono: '', lista_precio_id: null, notas_internas: '' })
const { enviando, error: errorEnvio, enviar } = useEnvio('no se pudo guardar el cliente')

const texto = (valor) => (valor === null || valor === undefined ? '' : valor)
function llenar(c) {
  Object.assign(form, {
    nombre: texto(c.nombre), apellido: texto(c.apellido), telefono: texto(c.telefono),
    lista_precio_id: c.lista_precio_id, notas_internas: texto(c.notas_internas),
  })
}

const { datos: cliente, cargando, error, cargar } = useRecurso('no se pudo cargar el cliente', async () => {
  const c = await http.get(`/admin/clientes/${route.params.id}`)
  llenar(c)
  return c
})

async function cargarListas() {
  if (!sso.tienePermiso('tienda_precios.ver')) return
  try {
    listas.value = await http.get('/admin/listas-precios')
  } catch (e) {
    avisos.error(e, 'no se pudieron cargar las listas de precios')
  }
}
cargarListas()

watch(() => route.params.id, (id) => {
  if (id === undefined) return
  cliente.value = null
  cargar()
}, { immediate: true })

const editable = computed(() => sso.tienePermiso('tienda_clientes.editar') && !cliente.value.anonimizado_en)

async function guardar() {
  const cuerpo = {
    nombre: vacioANulo(form.nombre), apellido: vacioANulo(form.apellido), telefono: vacioANulo(form.telefono),
    notas_internas: vacioANulo(form.notas_internas),
  }
  // Sin la lista cargada no se toca la asignada.
  if (listas.value !== null) cuerpo.lista_precio_id = form.lista_precio_id
  const bien = await enviar(async () => {
    cliente.value = await http.put(`/admin/clientes/${route.params.id}`, cuerpo)
    llenar(cliente.value)
  })
  if (bien) avisos.exito('Cliente guardado')
}

const etiqueta = (tabla, valor) => (Object.hasOwn(tabla, valor) ? tabla[valor][0] : valor)
const columnasDomicilios = [
  { field: 'alias', headerName: 'Alias' },
  { field: 'destinatario', headerName: 'Destinatario' },
  { field: 'direccion', headerName: 'Dirección', texto: (d) => unir([d.calle, d.numero, d.piso, d.depto]) },
  { field: 'localidad', headerName: 'Localidad', texto: (d) => unir([d.codigo_postal, d.localidad, d.provincia], ', ') },
  { field: 'predeterminado', headerName: 'Predeterminado', texto: (d) => (d.predeterminado ? 'Sí' : 'No') },
]
const columnasPedidos = [
  { field: 'codigo', headerName: 'Pedido' },
  { field: 'fecha', headerName: 'Fecha', texto: (p) => fecha(p.creado_en, config.region) },
  { field: 'estado', headerName: 'Estado', texto: (p) => etiqueta(ETIQUETAS_ESTADO, p.estado) },
  { field: 'estado_pago', headerName: 'Pago', texto: (p) => etiqueta(ETIQUETAS_PAGO, p.estado_pago) },
  { field: 'total', headerName: 'Total', texto: (p) => precio(p.total_cent, config.region) },
]
const accionesPedidos = conPedidos && sso.tienePermiso('tienda_pedidos.ver')
  ? [{ key: 'ver', label: 'Ver', severity: 'outline-primary', onClick: (p) => router.push({ name: 'admin-pedido', params: { id: p.id } }) }]
  : []
</script>

<template>
  <div class="container-fluid py-3">
    <p class="mb-1"><RouterLink :to="{ name: 'admin-clientes' }">Volver a clientes</RouterLink></p>
    <EstadoCarga :cargando="cargando && cliente === null" :error="error" @reintentar="cargar">
      <template v-if="cliente">
        <h1 class="h4 text-break">{{ cliente.email }}</h1>
        <p class="text-body-secondary">Alta: {{ fecha(cliente.creado_en, config.region) }} · {{ cliente.email_verificado_en ? 'Email verificado' : 'Email sin verificar' }}</p>
        <div v-if="cliente.anonimizado_en" class="alert alert-secondary">El cliente pidió la baja: sus datos están anonimizados.</div>

        <form class="card card-body mb-3" @submit.prevent="guardar">
          <fieldset :disabled="!editable">
            <legend class="h6">Datos</legend>
            <div class="row g-2">
              <div class="col-sm-4">
                <label class="form-label" for="cliente-nombre">Nombre</label>
                <input id="cliente-nombre" v-model.trim="form.nombre" class="form-control" maxlength="100" />
              </div>
              <div class="col-sm-4">
                <label class="form-label" for="cliente-apellido">Apellido</label>
                <input id="cliente-apellido" v-model.trim="form.apellido" class="form-control" maxlength="100" />
              </div>
              <div class="col-sm-4">
                <label class="form-label" for="cliente-telefono">Teléfono</label>
                <input id="cliente-telefono" v-model.trim="form.telefono" type="tel" class="form-control" maxlength="40" />
              </div>
              <div v-if="listas !== null" class="col-sm-4">
                <label class="form-label" for="cliente-lista">Lista de precios</label>
                <select id="cliente-lista" v-model="form.lista_precio_id" class="form-select">
                  <option :value="null">Predeterminada</option>
                  <option v-for="l in listas" :key="l.id" :value="l.id">{{ l.nombre }}</option>
                </select>
              </div>
              <div class="col-12">
                <label class="form-label" for="cliente-notas">Notas internas</label>
                <textarea id="cliente-notas" v-model="form.notas_internas" class="form-control" rows="3" maxlength="2000"></textarea>
              </div>
            </div>
            <ErroresFormulario class="mt-2" :error="errorEnvio" />
            <button v-if="editable" type="submit" class="btn btn-sm btn-primary mt-2" :disabled="enviando">Guardar</button>
          </fieldset>
        </form>

        <h2 class="h6">Domicilios</h2>
        <TablaAdmin nombre="cliente-domicilios" :columnas="columnasDomicilios" :filas="cliente.domicilios" />
        <template v-if="conPedidos">
          <h2 class="h6 mt-3">Últimos pedidos</h2>
          <TablaAdmin nombre="cliente-pedidos" :columnas="columnasPedidos" :filas="cliente.pedidos" :acciones="accionesPedidos" />
        </template>
      </template>
    </EstadoCarga>
  </div>
</template>
