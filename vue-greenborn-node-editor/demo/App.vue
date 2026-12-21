<script setup>
import { ref, shallowRef, computed, nextTick, onMounted } from 'vue'
import { crearGrafo } from '@greenborn/vue-greenborn-node-editor/core'
import { GrafoLienzo, temaClaro, temaOscuro } from '@greenborn/vue-greenborn-node-editor'
import { TIPOS, crearNodoDeTipo, grafoEjemplo, grafoCarga } from './ejemplo.js'
import './demo.css'

const grafo = crearGrafo()
// shallowRef: el grafo se reemplaza por completo (objeto nuevo) en cada emisión de v-model.
const modelo = shallowRef(grafoEjemplo())
const lienzo = ref(null)
const area = ref(null)
const soloLectura = ref(false)
const cuadricula = ref(true)
const temaElegido = ref('defecto')
const tema = computed(() => (temaElegido.value === 'claro' ? temaClaro : temaElegido.value === 'oscuro' ? temaOscuro : null))
const historialEstado = ref({ puedeDeshacer: false, puedeRehacer: false })
const eventos = ref([])
const errorValidacion = ref('')
const tipoNuevo = ref('http')
const textoImportar = ref('')
const contador = ref(0)
const panelJsonAbierto = ref(true)
// Solo se serializa cuando el panel JSON está visible (el template lo renderiza con v-if).
const json = computed(() => JSON.stringify(modelo.value, null, 2))

function registrar(nombre, detalle) {
  const hora = new Date().toLocaleTimeString('es-AR')
  let resumen = ''
  try {
    resumen = JSON.stringify(detalle)
  } catch (e) {
    console.error('Detalle no serializable:', e)
    resumen = String(detalle)
  }
  if (resumen.length > 120) resumen = `${resumen.slice(0, 120)}…`
  eventos.value.unshift({ id: ++contador.value, hora, nombre, resumen })
  if (eventos.value.length > 200) eventos.value.length = 200
}
function limpiarLog() { eventos.value = [] }

function alCambio(e) { registrar('cambio', { tipo: e.tipo }) }
function alError(e) {
  errorValidacion.value = e.mensaje
  registrar('error-validacion', e)
}
function alHistorial(e) { historialEstado.value = e; registrar('historial', e) }

function agregar() {
  const n = modelo.value.nodos.length
  const id = `nodo-${Date.now()}`
  try {
    lienzo.value.agregarNodo(crearNodoDeTipo(tipoNuevo.value, id, 60 + (n % 8) * 30, 60 + (n % 8) * 30))
  } catch (e) {
    console.error('No se pudo agregar el nodo:', e)
    errorValidacion.value = e.message
  }
}
function eliminarSeleccion() { lienzo.value.borrarSeleccion() }
function ajustar() {
  const r = area.value.getBoundingClientRect()
  lienzo.value.ajustarVista(r.width, r.height)
}
function restablecer() { lienzo.value.restablecerVista() }

