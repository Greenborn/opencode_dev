import { ref, markRaw } from 'vue'

import DialogConfirm from '../components/DialogConfirm.vue'
import ModalFooter from '../components/ModalFooter.vue'

/**
 * Puerto de `stores/app.js` (SGI) al patrón composable/singleton de módulo, sin Pinia.
 *
 * El estado vive en scope de módulo: cualquier componente o composable que invoque
 * `useModal()` obtiene la misma instancia de la pila y las mismas funciones.
 */

export const MAX_MODALS_LVLS = 20

/**
 * Base de z-index de la pila de modales. Siempre por encima de toasts/spinners
 * (5000/6000) y del resto de la interfaz. Cada capa apilada suma `Z_INDEX_STEP`
 * a esta base: `z_index_base + (id + 1) * Z_INDEX_STEP`. Ajustable en tiempo de
 * ejecución con `set_z_index_base()`.
 */
export const Z_INDEX_BASE = 10000

/**
 * Incremento de z-index entre capas consecutivas. Con 20 niveles máximo, la
 * banda resultante va de `Z_INDEX_BASE + Z_INDEX_STEP` a `Z_INDEX_BASE +
 * MAX_MODALS_LVLS * Z_INDEX_STEP` (10100…12000), muy por debajo del taskbar.
 */
export const Z_INDEX_STEP = 100

export const MODALS_INIT = {
  activo: false,
  id: 0,
  code: 0,
  zIndex: 0,
  componente: null,
  componente_header: null,
  componente_footer: null,
  parametros: {},
  titulo: '',
  config_modal: {},
  position: { x: 0, y: 0 },
  resize: { width: null, height: null },
  minimized: false,
}

const modals_ = ref([])
const z_index_base = ref(Z_INDEX_BASE)
let ultimo_cod_modal = 0
/** `code` -> función a ejecutar si ese modal se cierra con `ocultar_modal(code)`. */
const al_cerrar_por_code = new Map()

/**
 * z-index determinístico de una capa según su posición en la pila (`id`, 0 =
 * fondo). Cada capa queda `Z_INDEX_STEP` por encima de la anterior, y toda la
 * pila por encima de `z_index_base` (que es el z-index del contenedor `.gmm-stack`).
 *
 * @param {Number} id - Índice de la capa en la pila (0..MAX_MODALS_LVLS-1).
 * @returns {Number}
 */
function z_index_de_capa(id) {
  return z_index_base.value + (id + 1) * Z_INDEX_STEP
}

// La pila se inicializa de forma eager al cargar el módulo, así `modals_.value`
// siempre es un array desde el import y el render de `ModalContainer` nunca
// depende de que un consumidor haya invocado `useModal()` antes.
for (let i = 0; i < MAX_MODALS_LVLS; i++) {
  modals_.value.push({
    ...MODALS_INIT,
    id: i,
    position: { x: 0, y: 0 },
    resize: { width: null, height: null },
  })
}

/**
 * Inicializa la pila con `MAX_MODALS_LVLS` slots vacíos. Mantenida por
 * compatibilidad con consumidores previos; no-op porque la pila ya nace poblada.
 */
function inic_modals() {}

/**
 * Reasigna `id` y z-index de cada capa según su posición en `modals` y la deja
 * como pila actual, para que el z-index siempre refleje el orden de apilado.
 *
 * @param {Array} modals - Slots en el nuevo orden (fondo primero).
 */
function aplicar_orden(modals) {
  for (let i = 0; i < modals.length; i++) {
    modals[i].id = i
    if (modals[i].activo) modals[i].zIndex = z_index_de_capa(i)
  }
  modals_.value = modals
}

/**
 * Reordena la pila para rellenar los huecos que dejan los modales cerrados. Mismo
 * algoritmo que `modals_ordenados()` de SGI: los activos quedan empaquetados al
 * frente del array y el siguiente slot libre es `activos.length`, por encima de
 * todos los abiertos.
 *
 * @returns {Number} Índice del siguiente slot libre.
 */
function modals_ordenados() {
  const activos = modals_.value.filter((m) => m.activo)
  const inactivos = modals_.value.filter((m) => !m.activo)
  aplicar_orden(activos.concat(inactivos))
  return activos.length
}

/**
 * Muestra un modal.
 *
 * @param {VueComponent|Object} componente - Componente a incrustar en el cuerpo del modal.
 *   Puede ser un componente simple (se usa como body) o un objeto compuesto
 *   `{ body, header?, footer? }`.
 * @param {String} titulo - Título a mostrar en el modal.
 * @param {Object} [parametros={}] - Parámetros a pasar al componente interno (se le
 *   agregan `_modal_cod` y `_config_modal`).
 * @param {Object} [config_modal={}] - Configuración del propio modal: `size`
 *   ('sm'|'md'|'lg'|'full'), `styles` (ancho/alto inline), `cssClass`, `resizable`, `id`.
 *   No se modifica el objeto recibido: se trabaja sobre una copia superficial.
 * @returns {Object} - `{ code }` identificador del modal para `ocultar_modal(code)`.
 */
