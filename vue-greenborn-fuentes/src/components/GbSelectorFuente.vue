<script>
let instancias = 0 // ids únicos para ARIA (useId de Vue exige 3.5)
</script>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { cssFamilia, elegirVariante } from '../utils/biblioteca.js'
import { useCatalogo } from '../utils/useCatalogo.js'
import GbMuestraFuente from './GbMuestraFuente.vue'

const props = defineProps({
  /** Objeto de crearBibliotecaFuentes(). */
  biblioteca: { type: Object, required: true },
  /** { familia, peso, estilo }: lo que se guarda en el documento. */
  modelValue: { type: Object, default: null },
  /** Texto de ejemplo. Sin él, cada fuente muestra su nombre. */
  texto: { type: String, default: '' },
  etiqueta: { type: String, default: 'Fuente' },
  deshabilitado: { type: Boolean, default: false },
})
const emit = defineEmits([
  'update:modelValue', // { familia, peso, estilo }
  'fuente', // { id, fuenteId, familia, peso, estilo, variante, formato, url }: ya cargada en la página
  'faltante', // la referencia de modelValue no está en la biblioteca
  'error',
])

const uid = `gb-fuentes-${++instancias}`
const boton = ref(null)
const panel = ref(null)
const lista = ref(null)
const buscador = ref(null)
const abierto = ref(false)
const activa = ref(0)
const actual = ref(null) // { familia, peso, estilo, id } realmente cargada
const hermanas = ref([]) // variantes de la fuente elegida
const ocupado = ref(false)
const faltante = ref(false)
const catalogo = useCatalogo(() => props.biblioteca, { tamano: 30, activa: true })
const { fuentes, total, cargando, error, filtros, categorias } = catalogo

const igual = (a, b) => a && b && a.familia === b.familia && a.peso === b.peso && a.estilo === b.estilo
const nombreBoton = computed(() => props.modelValue?.familia ?? 'Elegir fuente')
let turno = 0

/** Muestra la fuente de `modelValue`, venga de un clic o de un documento recién abierto. */
async function sincronizar(valor) {
  if (igual(valor, actual.value)) return
  const mio = ++turno
  faltante.value = false
  if (!valor) {
    actual.value = null
    hermanas.value = []
    return
  }
  ocupado.value = true
  try {
    const { fuentes: [cargada] } = await props.biblioteca.resolver([valor])
    const detalle = cargada ? await props.biblioteca.variantesDeFuente(cargada.fuenteId) : []
    if (mio !== turno) return
    actual.value = cargada ?? null
    hermanas.value = detalle
    if (cargada) emit('fuente', cargada)
    else {
      faltante.value = true
      emit('faltante', valor)
    }
  } catch (e) {
    console.log('[fuentes] No se pudo cargar la fuente del documento:', e.message)
    if (mio === turno) emit('error', e)
  } finally {
    if (mio === turno) ocupado.value = false
  }
}
onMounted(() => sincronizar(props.modelValue))
watch(() => props.modelValue, sincronizar)

/** La selección se informa después de cargar la fuente: quien la recibe ya puede dibujar con ella. */
async function elegir(variante, variantes) {
  const mio = ++turno
  ocupado.value = true
  try {
    const cargada = await props.biblioteca.cargar(variante)
    if (mio !== turno) return
    actual.value = cargada
    hermanas.value = variantes
    faltante.value = false
    emit('update:modelValue', { familia: cargada.familia, peso: cargada.peso, estilo: cargada.estilo })
    emit('fuente', cargada)
  } catch (e) {
    console.log(`[fuentes] No se pudo cargar "${variante.familia}":`, e.message)
    if (mio === turno) emit('error', e)
  } finally {
    if (mio === turno) ocupado.value = false
  }
}

function elegirFuente(fuente) {
  // Conserva negrita e itálica al cambiar de familia, si la nueva las tiene.
  const variante = elegirVariante(fuente.variantes, props.modelValue ?? {})
  if (!variante) return
  panel.value.hidePopover()
  elegir(variante, fuente.variantes)
}

function elegirHermana(evento) {
  const variante = hermanas.value.find((v) => v.id === Number(evento.target.value))
  if (variante) elegir(variante, hermanas.value)
}

// --- Panel -----------------------------------------------------------------------------------
// `popover` nativo: se dibuja sobre todo (modales, paneles con overflow) y se cierra al hacer clic afuera.

function ubicar() {
  const b = boton.value.getBoundingClientRect()
  const p = panel.value
  const abajo = window.innerHeight - b.bottom
  const alto = Math.min(420, Math.max(abajo, b.top) - 12)
  p.style.maxHeight = `${alto}px`
  p.style.left = `${Math.max(8, Math.min(b.left, window.innerWidth - p.offsetWidth - 8))}px`
  p.style.top = `${abajo >= alto + 8 || abajo >= b.top ? b.bottom + 4 : b.top - p.offsetHeight - 4}px`
}

