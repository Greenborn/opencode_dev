<script setup>
// Árbol: excepción a la regla de tablas.
import { computed, onMounted, reactive, ref } from 'vue'
import { GbTreeView } from '@greenborn/vue-greenborn-tree-view'
import '@greenborn/vue-greenborn-tree-view/style.css'
import { useTienda } from '../../core/contexto.js'
import { useAvisos } from '../../core/avisos.js'
import EstadoCarga from '../../componentes/EstadoCarga.vue'
import ImagenTienda from '../../componentes/ImagenTienda.vue'
import ErroresFormulario from '../componentes/catalogo/ErroresFormulario.vue'
import SubidorImagen from '../componentes/catalogo/SubidorImagen.vue'
import { useEnvio } from '../componentes/catalogo/formulario.js'
import { aplanarCategorias, subirBinario } from '../componentes/catalogo/util.js'

const { http, sso } = useTienda()
const avisos = useAvisos()
const puede = (accion) => sso.tienePermiso(`tienda_categorias.${accion}`)

const arbol = ref([])
const porId = new Map()
const vista = ref(null)
const cargando = ref(true)
const errorCarga = ref(null)
const seleccionada = ref(null)
const editando = ref(undefined)
const f = reactive({})
const { enviando, error, enviar } = useEnvio('no se pudo guardar la categoría')

const nodo = (c) => ({ ...c, tieneHijos: c.hijas.length > 0 })
const cargarNodos = async (padre) => (padre === null ? arbol.value : porId.get(padre.id).hijas).map(nodo)

function indexar(lista) {
  for (const c of lista) {
    porId.set(c.id, c)
    indexar(c.hijas)
  }
}

async function cargar() {
  errorCarga.value = null
  try {
    arbol.value = await http.get('/admin/categorias/arbol')
    porId.clear()
    indexar(arbol.value)
    if (vista.value) await vista.value.refrescar()
  } catch (e) {
    console.error('[tienda] no se pudo cargar el árbol de categorías:', e)
    errorCarga.value = e
  } finally {
    cargando.value = false
  }
}
onMounted(cargar)

/** No se puede colgar una categoría de sí misma ni de sus descendientes. */
const padres = computed(() => {
  const excluidos = new Set()
  const actual = editando.value
  if (actual) {
    const marcar = (c) => { excluidos.add(c.id); c.hijas.forEach(marcar) }
    const enArbol = porId.get(actual.id)
    if (enArbol) marcar(enArbol)
  }
  return aplanarCategorias(arbol.value).filter((c) => !excluidos.has(c.id))
})

function rellenar(c, padre_id = '') {
  error.value = null
  Object.assign(f, c === null
    ? { nombre: '', slug: '', padre_id, descripcion: '', orden: 0, activa: true }
    : {
      nombre: c.nombre,
      slug: c.slug,
      padre_id: c.padre_id === null ? '' : c.padre_id,
      descripcion: c.descripcion === null ? '' : c.descripcion,
      orden: c.orden,
      activa: Boolean(c.activa),
    })
}

function nueva(padre_id = '') {
  seleccionada.value = null
  editando.value = null
  rellenar(null, padre_id)
}

/** El árbol no trae la descripción: se pide el registro completo. */
async function seleccionar(n) {
  seleccionada.value = n
  try {
    const completa = await http.get(`/admin/categorias/${n.id}`)
    editando.value = completa
    rellenar(completa)
  } catch (e) {
    avisos.error(e, 'no se pudo cargar la categoría')
  }
}

async function guardar() {
  const cuerpo = {
    nombre: f.nombre,
    slug: f.slug === '' ? null : f.slug,
    padre_id: f.padre_id === '' ? null : f.padre_id,
    descripcion: f.descripcion === '' ? null : f.descripcion,
    orden: f.orden,
    activa: f.activa,
  }
  const bien = await enviar(() => (editando.value === null
    ? http.post('/admin/categorias', cuerpo)
    : http.put(`/admin/categorias/${editando.value.id}`, cuerpo)))
  if (bien) {
    editando.value = undefined
    seleccionada.value = null
    avisos.exito('Categoría guardada.')
    await cargar()
  }
}

async function guardarImagen(imagen_id) {
  await http.put(`/admin/categorias/${editando.value.id}`, { imagen_id })
  editando.value = { ...editando.value, imagen_id }
  await cargar()
}
async function subir(archivo, recorte) {
  const { imagen_id } = await subirBinario(http, '/admin/imagenes', archivo, recorte)
  await guardarImagen(imagen_id)
}

