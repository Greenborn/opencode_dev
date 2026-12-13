<script setup>
import { computed, onMounted, ref } from 'vue'
import { useModal } from '@greenborn/vue-greenborn-modal-manager'
import { elegirVariante } from '../utils/biblioteca.js'
import { useCatalogo } from '../utils/useCatalogo.js'
import FichaFuente from './FichaFuente.vue'
import GbMuestraFuente from './GbMuestraFuente.vue'
import ImportarModal from './ImportarModal.vue'
import SubirFuente from './SubirFuente.vue'

const props = defineProps({
  biblioteca: { type: Object, required: true },
  /** Permisos del usuario (useSsoAuth().permisos). Solo ocultan botones: valida el backend. */
  permisos: { type: Array, required: true },
  /** Base de los permisos: la misma opción del backend. */
  recurso: { type: String, default: 'fuentes' },
})
const emit = defineEmits(['cambio'])

const { mostrar_modal, mostrar_confirm, mostrar_alerta } = useModal()
const puede = (accion) => props.permisos.includes(`${props.recurso}.${accion}`)
const catalogo = useCatalogo(() => props.biblioteca, { tamano: 24, activa: null })
const { fuentes, total, cargando, error, categorias, filtros, hayMas } = catalogo
const texto = ref('')
const tamano = ref(28)

const ORDENES = [
  { valor: 'nombre:asc', etiqueta: 'Nombre (A-Z)' },
  { valor: 'nombre:desc', etiqueta: 'Nombre (Z-A)' },
  { valor: 'creada_en:desc', etiqueta: 'Más recientes' },
  { valor: 'autor:asc', etiqueta: 'Autor' },
]
const orden = computed({
  get: () => `${filtros.orden}:${filtros.sentido}`,
  set: (v) => { [filtros.orden, filtros.sentido] = v.split(':') },
})

onMounted(() => { if (puede('listar')) catalogo.iniciar() })

function alCambiar() {
  catalogo.recargar()
  emit('cambio')
}
const comunes = () => ({ biblioteca: props.biblioteca, puede, categorias: categorias.value, texto: texto.value, alCambiar })

const abrir = (fuente) => mostrar_modal(FichaFuente, fuente.nombre, { ...comunes(), fuente }, { size: 'md' })
const subir = () => mostrar_modal(SubirFuente, 'Subir fuente', comunes(), { size: 'md' })
const importar = () => mostrar_modal(ImportarModal, 'Importar desde DaFont', comunes(), { size: 'md', minimizable: true })

const eliminar = (fuente) => mostrar_confirm({
  title: 'Eliminar fuente',
  text: `Se eliminará "${fuente.nombre}" y sus archivos (${fuente.variantes.length}).\nLos documentos que la usen dejarán de mostrarla.`,
  texto_plano: true,
  severity_confirmar: 'danger',
  confirmar_accion: async () => {
    try {
      await props.biblioteca.eliminar(fuente.id)
      alCambiar()
    } catch (e) {
      console.log('[fuentes] No se pudo eliminar:', e.message)
      mostrar_alerta(e.message, { tipo: 'error', texto_plano: true })
    }
  },
})
</script>

<template>
  <section class="gb-fuentes gb-fuentes__gestor">
    <p v-if="!puede('listar')" class="gb-fuentes__aviso">No tenés permiso para ver la biblioteca de fuentes ({{ recurso }}.listar).</p>
    <template v-else>
      <header class="gb-fuentes__barra">
        <input v-model="filtros.buscar" type="search" class="gb-fuentes__control gb-fuentes__buscar" placeholder="Buscar por nombre, autor o etiqueta" aria-label="Buscar" />
        <select v-model="filtros.categoria" class="gb-fuentes__control" aria-label="Categoría">
          <option :value="null">Todas las categorías</option>
          <option v-for="c in categorias" :key="c.categoria" :value="c.categoria">{{ c.categoria }} ({{ c.total }})</option>
        </select>
        <select v-model="filtros.activa" class="gb-fuentes__control" aria-label="Estado">
          <option :value="null">Activas e inactivas</option>
          <option :value="true">Solo activas</option>
          <option :value="false">Solo inactivas</option>
        </select>
        <select v-model="orden" class="gb-fuentes__control" aria-label="Orden">
          <option v-for="o in ORDENES" :key="o.valor" :value="o.valor">{{ o.etiqueta }}</option>
        </select>
        <span v-if="puede('crear')" class="gb-fuentes__acciones">
          <button type="button" class="gb-fuentes__boton" @click="importar">Importar de DaFont</button>
          <button type="button" class="gb-fuentes__boton gb-fuentes__boton--primario" @click="subir">Subir fuente</button>
        </span>
      </header>
      <div v-if="puede('ver')" class="gb-fuentes__barra">
        <input v-model="texto" class="gb-fuentes__control gb-fuentes__buscar" placeholder="Escribí un texto para probar las fuentes" aria-label="Texto de prueba" />
        <label class="gb-fuentes__casilla">Tamaño <input v-model.number="tamano" type="range" min="14" max="72" /> {{ tamano }} px</label>
      </div>

      <p v-if="error" class="gb-fuentes__aviso gb-fuentes__aviso--error" role="alert">
        {{ error.message }} <button type="button" class="gb-fuentes__boton" @click="catalogo.recargar()">Reintentar</button>
      </p>
      <p v-else class="gb-fuentes__nota" role="status">
        {{ total === null ? 'Cargando…' : total === 0 ? 'No hay fuentes que coincidan.' : `${total} ${total === 1 ? 'fuente' : 'fuentes'}` }}
      </p>

      <ul class="gb-fuentes__grilla">
        <li v-for="f in fuentes" :key="f.id" class="gb-fuentes__tarjeta" :class="{ 'gb-fuentes__tarjeta--inactiva': !f.activa }">
          <div class="gb-fuentes__tarjeta-muestra" :style="{ fontSize: `${tamano}px` }">
            <GbMuestraFuente
              v-if="puede('ver') && f.variantes.length"
              :biblioteca="biblioteca" :variante="elegirVariante(f.variantes)" :texto="texto || f.nombre"
            />
            <span v-else>{{ f.nombre }}</span>
          </div>
          <strong class="gb-fuentes__tarjeta-nombre">{{ f.nombre }}</strong>
          <small>{{ [f.autor, f.categoria, `${f.variantes.length} ${f.variantes.length === 1 ? 'variante' : 'variantes'}`].filter(Boolean).join(' · ') }}</small>
          <small v-if="f.licencia" class="gb-fuentes__licencia" :title="f.licencia">{{ f.licencia }}</small>
          <small v-if="!f.activa"><em>Inactiva: no aparece en los selectores</em></small>
          <div class="gb-fuentes__tarjeta-pie">
            <button type="button" class="gb-fuentes__boton" @click="abrir(f)">{{ puede('editar') ? 'Editar' : 'Ver' }}</button>
            <button v-if="puede('eliminar')" type="button" class="gb-fuentes__boton gb-fuentes__boton--peligro" @click="eliminar(f)">Eliminar</button>
          </div>
        </li>
      </ul>
      <button v-if="hayMas" type="button" class="gb-fuentes__boton gb-fuentes__mas" :disabled="cargando" @click="catalogo.cargarMas()">
        {{ cargando ? 'Cargando…' : 'Cargar más' }}
      </button>
    </template>
  </section>
</template>
