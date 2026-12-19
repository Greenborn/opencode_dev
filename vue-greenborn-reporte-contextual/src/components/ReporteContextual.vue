<template>
  <Teleport to="body">
    <div
      v-if="menu.visible"
      ref="menuRef"
      class="rc-menu"
      role="menu"
      :style="{ top: `${menu.y}px`, left: `${menu.x}px` }"
      @contextmenu.prevent
    >
      <button type="button" class="rc-menu-item" role="menuitem" @click="reportar">
        Reportar este elemento
      </button>
    </div>

    <!-- Modo móvil: resalta los elementos de la vista y espera un toque sobre una caja. -->
    <div v-if="estadoMovil.seleccionando" class="rc-overlay" @click="onClickOverlay">
      <div
        v-for="(caja, indice) in cajas"
        :key="indice"
        class="rc-caja"
        :style="{ top: `${caja.top}px`, left: `${caja.left}px`, width: `${caja.width}px`, height: `${caja.height}px` }"
      >
        <span class="rc-caja-etiqueta">{{ caja.tag }}</span>
      </div>
      <div class="rc-overlay-barra">
        <span>Toque el elemento que quiere reportar</span>
        <button type="button" class="rc-btn rc-btn-secundario" @click.stop="desactivarSeleccion()">
          Cancelar
        </button>
      </div>
    </div>
  </Teleport>
</template>

