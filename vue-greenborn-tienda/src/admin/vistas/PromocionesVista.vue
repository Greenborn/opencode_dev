<script setup>
import { reactive, ref, watch } from 'vue'
import { GbMoneyInput } from '@greenborn/vue-greenborn-money-input'
import '@greenborn/vue-greenborn-money-input/style.css'
import { useTienda } from '../../core/contexto.js'
import { useAvisos } from '../../core/avisos.js'
import { formatearFecha, formatearPrecio } from '../../core/formato.js'
import TablaAdmin from '../componentes/catalogo/TablaAdmin.vue'
import ErroresFormulario from '../componentes/catalogo/ErroresFormulario.vue'
import { useListas } from '../componentes/catalogo/useListas.js'
import { errorFormulario, useEnvio } from '../componentes/catalogo/formulario.js'
import { aCentesimos, aUnidades, isoAPared, paredAIso } from '../componentes/catalogo/util.js'

const { http, sso, config } = useTienda()
const avisos = useAvisos()
const { categorias, marcas } = useListas()
const zona = () => config.region.zonaHoraria

const tabla = ref(null)
const editando = ref(undefined)
const f = reactive({})
const alcance = reactive({ tipo: 'todo', referencia_id: '' })
const busqueda = ref('')
const productos = ref([])
const etiquetas = reactive({})
const { enviando, error, enviar } = useEnvio('no se pudo guardar la promoción')

watch(() => alcance.tipo, () => { alcance.referencia_id = ''; productos.value = [] })

function abrir(p) {
  error.value = null
  editando.value = p
  alcance.tipo = 'todo'
  Object.assign(f, p === null
    ? { nombre: '', tipo: 'porcentaje', valor: null, cantidad_minima: 1, prioridad: 0, desde: '', hasta: '', activa: true, alcances: [] }
    : {
      nombre: p.nombre,
      tipo: p.tipo,
      valor: aUnidades(p.valor),
      cantidad_minima: p.cantidad_minima,
      prioridad: p.prioridad,
      desde: isoAPared(p.desde, zona()),
      hasta: isoAPared(p.hasta, zona()),
      activa: p.activa,
      alcances: p.alcances.map((a) => ({ ...a })),
    })
}

function nombreAlcance({ tipo, referencia_id }) {
  if (tipo === 'todo') return 'Todo el catálogo'
  if (tipo === 'categoria') {
    const c = categorias.value.find((x) => x.id === referencia_id)
    if (c) return `Categoría: ${c.nombre}`
  }
  if (tipo === 'marca') {
    const m = marcas.value.find((x) => x.id === referencia_id)
    if (m) return `Marca: ${m.nombre}`
  }
  const etiqueta = etiquetas[`${tipo}-${referencia_id}`]
  return etiqueta === undefined ? `${tipo} #${referencia_id}` : etiqueta
}

async function buscarProductos() {
  try {
    const r = await http.get('/admin/productos', { params: { q: busqueda.value, por_pagina: 20 } })
    productos.value = r.items
  } catch (e) {
    avisos.error(e, 'no se pudieron buscar productos')
  }
}

function agregarAlcance() {
  if (alcance.tipo !== 'todo' && alcance.referencia_id === '') return
  const nuevo = { tipo: alcance.tipo, referencia_id: alcance.tipo === 'todo' ? null : alcance.referencia_id }
  if (f.alcances.some((a) => a.tipo === nuevo.tipo && a.referencia_id === nuevo.referencia_id)) return
  if (nuevo.tipo === 'producto') {
    const p = productos.value.find((x) => x.id === nuevo.referencia_id)
    etiquetas[`producto-${nuevo.referencia_id}`] = `Producto: ${p.nombre}`
  }
  f.alcances.push(nuevo)
}