function mostrar_modal(componente, titulo, parametros = {}, config_modal = {}) {
  ultimo_cod_modal += 1

  // Copia: escribir `id` sobre el objeto del llamador hacía que, al reutilizarlo,
  // un modal nuevo pisara al anterior.
  const config = { ...(config_modal ?? {}) }
  if (config.id == null) {
    config.id = modals_ordenados()
  }

  const slot = modals_.value[config.id]
  if (!slot) {
    console.error('[useModal] No hay un slot libre para el modal; se ignora la apertura.', config)
    return { code: Number(ultimo_cod_modal) }
  }
  if (slot.activo) {
    console.warn('[useModal] Se sobreescribe un modal activo; puede dar lugar a errores inesperados.', config)
    al_cerrar_por_code.delete(slot.code)
  }

  slot.activo = true
  slot.minimized = false
  slot.zIndex = z_index_de_capa(slot.id)
  slot.position.x = 0
  slot.position.y = 0
  slot.resize.width = null
  slot.resize.height = null

  const esCompuesto = !!(componente && (componente.body || componente.header || componente.footer))
  const bodyComponent = esCompuesto ? componente.body : componente
  const headerComponent = esCompuesto ? componente.header : null
  const footerComponent = esCompuesto ? componente.footer : null

  slot.componente = bodyComponent ? markRaw(bodyComponent) : null
  slot.componente_header = headerComponent ? markRaw(headerComponent) : null
  slot.componente_footer = footerComponent ? markRaw(footerComponent) : null

  slot.parametros = { ...parametros, '_config_modal': config, '_modal_cod': ultimo_cod_modal }
  slot.titulo = titulo
  slot.config_modal = config
  slot.code = Number(ultimo_cod_modal)

  return { code: Number(ultimo_cod_modal) }
}

/**
 * Oculta el modal con el código recibido. Si no se pasa código, oculta todos.
 *
 * Cerrar por código una confirmación sin responder (botón X, clic en el fondo o
 * llamada directa) ejecuta su `no_confirma_accion`. Sin código es un cierre
 * global de limpieza (p. ej. cambio de ruta o de sesión), no una respuesta del
 * usuario: no se ejecuta ningún callback.
 *
 * @param {Number|null} cod - Código del modal a ocultar.
 */
function ocultar_modal(cod = null) {
  if (cod != null) {
    for (let i = 0; i < modals_.value.length; i++) {
      if (cod == modals_.value[i].code) {
        modals_.value[i].activo = false
        break
      }
    }
    const al_cerrar = al_cerrar_por_code.get(Number(cod))
    if (al_cerrar) {
      al_cerrar_por_code.delete(Number(cod))
      al_cerrar()
    }
  } else {
    al_cerrar_por_code.clear()
    for (let i = 0; i < modals_.value.length; i++) {
      modals_.value[i].activo = false
    }
  }
}

/**
 * Minimiza el modal con el código recibido. Un modal minimizado oculta su
 * overlay/diálogo (el componente sigue montado y conserva su estado) y pasa a mostrarse únicamente como entrada en la taskbar del
 * contenedor. No-op si el modal no existe o no está activo.
 *
 * @param {Number} cod - Código del modal a minimizar.
 */
function minimizar(cod) {
  const modal = modals_.value.find((m) => m.activo && m.code === cod)
  if (modal) {
    modal.minimized = true
  }
}

/**
 * Restaura (maximiza) el modal con el código recibido, volviendo a mostrar su
 * overlay/diálogo y quitándolo de la taskbar. Lo trae al frente de la pila.
 *
 * @param {Number} cod - Código del modal a restaurar.
 */
function restaurar(cod) {
  const modal = modals_.value.find((m) => m.activo && m.code === cod)
  if (modal) {
    modal.minimized = false
    traer_al_frente(cod)
  }
}

/**
 * Trae al frente (top de la pila) el modal con el código recibido, reasignando su
 * z-index determinístico según su nueva posición. No-op si el modal no existe o
 * ya está al frente.
 *
 * @param {Number} cod - Código del modal a traer al frente.
 */
function traer_al_frente(cod) {
  const activos = modals_.value.filter((m) => m.activo)
  if (activos.length <= 1) return
  const target = activos.find((m) => m.code === cod)
  if (!target || activos[activos.length - 1] === target) return

  const restantes = activos.filter((m) => m.code !== cod)
  const inactivos = modals_.value.filter((m) => !m.activo)
  aplicar_orden(restantes.concat([target]).concat(inactivos))
}

/**
 * Actualiza la posición (offset) de un modal para el arrastre manual.
 *
 * @param {Number} cod - Código del modal.
 * @param {Number} x - Desplazamiento horizontal en px.
 * @param {Number} y - Desplazamiento vertical en px.
 */
