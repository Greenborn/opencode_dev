<template>
  <Guia titulo="Columnas: orden, ocultar, grupos y preferencias persistidas">
    <li>Orden inicial por <code>config.columnOrder</code>: Ciudad, Nombre, y el resto en su orden.</li>
    <li>Arrastrá un encabezado, redimensioná u ocultá desde "Columnas": abajo se ve el JSON guardado. <code>columnOrder</code> solo aparece si reordenaste.</li>
    <li>"Remontar": se recupera todo. "Borrar preferencias": vuelve al estado inicial.</li>
    <li>Ocultá una columna y mostrala de nuevo: vuelve a su lugar.</li>
    <li>Con demora (2000 ms o más) no deben parpadear las columnas: columnas y filas aparecen juntas, cuando llegan las preferencias. Con "falla" se muestran igual y se registra en consola.</li>
    <li>"Grupos": encabezados agrupados; no se puede reordenar arrastrando.</li>
  </Guia>
  <div class="controles">
    <label>Demora de preferencias
      <select v-model.number="demora"><option :value="0">0 ms</option><option :value="300">300 ms</option><option :value="2000">2000 ms</option><option :value="5000">5000 ms</option></select>
    </label>
    <label><input type="checkbox" v-model="falla" /> fetchMisPreferencias falla</label>
    <label><input type="checkbox" v-model="grupos" /> Grupos</label>
    <button type="button" @click="generacion++">Remontar</button>
    <button type="button" @click="borrar">Borrar preferencias</button>
  </div>
  <div class="caja">
    <TablaDemo :key="`${generacion}-${grupos}`" nombre="columnas" id="demo-columnas" :data="datos" :config="config" />
  </div>
  <h4>localStorage <code>te_demo_columnas</code></h4>
  <pre class="salida">{{ guardado }}</pre>
</template>

<script setup>
import { computed, onUnmounted, ref } from 'vue'
import Guia from '../Guia.vue'
import TablaDemo from '../TablaDemo.vue'
import { campos, filas } from '../datos.js'
import { espera } from '../registro.js'
import { createLocalStoragePrefsAdapter } from '../../core/preferenciasAdapter.js'

const CLAVE = 'te_demo_columnas'
const demora = ref(0)
const falla = ref(false)
const grupos = ref(false)
const generacion = ref(0)
const leer = () => localStorage.getItem(CLAVE) ?? 'sin preferencias guardadas'
const guardado = ref(leer())
const reloj = setInterval(() => (guardado.value = leer()), 500)
onUnmounted(() => clearInterval(reloj))

function crearStore() {
  const base = createLocalStoragePrefsAdapter(CLAVE)
  return {
    get misValores() { return base.misValores },
    valor: (k) => base.valor(k),
    guardarValores: (d) => base.guardarValores(d),
    fetchMisPreferencias: async () => {
      await espera(demora.value)
      if (falla.value) throw new Error('demo: no se pudieron leer las preferencias')
      await base.fetchMisPreferencias()
    },
  }
}
const store = ref(crearStore())
function borrar() {
  localStorage.removeItem(CLAVE)
  store.value = crearStore()
  // La tabla guarda al desmontarse solo si tenía cambios pendientes (debounce).
  generacion.value++
}

const datos = { rows: filas(12), fields_def: campos }
const config = computed(() => ({
  preferencesStore: store.value,
  columnOrder: ['ciudad', 'nombre'],
  columnGroups: grupos.value ? [{ headerName: 'Persona', fields: ['ciudad', 'nombre'] }, { headerName: 'Inventario', fields: ['precio', 'stock'] }] : undefined,
}))
</script>