async function guardar() {
  const bien = await enviar(async () => {
    const valor = aCentesimos(f.valor)
    if (valor === null) throw errorFormulario('Ingresá el valor del descuento.')
    if (f.alcances.length === 0) throw errorFormulario('Agregá al menos un alcance.')
    const cuerpo = {
      nombre: f.nombre,
      tipo: f.tipo,
      valor,
      cantidad_minima: f.cantidad_minima,
      prioridad: f.prioridad,
      desde: paredAIso(f.desde, zona()),
      hasta: paredAIso(f.hasta, zona()),
      activa: f.activa,
      alcances: f.alcances,
    }
    if (editando.value === null) await http.post('/admin/promociones', cuerpo)
    else await http.put(`/admin/promociones/${editando.value.id}`, cuerpo)
  })
  if (bien) {
    editando.value = undefined
    avisos.exito('Promoción guardada.')
    tabla.value.recargar()
  }
}

function eliminar(p) {
  avisos.confirmar({
    titulo: 'Eliminar promoción',
    texto: `¿Eliminar "${p.nombre}"?`,
    peligro: true,
    alConfirmar: async () => {
      try {
        await http.delete(`/admin/promociones/${p.id}`)
        tabla.value.recargar()
      } catch (e) {
        avisos.error(e, 'no se pudo eliminar la promoción')
      }
    },
  })
}

const cargar = (pagina) => http.get('/admin/promociones', { params: pagina })
const fecha = (iso) => (iso === null ? '' : formatearFecha(iso, config.region))
const columnas = [
  { field: 'nombre', headerName: 'Nombre' },
  { field: 'tipo', headerName: 'Tipo' },
  { field: 'valor', headerName: 'Descuento', texto: (p) => (p.tipo === 'monto' ? formatearPrecio(p.valor, config.region) : `${p.valor / 100} %`) },
  { field: 'alcances', headerName: 'Alcance', texto: (p) => p.alcances.map(nombreAlcance).join(', ') },
  { field: 'desde', headerName: 'Desde', texto: (p) => fecha(p.desde) },
  { field: 'hasta', headerName: 'Hasta', texto: (p) => fecha(p.hasta) },
  { field: 'activa', headerName: 'Activa', texto: (p) => (p.activa ? 'Sí' : 'No') },
]
const acciones = [
  ...(sso.tienePermiso('tienda_promociones.editar') ? [{ key: 'editar', label: 'Editar', severity: 'outline-primary', onClick: abrir }] : []),
  ...(sso.tienePermiso('tienda_promociones.eliminar') ? [{ key: 'eliminar', label: 'Eliminar', severity: 'outline-danger', onClick: eliminar }] : []),
]
</script>

