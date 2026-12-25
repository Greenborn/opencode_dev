<script setup>
import { reactive, ref } from 'vue'
import { useTienda } from '../../core/contexto.js'
import { useAvisos } from '../../core/avisos.js'
import TablaAdmin from '../componentes/catalogo/TablaAdmin.vue'
import ErroresFormulario from '../componentes/catalogo/ErroresFormulario.vue'
import { useEnvio } from '../componentes/catalogo/formulario.js'
import { fecha } from '../componentes/gestion/util.js'

const { http, sso, config } = useTienda()
const avisos = useAvisos()
const ESTADOS = { nueva: 'Nueva', en_proceso: 'En proceso', resuelta: 'Resuelta', rechazada: 'Rechazada' }
const TIPOS = { arrepentimiento: 'Arrepentimiento', contacto: 'Contacto' }
const etiqueta = (tabla, valor) => (Object.hasOwn(tabla, valor) ? tabla[valor] : valor)

const filtros = reactive({ estado: '', tipo: '' })
const version = ref(0)
const tabla = ref(null)
const elegida = ref(null)
const estado = ref('')
const { enviando, error, enviar } = useEnvio('no se pudo actualizar la solicitud')

const cargar = (pagina) => http.get('/admin/solicitudes', { params: { ...pagina, ...filtros } })

function abrir(solicitud) {
  error.value = null
  elegida.value = solicitud
  estado.value = solicitud.estado
}

async function guardar() {
  const bien = await enviar(async () => {
    elegida.value = await http.put(`/admin/solicitudes/${elegida.value.id}`, { estado: estado.value })
  })
  if (!bien) return
  avisos.exito('Solicitud actualizada')
  tabla.value.recargar()
}

const columnas = [
  { field: 'codigo', headerName: 'Código' },
  { field: 'fecha', headerName: 'Fecha', texto: (s) => fecha(s.creado_en, config.region) },
  { field: 'tipo', headerName: 'Tipo', texto: (s) => etiqueta(TIPOS, s.tipo) },
  { field: 'estado', headerName: 'Estado', texto: (s) => etiqueta(ESTADOS, s.estado) },
  { field: 'nombre', headerName: 'Nombre' },
  { field: 'email', headerName: 'Email' },
  { field: 'pedido_codigo', headerName: 'Pedido' },
]
const acciones = [{ key: 'ver', label: 'Ver', severity: 'outline-primary', onClick: abrir }]
</script>

<template>
  <div class="container-fluid py-3">
    <h1 class="h4">Solicitudes</h1>
    <div class="row g-2 mb-3">
      <div class="col-6 col-md-3">
        <label class="form-label" for="solicitudes-estado">Estado</label>
        <select id="solicitudes-estado" v-model="filtros.estado" class="form-select" @change="version += 1">
          <option value="">Todos</option>
          <option v-for="(nombre, valor) in ESTADOS" :key="valor" :value="valor">{{ nombre }}</option>
        </select>
      </div>
      <div class="col-6 col-md-3">
        <label class="form-label" for="solicitudes-tipo">Tipo</label>
        <select id="solicitudes-tipo" v-model="filtros.tipo" class="form-select" @change="version += 1">
          <option value="">Todos</option>
          <option v-for="(nombre, valor) in TIPOS" :key="valor" :value="valor">{{ nombre }}</option>
        </select>
      </div>
    </div>

    <section v-if="elegida" class="card card-body mb-3" aria-label="Solicitud elegida">
      <h2 class="h6">{{ etiqueta(TIPOS, elegida.tipo) }} {{ elegida.codigo }}</h2>
      <p class="mb-1">{{ elegida.nombre }} · <a :href="`mailto:${elegida.email}`">{{ elegida.email }}</a></p>
      <p v-if="elegida.pedido_codigo" class="mb-1">Pedido: {{ elegida.pedido_codigo }}</p>
      <p class="text-break" style="white-space: pre-wrap">{{ elegida.mensaje }}</p>
      <form class="d-flex flex-wrap gap-2 align-items-end" @submit.prevent="guardar">
        <div v-if="sso.tienePermiso('tienda_solicitudes.editar')">
          <label class="form-label" for="solicitud-estado">Cambiar estado</label>
          <select id="solicitud-estado" v-model="estado" class="form-select">
            <option v-for="(nombre, valor) in ESTADOS" :key="valor" :value="valor">{{ nombre }}</option>
          </select>
        </div>
        <button v-if="sso.tienePermiso('tienda_solicitudes.editar')" type="submit" class="btn btn-primary" :disabled="enviando">Guardar</button>
        <button type="button" class="btn btn-outline-secondary" @click="elegida = null">Cerrar</button>
      </form>
      <ErroresFormulario class="mt-2" :error="error" />
    </section>

    <TablaAdmin ref="tabla" :key="version" nombre="solicitudes" :columnas="columnas" :cargar="cargar" :acciones="acciones" />
  </div>
</template>