<script setup>
import { onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from 'vue'
import { useModal } from '@greenborn/vue-greenborn-modal-manager'
import ReporteFormModal from './ReporteFormModal.vue'
import ReporteFormFooter from './ReporteFormFooter.vue'
import ReporteMovilIntroModal from './ReporteMovilIntroModal.vue'
import ReporteMovilIntroFooter from './ReporteMovilIntroFooter.vue'
import { obtenerInfoElemento } from '../utils/infoElemento.js'
import { activarSeleccion, desactivarSeleccion, estadoMovil } from '../utils/modoMovil.js'

// Montar una sola vez en la raíz de la app, junto a <ModalContainer />.
const props = defineProps({
  apiBaseUrl: { type: String, required: true },
  // Versión que se precompleta en el reporte (opcional).
  version: { type: String, default: null },
  // Slug del proyecto que se precompleta en el reporte (opcional).
  slugProyecto: { type: String, default: null },
})

const { mostrar_modal, mostrar_confirm } = useModal()

const ANCHO_MENU = 200
const ALTO_MENU = 40
const MARGEN = 8

// Elementos que se resaltan en el modo móvil.
const SELECTOR_CAJAS = [
  'input', 'select', 'textarea', 'button', 'a[href]', 'label', 'img', 'video', 'canvas', 'table',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  '[role="button"]', '[role="tab"]', '[role="checkbox"]', '[role="switch"]', '[role="link"]',
  '[role="menuitem"]', '[contenteditable="true"]', '[data-reporte]',
].join(', ')
const MAX_CAJAS = 400

const menuRef = ref(null)
const menu = reactive({ visible: false, x: 0, y: 0, info: null })
const cajas = shallowRef([])

// Tecla "d" mantenida apretada: dispara el reporte directo con clic izquierdo.
// Es un estado propio (no un modificador nativo como altKey/ctrlKey) porque
// no hay evento de teclado estándar para "d".
let dPresionada = false

function cerrar() {
  menu.visible = false
  menu.info = null
}

function dentroDelMenu(objetivo) {
  return menuRef.value !== null && menuRef.value.contains(objetivo)
}

function onContextMenu(evento) {
  // Solo Alt + clic derecho abre el menú del reporte; el clic derecho normal conserva el nativo.
  // (No se usa Shift: Firefox no dispara el evento contextmenu cuando Shift está apretado,
  // así que el menú nunca podría interceptarse en ese navegador.)
  if (!evento.altKey) return
  if (dentroDelMenu(evento.target)) return
  if (!(evento.target instanceof Element)) return

  evento.preventDefault()
  // La información se captura en el momento: la vista puede cambiar antes de enviar.
  menu.info = obtenerInfoElemento(evento.target)
  menu.x = Math.max(MARGEN, Math.min(evento.clientX, window.innerWidth - ANCHO_MENU - MARGEN))
  menu.y = Math.max(MARGEN, Math.min(evento.clientY, window.innerHeight - ALTO_MENU - MARGEN))
  menu.visible = true
}

function onPointerDown(evento) {
  if (!menu.visible) return
  if (dentroDelMenu(evento.target)) return
  cerrar()
}

// "d" + clic izquierdo: abre el modal de reporte directamente, sin el menú
// intermedio. Alternativa a Alt + clic derecho para entornos donde el gestor
// de ventanas intercepta esa combinación (p. ej. KDE/KWin usa por defecto
// Alt + clic derecho para redimensionar la ventana).
function onClickConD(evento) {
  if (!dPresionada) return
  if (!(evento.target instanceof Element)) return
  if (dentroDelMenu(evento.target)) return

  evento.preventDefault()
  evento.stopPropagation()
  evento.stopImmediatePropagation()
  // Se limpia enseguida: evita que quede "pegada" si el foco cambia con el clic
  // y el keyup de "d" no llega a dispararse sobre este documento.
  dPresionada = false

  abrirReporte(obtenerInfoElemento(evento.target))
}

function onKeyDown(evento) {
  if (evento.key === 'Escape') {
    cerrar()
    desactivarSeleccion()
  }
  if (evento.key.toLowerCase() === 'd') dPresionada = true
}

function onKeyUp(evento) {
  if (evento.key.toLowerCase() === 'd') dPresionada = false
}

function limpiarEstadoTeclado() {
  dPresionada = false
}

function abrirReporte(info) {
  if (info === null) {
    console.log('[reporte-contextual] Se intentó reportar sin información del elemento')
    return
  }
  mostrar_modal(
    { body: ReporteFormModal, footer: ReporteFormFooter },
    'Reportar elemento',
    {
      info,
      apiBaseUrl: props.apiBaseUrl,
      version: props.version,
      slugProyecto: props.slugProyecto,
      estado: reactive({ enviando: false, error: '' }),
    },
    { size: 'lg' },
  )
}

function reportar() {
  const info = menu.info
  cerrar()
  abrirReporte(info)
}

// ---- Modo móvil ----

function calcularCajas() {
  const lista = []
  for (const el of document.querySelectorAll(SELECTOR_CAJAS)) {
    if (el.closest('.rc-overlay, .rc-menu')) continue
    const rect = el.getBoundingClientRect()
    if (rect.width < 8 || rect.height < 8) continue
    if (rect.bottom < 0 || rect.right < 0 || rect.top > window.innerHeight || rect.left > window.innerWidth) continue
    if (getComputedStyle(el).visibility === 'hidden') continue
    lista.push({
      el,
      tag: el.tagName.toLowerCase(),
      top: rect.top,
      left: rect.left,
      width: rect.width,
      height: rect.height,
    })
    if (lista.length >= MAX_CAJAS) break
  }
  cajas.value = lista
}

// Devuelve la caja más chica que contiene el punto (el elemento más específico).
function elegirCaja(x, y) {
  let mejor = null
  for (const caja of cajas.value) {
    if (x < caja.left || x > caja.left + caja.width) continue
    if (y < caja.top || y > caja.top + caja.height) continue
    const area = caja.width * caja.height
    if (!mejor || area <= mejor.area) mejor = { el: caja.el, area }
  }
  return mejor ? mejor.el : null
}

function onClickOverlay(evento) {
  const el = elegirCaja(evento.clientX, evento.clientY)
  if (!el) return
  desactivarSeleccion()
  confirmarSeleccion(el)
}

function confirmarSeleccion(el) {
  const info = obtenerInfoElemento(el)
  const descripcion = info.texto ? `${info.tag}: ${info.texto}` : info.tag
  mostrar_confirm({
    title: 'Confirmar elemento',
    text: `¿Confirma la selección de este elemento? (${descripcion})`,
    texto_plano: true,
    severity_confirmar: 'success',
    confirmar_accion: () => abrirReporte(info),
    // Si cancela, vuelve a resaltar los elementos para elegir otro.
    no_confirma_accion: () => activarSeleccion(),
  })
}

function abrirIntroMovil() {
  mostrar_modal(
    { body: ReporteMovilIntroModal, footer: ReporteMovilIntroFooter },
    'Reportar desde el móvil',
    {
      _modalState: reactive({}),
      alAceptar: () => activarSeleccion(),
    },
  )
}

watch(() => estadoMovil.intro, abrirIntroMovil)

watch(
  () => estadoMovil.seleccionando,
  (activo) => {
    if (activo) {
      calcularCajas()
      window.addEventListener('scroll', calcularCajas, { passive: true })
      window.addEventListener('resize', calcularCajas)
    } else {
      cajas.value = []
      window.removeEventListener('scroll', calcularCajas)
      window.removeEventListener('resize', calcularCajas)
    }
  },
)

onMounted(() => {
  document.addEventListener('contextmenu', onContextMenu, true)
  document.addEventListener('mousedown', onPointerDown, true)
  document.addEventListener('click', onClickConD, true)
  document.addEventListener('keydown', onKeyDown)
  document.addEventListener('keyup', onKeyUp)
  window.addEventListener('blur', limpiarEstadoTeclado)
  window.addEventListener('scroll', cerrar, true)
  window.addEventListener('resize', cerrar)
})

onBeforeUnmount(() => {
  document.removeEventListener('contextmenu', onContextMenu, true)
  document.removeEventListener('mousedown', onPointerDown, true)
  document.removeEventListener('click', onClickConD, true)
  document.removeEventListener('keydown', onKeyDown)
  document.removeEventListener('keyup', onKeyUp)
  window.removeEventListener('blur', limpiarEstadoTeclado)
  window.removeEventListener('scroll', cerrar, true)
  window.removeEventListener('resize', cerrar)
  window.removeEventListener('scroll', calcularCajas)
  window.removeEventListener('resize', calcularCajas)
})
</script>