async function alAlternar(evento) {
  abierto.value = evento.newState === 'open'
  if (!abierto.value) {
    window.removeEventListener('resize', ubicar)
    return
  }
  window.addEventListener('resize', ubicar)
  activa.value = 0
  catalogo.iniciar()
  await nextTick()
  ubicar()
  buscador.value.focus()
}
onBeforeUnmount(() => window.removeEventListener('resize', ubicar))
watch(fuentes, () => nextTick(() => { if (abierto.value) ubicar() }))
watch(filtros, () => { activa.value = 0 }, { deep: true })

function alTeclear(evento) {
  const ultimo = fuentes.value.length - 1
  if (evento.key === 'ArrowDown') activa.value = Math.min(activa.value + 1, ultimo)
  else if (evento.key === 'ArrowUp') activa.value = Math.max(activa.value - 1, 0)
  else if (evento.key === 'Enter') {
    if (fuentes.value[activa.value]) elegirFuente(fuentes.value[activa.value])
  } else return
  evento.preventDefault()
  nextTick(() => lista.value?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }))
}

function alDesplazar({ target }) {
  if (target.scrollHeight - target.scrollTop - target.clientHeight < 200) catalogo.cargarMas()
}
</script>

<template>
  <div class="gb-fuentes gb-fuentes__selector" :aria-busy="ocupado">
    <button
      ref="boton"
      type="button"
      class="gb-fuentes__control gb-fuentes__disparador"
      :class="{ 'gb-fuentes__disparador--faltante': faltante }"
      :disabled="deshabilitado"
      :aria-label="`${etiqueta}: ${nombreBoton}`"
      aria-haspopup="dialog"
      :aria-expanded="abierto"
      :popovertarget="`${uid}-panel`"
      :title="faltante ? `${nombreBoton} no está disponible en la biblioteca` : nombreBoton"
    >
      <span class="gb-fuentes__disparador-texto" :style="{ fontFamily: actual ? cssFamilia(actual.familia) : null }">{{ nombreBoton }}</span>
      <span aria-hidden="true">{{ ocupado ? '…' : '▾' }}</span>
    </button>

    <select
      v-if="hermanas.length > 1"
      class="gb-fuentes__control"
      aria-label="Variante"
      :disabled="deshabilitado"
      :value="actual?.id"
      @change="elegirHermana"
    >
      <option v-for="v in hermanas" :key="v.id" :value="v.id">{{ v.variante }}</option>
    </select>

    <div
      :id="`${uid}-panel`"
      ref="panel"
      popover="auto"
      class="gb-fuentes gb-fuentes__panel"
      role="dialog"
      :aria-label="`Elegir ${etiqueta.toLowerCase()}`"
      @toggle="alAlternar"
    >
      <div class="gb-fuentes__filtros">
        <input
          ref="buscador"
          v-model="filtros.buscar"
          type="search"
          class="gb-fuentes__control"
          placeholder="Buscar fuente, autor o etiqueta"
          role="combobox"
          aria-label="Buscar fuente"
          aria-autocomplete="list"
          aria-expanded="true"
          :aria-controls="`${uid}-lista`"
          :aria-activedescendant="fuentes[activa] ? `${uid}-f${fuentes[activa].id}` : null"
          @keydown="alTeclear"
        />
        <select v-if="categorias.length" v-model="filtros.categoria" class="gb-fuentes__control" aria-label="Categoría">
          <option :value="null">Todas las categorías</option>
          <option v-for="c in categorias" :key="c.categoria" :value="c.categoria">{{ c.categoria }}</option>
        </select>
      </div>
      <ul :id="`${uid}-lista`" ref="lista" class="gb-fuentes__lista" role="listbox" aria-label="Fuentes" @scroll.passive="alDesplazar">
        <li
          v-for="(f, i) in fuentes"
          :id="`${uid}-f${f.id}`"
          :key="f.id"
          role="option"
          class="gb-fuentes__opcion"
          :class="{ 'gb-fuentes__opcion--elegida': actual?.fuenteId === f.id }"
          :aria-selected="i === activa"
          :aria-label="f.nombre"
          @mousemove="activa = i"
          @click="elegirFuente(f)"
        >
          <GbMuestraFuente
            v-if="f.variantes.length"
            :biblioteca="biblioteca"
            :variante="elegirVariante(f.variantes)"
            :texto="texto || f.nombre"
          />
          <small>{{ f.nombre }}<template v-if="f.variantes.length > 1"> · {{ f.variantes.length }} variantes</template></small>
        </li>
      </ul>
      <p v-if="error" class="gb-fuentes__aviso gb-fuentes__aviso--error" role="alert">
        {{ error.message }} <button type="button" class="gb-fuentes__boton" @click="catalogo.recargar()">Reintentar</button>
      </p>
      <p v-else-if="cargando" class="gb-fuentes__aviso" role="status">Cargando…</p>
      <p v-else-if="total === 0" class="gb-fuentes__aviso" role="status">No hay fuentes que coincidan.</p>
    </div>
  </div>
</template>
