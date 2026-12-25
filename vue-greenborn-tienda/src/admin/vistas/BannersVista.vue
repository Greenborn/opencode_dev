<script setup>
import { ref } from 'vue'
import { CrudModulo } from '@greenborn/vue-greenborn-crud'
import '@greenborn/vue-greenborn-crud/style.css'
import { useTienda } from '../../core/contexto.js'
import { useAvisos } from '../../core/avisos.js'
import ImagenTienda from '../../componentes/ImagenTienda.vue'
import SubidorImagen from '../componentes/catalogo/SubidorImagen.vue'
import { subirBinario } from '../componentes/catalogo/util.js'
import { httpGestion } from '../componentes/gestion/httpGestion.js'

const { http, sso, config } = useTienda()
const avisos = useAvisos()
const api = httpGestion(http, { fechas: ['desde', 'hasta'], omitirNulos: ['orden'], zona: () => config.region.zonaHoraria })

const campos = [
  { field: 'titulo', headerName: 'Título', type: 'text', required: true, sortable: true },
  { field: 'enlace', headerName: 'Enlace (/ruta o https://)', type: 'text' },
  { field: 'orden', headerName: 'Orden', type: 'number', sortable: true },
  { field: 'desde', headerName: 'Desde', type: 'date', sortable: true },
  { field: 'hasta', headerName: 'Hasta', type: 'date', sortable: true },
  { field: 'activo', headerName: 'Activo', type: 'boolean' },
]
const IMAGENES = [
  { campo: 'imagen_id', etiqueta: 'Imagen', proporcion: '3 / 1', relacion: 3 },
  { campo: 'imagen_movil_id', etiqueta: 'Imagen para móvil', proporcion: '4 / 5', relacion: 4 / 5 },
]

const banner = ref(null)
const tabla = ref(null)
const puedeSubir = sso.tienePermiso('tienda_contenidos.crear')
const acciones = sso.tienePermiso('tienda_contenidos.editar')
  ? [{ key: 'imagenes', label: 'Imágenes', severity: 'outline-secondary', onClick: (fila) => { banner.value = fila } }]
  : []

async function asignar(campo, imagen_id) {
  const id = banner.value.id
  await http.put(`/admin/banners/${id}`, { [campo]: imagen_id })
  if (banner.value !== null && banner.value.id === id) banner.value = { ...banner.value, [campo]: imagen_id }
  tabla.value.refresh()
}
async function subir(campo, archivo, recorte) {
  const { imagen_id } = await subirBinario(http, '/admin/banners/imagen', archivo, recorte)
  await asignar(campo, imagen_id)
}
async function quitar(campo) {
  try {
    await asignar(campo, null)
  } catch (e) {
    avisos.error(e, 'no se pudo quitar la imagen del banner')
  }
}
</script>

<template>
  <div class="container-fluid py-3">
    <h1 class="h4">Banners</h1>
    <p class="text-body-secondary">Creá el banner y después cargá sus imágenes con la acción "Imágenes".</p>
    <section v-if="banner" class="card card-body mb-3" aria-label="Imágenes del banner">
      <h2 class="h6">Imágenes de {{ banner.titulo }}</h2>
      <div class="row g-3">
        <div v-for="imagen in IMAGENES" :key="`${banner.id}-${imagen.campo}`" class="col-md-6">
          <ImagenTienda :imagen-id="banner[imagen.campo]" :alt="imagen.etiqueta" :proporcion="imagen.proporcion" />
          <SubidorImagen v-if="puedeSubir" :subir="(archivo, recorte) => subir(imagen.campo, archivo, recorte)" :etiqueta="imagen.etiqueta"
            :relacion="imagen.relacion" :maximo-mb="8" />
          <button v-if="banner[imagen.campo]" type="button" class="btn btn-sm btn-outline-danger" @click="quitar(imagen.campo)">Quitar</button>
        </div>
      </div>
      <div class="mt-2"><button type="button" class="btn btn-sm btn-outline-secondary" @click="banner = null">Cerrar</button></div>
    </section>
    <CrudModulo ref="tabla" recurso="tienda_contenidos" endpoint="/admin/banners" :http="api" :permisos="sso.permisos.value"
      :campos="campos" :elemento="{ singular: 'Banner', gender: 'M' }" :acciones-extra="acciones" />
  </div>
</template>