<template>
  <div class="container-fluid py-3">
    <div class="d-flex justify-content-between align-items-center mb-3">
      <h1 class="h4 mb-0">Promociones</h1>
      <button v-if="sso.tienePermiso('tienda_promociones.crear')" type="button" class="btn btn-success" @click="abrir(null)">Nueva promoción</button>
    </div>

    <form v-if="editando !== undefined" class="card card-body mb-3" data-test="form-promocion" @submit.prevent="guardar">
      <h2 class="h6">{{ editando === null ? 'Nueva promoción' : 'Editar promoción' }}</h2>
      <div class="row g-2">
        <div class="col-12 col-md-6">
          <label for="pr-nombre" class="form-label">Nombre</label>
          <input id="pr-nombre" v-model.trim="f.nombre" class="form-control" required maxlength="150" />
        </div>
        <div class="col-6 col-md-3">
          <label for="pr-tipo" class="form-label">Tipo</label>
          <select id="pr-tipo" v-model="f.tipo" class="form-select">
            <option value="porcentaje">Porcentaje</option>
            <option value="monto">Monto por unidad</option>
            <option value="cantidad">Porcentaje por cantidad</option>
          </select>
        </div>
        <div class="col-6 col-md-3">
          <label for="pr-valor" class="form-label">{{ f.tipo === 'monto' ? 'Importe' : 'Porcentaje' }}</label>
          <GbMoneyInput v-if="f.tipo === 'monto'" id="pr-valor" v-model="f.valor" aria-label="Importe" />
          <input v-else id="pr-valor" v-model.number="f.valor" type="number" min="0.01" max="100" step="0.01" class="form-control" />
        </div>
        <div class="col-6 col-md-3">
          <label for="pr-cantidad" class="form-label">Cantidad mínima</label>
          <input id="pr-cantidad" v-model.number="f.cantidad_minima" type="number" min="1" step="1" required class="form-control" />
        </div>
        <div class="col-6 col-md-3">
          <label for="pr-prioridad" class="form-label">Prioridad</label>
          <input id="pr-prioridad" v-model.number="f.prioridad" type="number" step="1" required class="form-control" />
        </div>
        <div class="col-6 col-md-3">
          <label for="pr-desde" class="form-label">Desde</label>
          <input id="pr-desde" v-model="f.desde" type="datetime-local" class="form-control" />
        </div>
        <div class="col-6 col-md-3">
          <label for="pr-hasta" class="form-label">Hasta</label>
          <input id="pr-hasta" v-model="f.hasta" type="datetime-local" class="form-control" />
        </div>
        <div class="col-12 form-check ms-2">
          <input id="pr-activa" v-model="f.activa" type="checkbox" class="form-check-input" />
          <label for="pr-activa" class="form-check-label">Activa</label>
        </div>
      </div>

      <fieldset class="border rounded p-2 my-2">
        <legend class="fs-6">Alcance</legend>
        <ul class="list-group mb-2">
          <li v-for="(a, i) in f.alcances" :key="`${a.tipo}-${a.referencia_id}`" class="list-group-item d-flex justify-content-between">
            <span>{{ nombreAlcance(a) }}</span>
            <button type="button" class="btn btn-sm btn-outline-danger" @click="f.alcances.splice(i, 1)">Quitar</button>
          </li>
        </ul>
        <div class="row g-2 align-items-end">
          <div class="col-6 col-md-3">
            <label for="al-tipo" class="form-label">Aplica a</label>
            <select id="al-tipo" v-model="alcance.tipo" class="form-select">
              <option value="todo">Todo</option>
              <option value="categoria">Categoría</option>
              <option value="marca">Marca</option>
              <option value="producto">Producto</option>
            </select>
          </div>
          <div v-if="alcance.tipo === 'producto'" class="col-12 col-md-3">
            <label for="al-buscar" class="form-label">Buscar producto</label>
            <div class="input-group">
              <input id="al-buscar" v-model.trim="busqueda" class="form-control" @keydown.enter.prevent="buscarProductos" />
              <button type="button" class="btn btn-outline-secondary" @click="buscarProductos">Buscar</button>
            </div>
          </div>
          <div v-if="alcance.tipo !== 'todo'" class="col-12 col-md-3">
            <label for="al-ref" class="form-label">Cuál</label>
            <select id="al-ref" v-model="alcance.referencia_id" class="form-select">
              <option value="" disabled>Elegir</option>
              <template v-if="alcance.tipo === 'categoria'">
                <option v-for="c in categorias" :key="c.id" :value="c.id">{{ c.etiqueta }}</option>
              </template>
              <template v-else-if="alcance.tipo === 'marca'">
                <option v-for="m in marcas" :key="m.id" :value="m.id">{{ m.nombre }}</option>
              </template>
              <template v-else>
                <option v-for="p in productos" :key="p.id" :value="p.id">{{ p.nombre }}</option>
              </template>
            </select>
          </div>
          <div class="col-auto"><button type="button" class="btn btn-outline-primary" data-test="agregar-alcance" @click="agregarAlcance">Agregar</button></div>
        </div>
      </fieldset>

      <ErroresFormulario :error="error" />
      <div class="d-flex gap-2">
        <button type="submit" class="btn btn-primary" :disabled="enviando">Guardar</button>
        <button type="button" class="btn btn-outline-secondary" @click="editando = undefined">Cancelar</button>
      </div>
    </form>

    <TablaAdmin ref="tabla" nombre="promociones" :columnas="columnas" :cargar="cargar" :acciones="acciones" />
  </div>
</template>