function eliminar() {
  const c = editando.value
  avisos.confirmar({
    titulo: 'Eliminar categoría',
    texto: `¿Eliminar la categoría "${c.nombre}"?`,
    peligro: true,
    alConfirmar: async () => {
      try {
        await http.delete(`/admin/categorias/${c.id}`)
        editando.value = undefined
        seleccionada.value = null
        await cargar()
      } catch (e) {
        avisos.error(e, 'no se pudo eliminar la categoría')
      }
    },
  })
}
</script>

<template>
  <div class="container-fluid py-3">
    <div class="d-flex justify-content-between align-items-center mb-3">
      <h1 class="h4 mb-0">Categorías</h1>
      <button v-if="puede('crear')" type="button" class="btn btn-success" @click="nueva()">Nueva categoría</button>
    </div>
    <EstadoCarga :cargando="cargando" :error="errorCarga" @reintentar="cargar">
      <div class="row g-3">
        <div class="col-12 col-md-5">
          <GbTreeView ref="vista" :cargar-nodos="cargarNodos" :id-seleccionado="seleccionada?.id ?? null" texto-vacio="Sin categorías"
            @seleccionar="seleccionar">
            <template #nodo="{ nodo: n }">
              <button type="button" class="btn btn-link btn-sm text-start p-0 text-decoration-none" :data-categoria="n.id">
                {{ n.nombre }}<span v-if="!n.activa" class="badge text-bg-secondary ms-1">inactiva</span>
              </button>
            </template>
          </GbTreeView>
        </div>
        <div class="col-12 col-md-7">
          <p v-if="editando === undefined" class="text-body-secondary">Elegí una categoría del árbol para editarla.</p>
          <form v-else class="card card-body" data-test="form-categoria" @submit.prevent="guardar">
            <h2 class="h6">{{ editando === null ? 'Nueva categoría' : `Editar ${editando.nombre}` }}</h2>
            <fieldset :disabled="!puede(editando === null ? 'crear' : 'editar')">
              <label for="cat-nombre" class="form-label">Nombre</label>
              <input id="cat-nombre" v-model.trim="f.nombre" class="form-control mb-2" required maxlength="150" />
              <label for="cat-slug" class="form-label">Slug (vacío: automático)</label>
              <input id="cat-slug" v-model.trim="f.slug" class="form-control mb-2" maxlength="160" />
              <label for="cat-padre" class="form-label">Categoría padre</label>
              <select id="cat-padre" v-model="f.padre_id" class="form-select mb-2">
                <option value="">Ninguna (raíz)</option>
                <option v-for="c in padres" :key="c.id" :value="c.id">{{ c.etiqueta }}</option>
              </select>
              <label for="cat-descripcion" class="form-label">Descripción</label>
              <textarea id="cat-descripcion" v-model.trim="f.descripcion" class="form-control mb-2" rows="3" maxlength="2000"></textarea>
              <label for="cat-orden" class="form-label">Orden</label>
              <input id="cat-orden" v-model.number="f.orden" type="number" step="1" required class="form-control mb-2" />
              <div class="form-check mb-2">
                <input id="cat-activa" v-model="f.activa" type="checkbox" class="form-check-input" />
                <label for="cat-activa" class="form-check-label">Activa</label>
              </div>
              <ErroresFormulario :error="error" />
              <button type="submit" class="btn btn-primary" :disabled="enviando">Guardar</button>
            </fieldset>
            <template v-if="editando">
              <hr />
              <template v-if="puede('editar') && sso.tienePermiso('tienda_productos.editar')">
                <div style="max-width: 12rem">
                  <ImagenTienda :imagen-id="editando.imagen_id" :alt="editando.nombre" :fraccion="0.25" />
                </div>
                <SubidorImagen :subir="subir" etiqueta="Imagen de la categoría" :relacion="1" />
              </template>
              <div class="d-flex gap-2">
                <button v-if="puede('crear')" type="button" class="btn btn-outline-secondary" @click="nueva(editando.id)">Nueva subcategoría</button>
                <button v-if="puede('eliminar')" type="button" class="btn btn-outline-danger" @click="eliminar">Eliminar</button>
              </div>
            </template>
          </form>
        </div>
      </div>
    </EstadoCarga>
  </div>
</template>
