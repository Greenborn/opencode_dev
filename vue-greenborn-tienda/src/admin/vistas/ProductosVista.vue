<script setup>
import { reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useTienda } from '../../core/contexto.js'
import { useAvisos } from '../../core/avisos.js'
import BotonExportar from '../componentes/BotonExportar.vue'
import TablaAdmin from '../componentes/catalogo/TablaAdmin.vue'
import FiltrosPanel from '../componentes/catalogo/FiltrosPanel.vue'
import ErroresFormulario from '../componentes/catalogo/ErroresFormulario.vue'
import { useListas } from '../componentes/catalogo/useListas.js'
import { useEnvio } from '../componentes/catalogo/formulario.js'

const { http, sso } = useTienda()
const router = useRouter()
const avisos = useAvisos()
const { categorias, marcas } = useListas()
const puedeCrear = sso.tienePermiso('tienda_productos.crear')

const filtros = ref({})
const estado = ref('')
const version = ref(0)
const tabla = ref(null)

function filtrar(criterios) {
  filtros.value = estado.value === '' ? criterios : { ...criterios, estado: estado.value }
  version.value += 1
}
const cargar = (pagina) => http.get('/admin/productos', { params: { ...filtros.value, ...pagina } })

const columnas = [
  { field: 'nombre', headerName: 'Producto' },
  { field: 'marca_nombre', headerName: 'Marca' },
  { field: 'estado', headerName: 'Estado' },
  { field: 'modo_venta', headerName: 'Venta' },
  { field: 'variantes_total', headerName: 'Variantes' },
  { field: 'stock_fisico', headerName: 'Stock' },
  { field: 'destacado', headerName: 'Destacado', texto: (p) => (p.destacado ? 'Sí' : 'No') },
]

const editar = (p) => router.push({ name: 'admin-producto', params: { id: p.id } })
function eliminar(p) {
  avisos.confirmar({
    titulo: 'Eliminar producto',
    texto: `¿Eliminar "${p.nombre}"? Si tiene movimientos o ventas se archivará.`,
    peligro: true,
    alConfirmar: async () => {
      try {
        const r = await http.delete(`/admin/productos/${p.id}`)
        avisos.exito(r.archivado ? 'El producto tenía historial y se archivó.' : 'Producto eliminado.')
        tabla.value.recargar()
      } catch (error) {
        avisos.error(error, 'no se pudo eliminar el producto')
      }
    },
  })
}
const acciones = [{ key: 'editar', label: 'Editar', severity: 'outline-primary', onClick: editar }]
if (sso.tienePermiso('tienda_productos.eliminar')) acciones.push({ key: 'eliminar', label: 'Eliminar', severity: 'outline-danger', onClick: eliminar })

const alta = ref(false)
const nuevo = reactive({ nombre: '', sku: '' })
const { enviando, error, enviar } = useEnvio('no se pudo crear el producto')
async function crear() {
  await enviar(async () => {
    const cuerpo = { nombre: nuevo.nombre }
    if (nuevo.sku !== '') cuerpo.sku = nuevo.sku
    const creado = await http.post('/admin/productos', cuerpo)
    await editar(creado)
  })
}
</script>

<template>
  <div class="container-fluid py-3">
    <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
      <h1 class="h4 mb-0">Productos</h1>
      <div class="d-flex flex-wrap gap-2">
        <BotonExportar recurso="productos" permiso="tienda_productos.ver" :filtros="() => filtros" />
        <button v-if="puedeCrear" type="button" class="btn btn-success" :aria-expanded="alta" @click="alta = !alta">Nuevo producto</button>
      </div>
    </div>

    <form v-if="alta" class="card card-body mb-3" data-test="alta-producto" @submit.prevent="crear">
      <div class="row g-2 align-items-end">
        <div class="col-12 col-md-6">
          <label for="nuevo-nombre" class="form-label">Nombre</label>
          <input id="nuevo-nombre" v-model.trim="nuevo.nombre" class="form-control" required maxlength="200" />
        </div>
        <div class="col-12 col-md-3">
          <label for="nuevo-sku" class="form-label">SKU (opcional)</label>
          <input id="nuevo-sku" v-model.trim="nuevo.sku" class="form-control" maxlength="80" />
        </div>
        <div class="col-auto"><button type="submit" class="btn btn-primary" :disabled="enviando">Crear y editar</button></div>
      </div>
      <ErroresFormulario :error="error" />
    </form>

    <FiltrosPanel :categorias="categorias" :marcas="marcas" @filtrar="filtrar">
      <div class="col-6 col-md-2">
        <label for="filtro-estado" class="form-label small mb-0">Estado</label>
        <select id="filtro-estado" v-model="estado" class="form-select">
          <option value="">Todos</option>
          <option value="borrador">Borrador</option>
          <option value="publicado">Publicado</option>
          <option value="archivado">Archivado</option>
        </select>
      </div>
    </FiltrosPanel>

    <TablaAdmin :key="version" ref="tabla" nombre="productos" :columnas="columnas" :cargar="cargar" :acciones="acciones" />
  </div>
</template>