function exportar() {
  const blob = new Blob([JSON.stringify(lienzo.value.obtenerJSON(), null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'grafo.json'
  a.click()
  URL.revokeObjectURL(url)
}
function importarTexto(texto) {
  try {
    const datos = JSON.parse(texto)
    lienzo.value.cargarJSON(datos)
    errorValidacion.value = ''
    nextTick(ajustar)
  } catch (e) {
    console.error('Importación inválida:', e)
    errorValidacion.value = `Importación inválida: ${e.message}`
    registrar('error-validacion', { mensaje: e.message })
  }
}
function importarArchivo(ev) {
  const archivo = ev.target.files[0]
  if (!archivo) return
  const lector = new FileReader()
  lector.onload = () => importarTexto(String(lector.result))
  lector.onerror = () => {
    console.error('Error al leer el archivo:', lector.error)
    errorValidacion.value = 'No se pudo leer el archivo'
  }
  lector.readAsText(archivo)
  ev.target.value = ''
}
function generarCarga() {
  importarTexto(JSON.stringify(grafoCarga(200)))
}

// Edición de datos del nodo desde el slot, registrada en el historial.
function editarDato(nodo, campo, valor) {
  try {
    lienzo.value.ejecutar((g) => g.actualizarDatos(nodo.id, { ...nodo.datos, [campo]: valor }), 'datos')
  } catch (e) {
    console.error('No se pudo actualizar el nodo:', e)
    errorValidacion.value = e.message
  }
}

onMounted(() => nextTick(ajustar))
</script>

<template>
  <div class="demo">
    <header class="demo-barra" role="toolbar" aria-label="Herramientas">
      <button :disabled="!historialEstado.puedeDeshacer" @click="lienzo.deshacer()">Deshacer</button>
      <button :disabled="!historialEstado.puedeRehacer" @click="lienzo.rehacer()">Rehacer</button>
      <select v-model="tipoNuevo" aria-label="Tipo de nodo">
        <option v-for="(t, k) in TIPOS" :key="k" :value="k">{{ t.nombre }}</option>
      </select>
      <button :disabled="soloLectura" @click="agregar">Agregar nodo</button>
      <button :disabled="soloLectura" @click="eliminarSeleccion">Eliminar selección</button>
      <button @click="ajustar">Ajustar vista</button>
      <button @click="restablecer">Restablecer vista</button>
      <button @click="exportar">Exportar JSON</button>
      <label class="demo-archivo">Importar JSON <input type="file" accept="application/json,.json" @change="importarArchivo" /></label>
      <button @click="generarCarga">Generar carga (200)</button>
      <label><input v-model="soloLectura" type="checkbox" /> Solo lectura</label>
      <label><input v-model="cuadricula" type="checkbox" /> Cuadrícula</label>
      <label>Tema:
        <select v-model="temaElegido" aria-label="Tema">
          <option value="claro">Claro</option>
          <option value="oscuro">Oscuro</option>
          <option value="defecto">Por defecto</option>
        </select>
      </label>
    </header>

    <div class="demo-estado" :class="{ 'demo-estado--error': errorValidacion }" role="status">
      <span v-if="errorValidacion">Error de validación: {{ errorValidacion }}</span>
      <span v-else>Sin errores de validación.</span>
      <button v-if="errorValidacion" @click="errorValidacion = ''">Descartar</button>
    </div>

    <main class="demo-cuerpo">
      <div ref="area" class="demo-lienzo">
        <GrafoLienzo
          ref="lienzo"
          v-model="modelo"
          :grafo="grafo"
          :solo-lectura="soloLectura"
          :cuadricula="cuadricula"
          :tema="tema"
          mostrar-controles
          @cambio="alCambio"
          @seleccion="registrar('seleccion', $event)"
          @conexion-creada="registrar('conexion-creada', $event)"
          @conexion-eliminada="registrar('conexion-eliminada', $event)"
          @nodo-movido="registrar('nodo-movido', $event)"
          @nodos-eliminados="registrar('nodos-eliminados', $event)"
          @error-validacion="alError"
          @vista="registrar('vista', $event)"
          @historial="alHistorial"
        >
          <template #nodo="{ nodo }">
            <!-- Solo los nodos con campos editables usan el slot; el título ya está en la cabecera del nodo. -->
            <div v-if="nodo.tipo === 'http'" class="demo-nodo">
              <select :value="nodo.datos.modo" aria-label="Método" @change="editarDato(nodo, 'modo', $event.target.value)">
                <option>GET</option><option>POST</option><option>PUT</option>
              </select>
              <input type="text" :value="nodo.datos.texto" placeholder="URL" aria-label="URL" @change="editarDato(nodo, 'texto', $event.target.value)" />
            </div>
          </template>
        </GrafoLienzo>
      </div>

      <aside class="demo-lateral">
        <section>
          <h2>Ayuda</h2>
          <ul>
            <li><kbd>Supr</kbd> borra la selección</li>
            <li><kbd>Ctrl+Z</kbd> deshace</li>
            <li><kbd>Ctrl+Y</kbd> / <kbd>Ctrl+Shift+Z</kbd> rehace</li>
            <li><kbd>Flechas</kbd> mueven la selección o el foco</li>
            <li><kbd>Enter</kbd> activa / confirma</li>
            <li><kbd>Escape</kbd> cancela</li>
            <li><kbd>Shift</kbd>+arrastre: marquesina</li>
            <li>Rueda: zoom; arrastrar el fondo: pan</li>
          </ul>
        </section>
        <section>
          <h2>Eventos <button @click="limpiarLog">Limpiar</button></h2>
          <ol class="demo-log" reversed>
            <li v-for="e in eventos" :key="e.id"><time>{{ e.hora }}</time> <b>{{ e.nombre }}</b> {{ e.resumen }}</li>
          </ol>
        </section>
        <section>
          <h2>JSON en vivo</h2>
          <label><input v-model="panelJsonAbierto" type="checkbox" /> Mostrar JSON</label>
          <pre v-if="panelJsonAbierto" class="demo-json">{{ json }}</pre>
          <h2>Importar desde texto</h2>
          <textarea v-model="textoImportar" rows="4" placeholder="Pegar JSON del grafo"></textarea>
          <button @click="importarTexto(textoImportar)">Importar</button>
        </section>
      </aside>
    </main>
  </div>
</template>
