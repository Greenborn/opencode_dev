<template>
  <div class="demo">
    <h1>@greenborn/vue-greenborn-crud</h1>
    <p>Demo con <code>http</code> mock en memoria. Cambiá los permisos para ver los botones habilitados.</p>

    <ul class="demo-casos">
      <li>Paginado (60 filas): seleccioná una fila y cambiá de página u ordená; "Editar" y "Eliminar" se deshabilitan porque la selección deja de verse.</li>
      <li>La fila 4 (<code>Pérez &amp; &lt;b&gt;Hijos&lt;/b&gt;</code>) debe verse literal, sin negrita ni <code>&amp;amp;</code>. Categoría y etiquetas muestran sus nombres.</li>
      <li>"Falla la carga" + refrescar: aviso del módulo y "No se pudieron cargar los datos" sobre la tabla (las filas que ya estaban se conservan). "Falla el borrado": Eliminar muestra el aviso y la fila sigue.</li>
      <li>Con demora, escribí en la búsqueda o en los filtros: un solo pedido por pausa (indicador de carga).</li>
      <li>Ocultá o reordená columnas y recargá la página: se conservan. "Borrar preferencias" las reinicia.</li>
      <li>Quitá permisos: desaparecen los botones correspondientes.</li>
    </ul>

    <fieldset class="demo-permisos">
      <legend>Simulación</legend>
      <label class="demo-check"><input type="checkbox" v-model="sim.fallaCarga" /> Falla la carga</label>
      <label class="demo-check"><input type="checkbox" v-model="sim.fallaBorrado" /> Falla el borrado</label>
      <label class="demo-check">Demora
        <select v-model.number="sim.demora"><option :value="0">0 ms</option><option :value="1500">1500 ms</option></select>
      </label>
      <label class="demo-check"><input type="checkbox" v-model="oscuro" /> Modo oscuro</label>
      <button type="button" @click="borrarPreferencias">Borrar preferencias</button>
      <span v-if="ultimoDetalle" role="status">{{ ultimoDetalle }}</span>
    </fieldset>

    <fieldset class="demo-permisos">
      <legend>Permisos del usuario (prop <code>permisos</code>)</legend>
      <label v-for="p in todosLosPermisos" :key="p" class="demo-check">
        <input type="checkbox" :value="p" v-model="permisosSeleccionados" />
        {{ p }}
      </label>
    </fieldset>

    <CrudModulo
      recurso="productos"
      endpoint="/api/productos"
      :http="http"
      :permisos="permisosSeleccionados"
      titulo="Productos"
      :elemento="{ singular: 'Producto', gender: 'M' }"
      :acciones-extra="accionesExtra"
    />

    <ModalContainer />
  </div>
</template>

<script setup>
import { reactive, ref, watch, watchEffect } from 'vue'
import { ModalContainer } from '@greenborn/vue-greenborn-modal-manager'
import { CrudModulo } from '../src/index.js'
import { crearHttpMock, simulacion } from './mockHttp.js'

const http = crearHttpMock()

const sim = reactive({ ...simulacion })
watch(sim, (v) => Object.assign(simulacion, v))
const oscuro = ref(false)
watchEffect(() => document.documentElement.setAttribute('data-bs-theme', oscuro.value ? 'dark' : 'light'))
const ultimoDetalle = ref('')
// Clave del adaptador localStorage por defecto de vue-table-editor.
function borrarPreferencias() {
  localStorage.removeItem('te_preferencias')
  location.reload()
}

const todosLosPermisos = [
  'productos.listar', 'productos.ver', 'productos.crear', 'productos.editar', 'productos.eliminar',
]
const permisosSeleccionados = ref([...todosLosPermisos])

const accionesExtra = [
  {
    key: 'detalle',
    label: 'Detalle',
    icon: 'eye',
    severity: 'outline-info',
    permiso: 'productos.ver',
    onClick: (fila) => { ultimoDetalle.value = `Detalle de #${fila.id} ${fila.nombre}` },
  },
]
</script>

<style>
.demo { padding: 1rem; max-width: 960px; margin: 0 auto; font-family: system-ui, sans-serif; }
.demo-permisos { margin: 0 0 1rem; padding: 0.5rem 0.75rem; }
.demo-check { margin-right: 1rem; font-size: 0.9rem; }
.demo-casos { font-size: 0.9rem; }
[data-bs-theme="dark"] body { background: #14141f; color: #e2e8f0; color-scheme: dark; }
</style>
