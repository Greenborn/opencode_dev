<script setup>
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useModal } from '@greenborn/vue-greenborn-modal-manager'
import { useTienda } from '../../core/contexto.js'
import { useAvisos } from '../../core/avisos.js'
import TablaAdmin from '../componentes/catalogo/TablaAdmin.vue'
import FormLista from '../componentes/catalogo/FormLista.vue'

const { http, sso } = useTienda()
const avisos = useAvisos()
const router = useRouter()
const { mostrar_modal } = useModal()
const puedeEditar = sso.tienePermiso('tienda_precios.editar')

const listas = ref(null)
const version = ref(0)

async function cargar() {
  try {
    listas.value = await http.get('/admin/listas-precios')
    version.value += 1
  } catch (e) {
    avisos.error(e, 'no se pudieron cargar las listas de precios')
  }
}
onMounted(cargar)

function abrirFormulario(lista) {
  const guardar = async (datos) => {
    if (lista === null) await http.post('/admin/listas-precios', datos)
    else await http.put(`/admin/listas-precios/${lista.id}`, datos)
    await cargar()
  }
  mostrar_modal(FormLista, lista === null ? 'Nueva lista de precios' : 'Editar lista de precios', { lista, guardar }, { size: 'md' })
}

function eliminar(lista) {
  if (lista.es_predeterminada) {
    avisos.advertencia('No se puede eliminar la lista predeterminada. Marcá otra como predeterminada primero.')
    return
  }
  avisos.confirmar({
    titulo: 'Eliminar lista de precios',
    texto: `¿Eliminar la lista "${lista.nombre}"? Se borran sus precios y los clientes que la tengan asignada pasan a la predeterminada.`,
    peligro: true,
    alConfirmar: async () => {
      try {
        await http.delete(`/admin/listas-precios/${lista.id}`)
        await cargar()
      } catch (e) {
        avisos.error(e, 'no se pudo eliminar la lista de precios')
      }
    },
  })
}

const columnas = [
  { field: 'codigo', headerName: 'Código' },
  { field: 'nombre', headerName: 'Nombre' },
  { field: 'activa', headerName: 'Activa', texto: (l) => (l.activa ? 'Sí' : 'No') },
  { field: 'predeterminada', headerName: 'Predeterminada', texto: (l) => (l.es_predeterminada ? 'Sí' : 'No') },
]
const acciones = [
  { key: 'precios', label: 'Precios', severity: 'outline-secondary', onClick: (l) => router.push({ name: 'admin-precios', query: { lista: l.id } }) },
  ...(puedeEditar
    ? [
        { key: 'editar', label: 'Editar', severity: 'outline-primary', onClick: abrirFormulario },
        { key: 'eliminar', label: 'Eliminar', severity: 'outline-danger', onClick: eliminar },
      ]
    : []),
]
</script>

<template>
  <div class="container-fluid py-3">
    <h1 class="h4">Listas de precios</h1>
    <button v-if="puedeEditar" type="button" class="btn btn-primary btn-sm mb-2" @click="abrirFormulario(null)">Nueva lista</button>
    <TablaAdmin v-if="listas !== null" :key="version" nombre="listas-precios" :columnas="columnas" :filas="listas" :acciones="acciones" />
  </div>
</template>