function actualizar_posicion(cod, x, y) {
  const modal = modals_.value.find((m) => m.activo && m.code === cod)
  if (modal) {
    modal.position.x = x
    modal.position.y = y
  }
}

/** Título por defecto de cada tipo de alerta. */
const TITULOS_ALERTA = {
  info: 'Info',
  success: 'Éxito',
  warning: 'Advertencia',
  error: 'Error',
}

/**
 * Alerta simple (un sólo botón "Aceptar").
 *
 * @param {String} texto - Texto del cuerpo (texto plano, salvo con `html: true`).
 * @param {String|Object} [opciones='info'] - Tipo de alerta ('info'|'success'|'warning'|'error')
 *   u objeto `{ tipo, titulo, html }`. Un tipo desconocido se trata como 'info'.
 * @param {String} [opciones.tipo='info'] - Tipo de alerta.
 * @param {String} [opciones.titulo] - Título personalizado; por defecto, el del tipo.
 * @param {Boolean} [opciones.html=false] - Interpreta el texto como HTML sanitizado
 *   (solo formato). Escapar igual los datos variables.
 */
function mostrar_alerta(texto, opciones = 'info') {
  const { tipo, titulo, texto_plano, html } = typeof opciones === 'string' ? { tipo: opciones } : opciones || {}
  const tipo_alerta = Object.prototype.hasOwnProperty.call(TITULOS_ALERTA, tipo) ? tipo : 'info'
  const { code } = mostrar_modal(
    { body: DialogConfirm, footer: ModalFooter },
    titulo || TITULOS_ALERTA[tipo_alerta],
    {
      texto,
      texto_plano,
      html,
      botones_footer: [
        { label: 'Aceptar', autofocus: true, onClick: () => ocultar_modal(code) },
      ],
    },
    { size: 'sm', resizable: false, cssClass: `gmm-alerta gmm-alerta-${tipo_alerta}` }
  )
}

/**
 * Confirmación Sí/No.
 *
 * @param {Object} params
 * @param {String} params.title - Título del modal.
 * @param {String} params.text - Texto del cuerpo (texto plano, salvo con `html: true`).
 * @param {Boolean} [params.html=false] - Interpreta el texto como HTML sanitizado
 *   (solo formato). Escapar igual los datos variables.
 * @param {Function} params.confirmar_accion - Se ejecuta al presionar "Sí".
 * @param {Function} [params.no_confirma_accion] - Se ejecuta al presionar "No" o al
 *   cerrar sin responder (ver `ocultar_modal`).
 * @param {String} [params.severity_confirmar='success'] - Clase de estilo del botón "Sí".
 */
function mostrar_confirm(params) {
  // Cada confirmación se resuelve una sola vez y sin modificar `params`.
  let resuelta = false
  let code = null
  const rechazar = () => {
    if (resuelta) return
    resuelta = true
    if (typeof params.no_confirma_accion === 'function') params.no_confirma_accion()
  }
  const confirmar = () => {
    if (resuelta) return
    resuelta = true
    ocultar_modal(code)
    params.confirmar_accion()
  }
  code = mostrar_modal(
    { body: DialogConfirm, footer: ModalFooter },
    params.title,
    {
      texto: params.text,
      texto_plano: params.texto_plano,
      html: params.html,
      botones_footer: [
        {
          label: 'No',
          severity: 'secondary',
          autofocus: true,
          // `ocultar_modal` ejecuta `rechazar` a través de `al_cerrar_por_code`.
          onClick: () => ocultar_modal(code),
        },
        {
          label: 'Sí',
          severity: params.severity_confirmar || 'success',
          autofocus: false,
          onClick: confirmar,
        },
      ],
    },
    { size: 'sm', resizable: false }
  ).code
  // Si no había slot libre el modal no se abrió: no se registra nada.
  if (modals_.value.some((m) => m.activo && m.code === code)) {
    al_cerrar_por_code.set(code, rechazar)
  }
}

/**
 * Establece la base de z-index de la pila. Se aplica en caliente: las capas
 * activas recalculan su z-index determinístico (`base + (id + 1) * Z_INDEX_STEP`)
 * y el contenedor `.gmm-stack` (que lee `z_index_base`) se reajusta al valor.
 * El valor se fuerza a número.
 *
 * @param {Number} valor - Nueva base (por defecto `Z_INDEX_BASE = 10000`).
 */
function set_z_index_base(valor) {
  z_index_base.value = Number(valor)
  for (let i = 0; i < modals_.value.length; i++) {
    if (modals_.value[i].activo) {
      modals_.value[i].zIndex = z_index_de_capa(modals_.value[i].id)
    }
  }
}

export function useModal() {
  return {
    modals_,
    z_index_base,
    mostrar_modal,
    ocultar_modal,
    minimizar,
    restaurar,
    traer_al_frente,
    actualizar_posicion,
    mostrar_alerta,
    mostrar_confirm,
    inic_modals,
    set_z_index_base,
  }
}