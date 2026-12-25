<script setup>
import { ref } from 'vue'
import { CrudModulo } from '@greenborn/vue-greenborn-crud'
import '@greenborn/vue-greenborn-crud/style.css'
import { useTienda } from '../../core/contexto.js'
import { useAvisos } from '../../core/avisos.js'
import ImagenTienda from '../../componentes/ImagenTienda.vue'
import SubidorImagen from '../componentes/catalogo/SubidorImagen.vue'
import { subirBinario } from '../componentes/catalogo/util.js'

const { http, sso } = useTienda()
const avisos = useAvisos()

const campos = [
  { field: 'nombre', headerName: 'Nombre', type: 'text', required: true, sortable: true },
  { field: 'slug', headerName: 'Slug (vacío: automático)', type: 'text', sortable: true },
  { field: 'activa', headerName: 'Activa (visible en la tienda)', type: 'boolean', sortable: false },
]

const marca = ref(null)
const tabla = ref(null)
const conImagen = sso.tienePermiso('tienda_marcas.editar') && sso.tienePermiso('tienda_productos.editar')
const acciones = conImagen
  ? [{ key: 'imagen', label: 'Imagen', severity: 'outline-secondary', onClick: (fila) => { marca.value = fila } }]
  : []

async function guardarImagen(imagen_id) {
  await http.put(`/admin/marcas/${marca.value.id}`, { imagen_id })
  marca.value = { ...marca.value, imagen_id }
  tabla.value.refresh()
}
async function subir(archivo, recorte) {
  const { imagen_id } = await subirBinario(http, '/admin/imagenes', archivo, recorte)
  await guardarImagen(imagen_id)
}
async function quitar() {
  try {
    await guardarImagen(null)
  } catch (e) {
    avisos.error(e, 'no se pudo quitar la imagen de la marca')
  }
}
</script>

<template>
  <div class="container-fluid py-3">
    <h1 class="h4">Marcas</h1>
    <section v-if="marca" class="card card-body mb-3" aria-label="Imagen de la marca">
      <h2 class="h6">Imagen de {{ marca.nombre }}</h2>
      <div style="max-width: 12rem">
        <ImagenTienda :imagen-id="marca.imagen_id" :alt="marca.nombre" :fraccion="0.25" />
      </div>
      <SubidorImagen :subir="subir" etiqueta="Reemplazar imagen" />
      <div class="d-flex gap-2">
        <button v-if="marca.imagen_id" type="button" class="btn btn-sm btn-outline-danger" @click="quitar">Quitar imagen</button>
        <button type="button" class="btn btn-sm btn-outline-secondary" @click="marca = null">Cerrar</button>
      </div>
    </section>
    <CrudModulo ref="tabla" recurso="tienda_marcas" endpoint="/admin/marcas" :http="http.crud" :permisos="sso.permisos.value"
      :campos="campos" :elemento="{ singular: 'Marca', gender: 'F' }" :acciones-extra="acciones" />
  </div>
</template>
