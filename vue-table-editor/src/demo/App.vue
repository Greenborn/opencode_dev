<template>
  <div v-if="aviso" class="demo-aviso" role="status">
    <span>{{ aviso.texto }}</span>
    <template v-if="aviso.resolver">
      <button type="button" @click="cerrarAviso(true)">Confirmar</button>
      <button type="button" @click="cerrarAviso(false)">Cancelar</button>
    </template>
    <button v-else type="button" @click="cerrarAviso(false)">Cerrar</button>
  </div>

  <div :class="['demo', { 'demo-marco': marco }]">
    <header v-if="!marco">
      <h1>vue-table-editor</h1>
      <label><input type="checkbox" v-model="oscuro" /> Modo oscuro</label>
      <nav>
        <a v-for="e in escenarios" :key="e.id" :href="`#/${e.id}`" :class="{ activo: e.id === actual.id }">{{ e.titulo }}</a>
      </nav>
    </header>

    <main>
      <component :is="actual.componente" :key="actual.id" v-bind="actual.id === 'movil' ? { oscuro } : {}" />
    </main>

    <aside class="visor">
      <div class="visor-barra">
        <b>Visor de eventos</b>
        <span>loaded: {{ contar('loaded') }} · rowSelected: {{ contar('rowSelected') }} · error: {{ contar('error') }} · inlineEditRejected: {{ contar('inlineEditRejected') }}</span>
        <button type="button" @click="eventos.splice(0)">Limpiar</button>
        <button type="button" @click="abierto = !abierto">{{ abierto ? 'Ocultar' : 'Mostrar' }}</button>
      </div>
      <ul v-show="abierto">
        <li v-for="e in eventos" :key="e.n"><span>{{ e.hora }}</span> [{{ e.origen }}] <b>{{ e.nombre }}</b> {{ e.detalle }}</li>
      </ul>
    </aside>
  </div>
</template>

<script setup>
import { computed, onUnmounted, ref, watch, watchEffect } from 'vue'
import { aviso, cerrarAviso, eventos } from './registro.js'
import General from './escenarios/General.vue'
import Seleccion from './escenarios/Seleccion.vue'
import Edicion from './escenarios/Edicion.vue'
import Botones from './escenarios/Botones.vue'
import Columnas from './escenarios/Columnas.vue'
import Orden from './escenarios/Orden.vue'
import Errores from './escenarios/Errores.vue'
import Html from './escenarios/Html.vue'
import Movil from './escenarios/Movil.vue'
import MovilContenido from './escenarios/MovilContenido.vue'
import Redimension from './escenarios/Redimension.vue'
import Debounce from './escenarios/Debounce.vue'
import Infinito from './escenarios/Infinito.vue'
import Virtual from './escenarios/Virtual.vue'

const escenarios = [
  { id: 'general', titulo: 'General', componente: General },
  { id: 'seleccion', titulo: 'Selección', componente: Seleccion },
  { id: 'edicion', titulo: 'Edición inline', componente: Edicion },
  { id: 'botones', titulo: 'Botones', componente: Botones },
  { id: 'columnas', titulo: 'Columnas', componente: Columnas },
  { id: 'orden', titulo: 'Orden numérico', componente: Orden },
  { id: 'errores', titulo: 'Fallos', componente: Errores },
  { id: 'html', titulo: 'HTML', componente: Html },
  { id: 'movil', titulo: 'Móvil y oscuro', componente: Movil },
  { id: 'redimension', titulo: 'Redimensionado', componente: Redimension },
  { id: 'debounce', titulo: 'Debounce', componente: Debounce },
  { id: 'infinito', titulo: 'Scroll infinito', componente: Infinito },
  { id: 'virtual', titulo: 'Scroll virtual', componente: Virtual },
]

// ?marco=1: contenido del iframe de la vista móvil (sin menú).
const parametros = new URLSearchParams(location.search)
const marco = parametros.get('marco') === '1'
const oscuro = ref(parametros.get('oscuro') === '1')
const abierto = ref(!marco)
watchEffect(() => document.documentElement.setAttribute('data-bs-theme', oscuro.value ? 'dark' : 'light'))

const hash = ref(location.hash)
const alCambiar = () => (hash.value = location.hash)
window.addEventListener('hashchange', alCambiar)
onUnmounted(() => window.removeEventListener('hashchange', alCambiar))
const actual = computed(() => {
  if (marco) return { id: 'movil-contenido', componente: MovilContenido }
  return escenarios.find((e) => hash.value === `#/${e.id}`) ?? escenarios[0]
})
const contar = (nombre) => eventos.filter((e) => e.nombre === nombre).length
watch(() => actual.value.id, () => eventos.splice(0))
</script>

<style>
body { margin: 0; background: #f4f6f8; font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; color: #1a202c; }
[data-bs-theme="dark"] body { background: #14141f; color: #e2e8f0; color-scheme: dark; }
.demo { max-width: 1200px; margin: 0 auto; padding: 1rem 1.5rem 16rem; }
.demo-marco { padding: 0.5rem 0.5rem 8rem; }
.demo h1 { margin: 0 1rem 0.5rem 0; font-size: 1.4rem; display: inline-block; }
.demo h2 { font-size: 1.15rem; margin: 1rem 0 0.25rem; }
.demo nav { display: flex; flex-wrap: wrap; gap: 0.25rem; }
.demo nav a { padding: 0.3rem 0.7rem; border: 1px solid #94a3b8; border-radius: 4px; text-decoration: none; color: inherit; font-size: 0.9rem; }
.demo nav a.activo { background: #2563eb; border-color: #2563eb; color: #fff; }
.guia { font-size: 0.9rem; }
.guia ol { margin: 0.25rem 0 0.75rem; padding-left: 1.25rem; }
.guia-titulo { margin: 0; font-weight: 600; }
.controles { display: flex; flex-wrap: wrap; gap: 0.75rem; align-items: center; margin-bottom: 0.5rem; font-size: 0.9rem; }
.caja { height: 420px; margin-bottom: 1rem; }
.salida { max-height: 10rem; overflow: auto; padding: 0.5rem; border: 1px solid #94a3b8; border-radius: 4px; font-size: 0.8rem; white-space: pre-wrap; }
.marco-movil { width: 390px; height: 640px; border: 8px solid #334155; border-radius: 18px; background: #fff; }
.visor { position: fixed; left: 0; right: 0; bottom: 0; z-index: 9000; background: #0f172a; color: #e2e8f0; font-size: 0.78rem; border-top: 2px solid #2563eb; }
.visor-barra { display: flex; flex-wrap: wrap; gap: 0.75rem; align-items: center; padding: 0.3rem 0.75rem; }
.visor ul { list-style: none; margin: 0; padding: 0 0.75rem 0.4rem; height: 8rem; overflow: auto; font-family: ui-monospace, monospace; }
.demo-marco .visor ul { height: 5rem; }
.demo-badge { padding: 0.1rem 0.5rem; border-radius: 999px; background: #2563eb; color: #fff; }
.demo-boton-celda { width: 100%; white-space: nowrap; overflow: hidden; }
.te-row-low-stock { box-shadow: inset 4px 0 0 #d97706; }
.demo-aviso { position: fixed; top: 1rem; left: 50%; transform: translateX(-50%); z-index: 10000; display: flex; gap: 0.75rem; align-items: center; max-width: 90vw; padding: 0.75rem 1rem; background: #fff; color: #1a202c; border: 1px solid #cbd5e0; border-radius: 6px; box-shadow: 0 4px 16px rgba(0,0,0,0.25); }
</style>
