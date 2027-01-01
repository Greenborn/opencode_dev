<template>
  <div class="te-wrapper">
    <!-- Toolbar -->
    <div v-if="!config?.hideToolbar || toolbarActionButtons.length" class="te-toolbar">
      <div class="te-toolbar-start">
        <button v-for="btn in toolbarButtons" :key="btn.key"
          :class="['te-btn', severityClass(btn.severity), btn.class]"
          :disabled="btn.isDisabled()"
          @click="btn.onClick"
          :title="btn.getLabel()"
          :data-help="btn.helpKey || undefined">
          <span v-if="btn.icon" class="te-btn-icon" v-html="iconSvg(btn.icon)"></span>{{ btn.getLabel() }}
        </button>
        <template v-if="toolbarActionButtons.length">
          <span v-if="toolbarButtons.length" class="te-toolbar-divider">|</span>
          <button v-for="btn in toolbarActionButtons" :key="'ra-' + btn.key"
            :class="['te-btn', severityClass(btn.severity), btn.class]"
            :disabled="btn.isDisabled() || !toolbarActionSelection.length"
            @click="btn.onClick(toolbarActionSelection.length === 1 ? toolbarActionSelection[0] : toolbarActionSelection)"
            :title="btn.getLabel()"
          :data-help="btn.helpKey || undefined">
            <span v-if="btn.icon" class="te-btn-icon" v-html="iconSvg(btn.icon)"></span>{{ btn.getLabel() }}
          </button>
        </template>
      </div>
      <div v-if="!config?.hideToolbarEnd" class="te-toolbar-end">
        <!-- Dropdown visibilidad de columnas -->
        <div v-if="!config?.hideColumnSelector" class="te-dropdown" ref="colsDropdownRef"
          :data-help="config?.columnSelectorHelpKey || undefined">
          <button class="te-btn te-btn-outline-secondary" type="button" title="Columnas" @click="colsDropdownOpen = !colsDropdownOpen">
            <span class="te-btn-icon" v-html="iconSvg('columns')"></span>Columnas
          </button>
          <div v-if="colsDropdownOpen" class="te-dropdown-menu" style="min-width:220px">
            <label v-for="col of availableColumns" :key="col.field"
              class="te-dropdown-item">
              <input type="checkbox" :id="'te-cols-'+col.field" :value="col"
                v-model="selectedColumns" class="te-checkbox"
                @change="onColumnsChangeDebounced" />
              {{ col.headerName }}
            </label>
          </div>
        </div>
        <!-- Búsqueda global -->
        <div class="te-search" :data-help="config?.searchHelpKey || undefined">
          <span class="te-search-icon" v-html="iconSvg('search')"></span>
          <input type="text" class="te-search-input" v-model="globalFilterValue"
            @input="onGlobalFilterDebounced" placeholder="Buscar..." />
        </div>
      </div>
    </div>

    <div v-if="inlineError" class="te-inline-error" role="alert">{{ inlineError }}</div>
    <div v-if="loadError" class="te-inline-error te-load-error" role="alert">{{ loadError }}</div>
    <div v-if="csvError" class="te-inline-error te-csv-error" role="alert">
      {{ csvError }}
      <button type="button" class="te-error-close" title="Cerrar" @click="csvError = ''">×</button>
    </div>
    <div v-if="deleteError" class="te-inline-error te-delete-error" role="alert">
      {{ deleteError }}
      <button type="button" class="te-error-close" title="Cerrar" @click="deleteError = ''">×</button>
    </div>

    <!-- Scroll wrap -->
    <div class="te-scroll-wrap" :style="scrollHeight ? { height: scrollHeight, minHeight: scrollHeight } : {}"
      :class="{ 'te-virtual-wrap': virtualActive }" ref="scrollWrapRef" @scroll.passive="updateWindow">
      <!-- Loading overlay -->
      <div v-if="loading" class="te-loading-overlay">
        <div class="te-loading-spinner" role="status">
          <span class="te-sr-only">Cargando...</span>
        </div>
      </div>

      <!-- Vista lista en móviles (config.mobileListView) -->
      <div v-if="useMobileList" class="te-mobile-list">
        <TableCard v-for="(row, rIdx) of displayRows" :key="trackByRow(row, rIdx)" :row="row"
          :selected="isSelected(row)" :highlight="selectedRow === row" :version="rowsVersion" :ctx="rowCtx" />
        <div v-if="!displayRows.length" class="te-mobile-empty">{{ emptyText }}</div>
      </div>

      <table v-else class="te-table" :class="{ 'te-striped': striped, 'te-virtual': virtualActive && targetRowHeight }"
        :style="virtualActive && targetRowHeight ? { '--te-row-height': targetRowHeight + 'px' } : null">
        <colgroup>
          <col v-if="selectionMode !== null" :style="{ width: selectionColWidth }" />
          <col v-if="rowActionButtons.length && !useToolbarActions" :style="{ width: actionColWidth }" />
          <col v-for="col of visibleColumns" :key="col.field"
            :style="{ width: anchoColumna(col.field) }" :data-field="col.field" />
          <col class="te-col-filler" />
        </colgroup>

        <thead>
          <!-- Grupos de columnas -->
          <tr v-if="hasColumnGroups" class="te-header-group-row">
            <th v-if="selectionMode !== null" class="te-th te-th-sel" :rowspan="2">
              <input v-if="selectionMode === 'multiple'" type="checkbox"
                :checked="isAllSelected" @change="toggleSelectAll" class="te-checkbox" />
            </th>
            <th v-if="rowActionButtons.length && !useToolbarActions" class="te-th te-th-acts" :rowspan="2">Acciones</th>
            <template v-for="hcol of columnGroupHeaders" :key="hcol._key">
              <th v-if="hcol._type === 'group'" :colspan="hcol._span" class="te-th te-th-group">
                <div class="te-th-content">
                  <span class="te-th-group-label">{{ hcol.headerName }}</span>
                </div>
              </th>
              <th v-else :rowspan="2" :data-field="hcol._col.field" :data-help="hcol._col.helpKey || undefined"
                :class="['te-th', hcol._col.css, { 'te-th-sorted': sortField === hcol._col.field }]">
                <div class="te-th-content">
                  <span class="te-th-label" @click="onSortClick(hcol._col.field)">
                    {{ hcol._col.headerName }}
                    <span v-if="hcol._col.sortable !== false" class="te-sort-icon-std">
                      <span v-html="iconSvg(sortIconName(hcol._col.field))"></span>
                    </span>
                  </span>
                </div>
                <div class="te-resize-handle" @pointerdown.stop="onResizeStart($event, hcol._col.field)"
                  @dblclick.stop="onResizeDblClick($event, hcol._col.field)" @click.stop></div>
              </th>
            </template>
            <th class="te-th te-th-filler" :rowspan="2"></th>
          </tr>
          <tr v-if="hasColumnGroups" class="te-header-row te-has-groups">
            <template v-for="hcol of columnGroupHeaders" :key="'r2-'+hcol._key">
              <template v-if="hcol._type === 'group'">
                <th v-for="col of hcol._cols" :key="col.field" :data-field="col.field" :data-help="col.helpKey || undefined"
                  :class="['te-th', col.css, { 'te-th-sorted': sortField === col.field }]">
                  <div class="te-th-content">
                    <span class="te-th-label" @click="onSortClick(col.field)">
                      {{ col.headerName }}
                      <span v-if="col.sortable !== false" class="te-sort-icon-std">
                        <span v-html="iconSvg(sortIconName(col.field))"></span>
                      </span>
                    </span>
                  </div>
                  <div class="te-resize-handle" @pointerdown.stop="onResizeStart($event, col.field)"
                    @dblclick.stop="onResizeDblClick($event, col.field)" @click.stop></div>
                </th>
              </template>
            </template>
          </tr>

          <!-- Fila header principal (sin grupos) -->
          <tr v-if="!hasColumnGroups" class="te-header-row">
            <th v-if="selectionMode !== null" class="te-th te-th-sel">
              <input v-if="selectionMode === 'multiple'" type="checkbox"
                :checked="isAllSelected" @change="toggleSelectAll" class="te-checkbox" />
            </th>
            <th v-if="rowActionButtons.length && !useToolbarActions" class="te-th te-th-acts">Acciones</th>
            <th v-for="col of visibleColumns" :key="col.field"
              :data-field="col.field"
              :data-help="col.helpKey || undefined"
              :class="['te-th', col.css, {
                'te-th-dragover-left': dragOverField === col.field && dropSide === 'left',
                'te-th-dragover-right': dragOverField === col.field && dropSide === 'right',
                'te-th-dragging': dragField === col.field,
                'te-th-sorted': sortField === col.field
              }]"
              :draggable="reorderableColumns"
              @dragstart="onDragStart($event, col.field)"
              @dragenter.prevent="onDragEnter($event, col.field)"
              @dragover.prevent="onDragOver($event, col.field)"
              @dragleave="onDragLeave($event, col.field)"
              @drop.prevent="onDrop($event, col.field)"
              @dragend="onDragEnd">
              <div class="te-th-content">
                <span v-if="reorderableColumns" class="te-th-grip" v-html="iconSvg('grip')"></span>
                <span class="te-th-label" @click="onSortClick(col.field)">
                  {{ col.headerName }}
                  <span v-if="col.sortable !== false" class="te-sort-icon-std">
                    <span v-html="iconSvg(sortIconName(col.field))"></span>
                  </span>
                </span>
              </div>
              <div class="te-resize-handle" :class="{ 'te-resizing-active': resizingField === col.field }"
                draggable="false" @pointerdown.stop="onResizeStart($event, col.field)"
                @dblclick.stop="onResizeDblClick($event, col.field)" @click.stop></div>
              <div v-if="dragOverField === col.field && dropSide === 'left'" class="te-drop-indicator te-drop-left"></div>
              <div v-if="dragOverField === col.field && dropSide === 'right'" class="te-drop-indicator te-drop-right"></div>
            </th>
            <th class="te-th te-th-filler"></th>
          </tr>

          <!-- Fila de filtros por columna -->
          <tr v-if="showFilterRow" class="te-filter-row">
            <td v-if="selectionMode !== null" class="te-td"></td>
            <td v-if="rowActionButtons.length && !useToolbarActions" class="te-td"></td>
            <td v-for="col of visibleColumns" :key="'f-'+col.field" class="te-td">
              <select v-if="col.filter?.type === 'select'" v-model="columnFilters[col.field]"
                @change="onSelectFilterChange" class="te-filter-input te-filter-select">
                <option value="">Todos</option>
                <option v-for="opt of col.filter.options" :key="opt.value" :value="opt.value">
                  {{ opt.label }}
                </option>
              </select>
              <input v-else-if="col.filter?.type === 'text' || !hasFilterDefs"
                v-model="columnFilters[col.field]" @input="onColumnFilterDebounced"
                type="text" class="te-filter-input" placeholder="" />
              <div class="te-resize-handle" draggable="false"
                @pointerdown.stop="onResizeStart($event, col.field)"
                @dblclick.stop="onResizeDblClick($event, col.field)" @click.stop></div>
            </td>
            <td class="te-td te-td-filler"></td>
          </tr>
        </thead>

        <tbody v-resize-edge>
          <template v-if="!virtualActive">
            <TableRow v-for="(row, rIdx) of displayRows" :key="trackByRow(row, rIdx)" :row="row"
              :selected="isSelected(row)" :highlight="selectedRow === row"
              :editing-field="editingCell && editingCell.row === row ? editingCell.field : null"
              :version="rowsVersion" :ctx="rowCtx" />
          </template>
          <!-- config.virtualScroll: sólo las filas de la ventana, entre espaciadores -->
          <template v-else>
            <template v-for="item of virtualItems" :key="item.key">
              <TableRow v-if="item.row" :row="item.row"
                :selected="isSelected(item.row)" :highlight="selectedRow === item.row"
                :editing-field="editingCell && editingCell.row === item.row ? editingCell.field : null"
                :version="rowsVersion" :ctx="rowCtx" />
              <tr v-else-if="item.parity" class="te-spacer" style="display:none" aria-hidden="true"></tr>
              <tr v-else class="te-spacer" aria-hidden="true">
                <td :colspan="totalColspan" :style="{ height: item.height + 'px' }"></td>
              </tr>
            </template>
          </template>
          <tr v-if="!displayRows.length">
            <td :colspan="totalColspan" class="te-td te-empty">{{ emptyText }}</td>
          </tr>
        </tbody>
      </table>

      <!-- Sentinel para infinite scroll -->
      <div v-if="infiniteScroll" ref="sentinelRef" class="te-sentinel">
        <span v-if="isLoadingMore" class="te-loading-spinner"></span>
      </div>
    </div>

    <!-- Paginador -->
    <div v-show="!infiniteScroll && showPaginator" class="te-paginator"
      :data-help="config?.paginatorHelpKey || undefined">
      <span class="te-page-info">Mostrando {{ pageStart }} a {{ pageEnd }} de {{ totalRows }}</span>
      <div class="te-page-controls">
        <button class="te-page-btn" :disabled="page <= 1" @click="goToPage(1)">««</button>
        <button class="te-page-btn" :disabled="page <= 1" @click="goToPage(page - 1)">«</button>
        <span class="te-page-current">{{ page }} / {{ totalPages }}</span>
        <button class="te-page-btn" :disabled="page >= totalPages" @click="goToPage(page + 1)">»</button>
        <button class="te-page-btn" :disabled="page >= totalPages" @click="goToPage(totalPages)">»»</button>
      </div>
      <select v-model="pageSize" class="te-select" @change="onPageSizeChange">
        <option v-for="s of pageSizeOptions" :key="s" :value="s">{{ s }}</option>
      </select>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onUnmounted, nextTick } from 'vue'
import { BtnConfig, toBtnConfig } from '../core/BtnConfig.js'
import { getGlobalPreferencesAdapter } from '../core/preferenciasAdapter.js'
import { iconSvg } from '../core/icons.js'
import TableRow from './TableRow.vue'
import TableCard from './TableCard.vue'
import { invertHexColor, applyRowStyling, applyFieldDefCss, plainValue } from '../core/styling.js'
import { escaparHtml as escapar } from '../core/escapar.js'
import { parsearMoneda, parsearNumero, parsearEntero } from '../core/moneda.js'

const props = defineProps({
  api: { type: Object, default: null },
  permisos: { type: Object, default: () => ({}) },
  config: { type: Object, default: () => ({}) },
  data: { type: Object, default: null },
  id: { type: String, default: null },
  // Trata el contenido de las celdas como texto (incluido lo que devuelven los valueFormatters).
  // Para que un formateador arme HTML, listar su columna en config.columnasHtml.
  escaparHtml: { type: Boolean, default: true },
})

const emit = defineEmits(['loaded', 'rowSelected', 'rowDoubleClick', 'createRequest', 'editRequest', 'deleteRequest', 'inlineEditRejected', 'error'])

const STORAGE_KEY_PREFIX = 'te_cfg'

// ── Preferencias ─────────────────────────────────────
const prefStore = computed(() => props.config?.preferencesStore || getGlobalPreferencesAdapter())

function getPrefKey() { return props.id ? `${STORAGE_KEY_PREFIX}_${props.id}` : null }

let saveTimer = null

// Las preferencias se piden en paralelo con los datos, pero las columnas no se aplican hasta tenerlas:
// así no parpadean ni hay columnas sobre las que guardar algo que las pise.
// Mientras están en camino es una promesa; después, null (processData vuelve a ser sincrónico).
let preferenciasPendientes = null

function pedirPreferencias() {
  const store = prefStore.value
  if (!store.fetchMisPreferencias) return
  preferenciasPendientes = (async () => {
    try {
      const res = await store.fetchMisPreferencias()
      if (isFailedResponse(res)) console.error('[TableEditor] no se pudieron cargar las preferencias:', res)
    } catch (err) {
      console.error('[TableEditor] no se pudieron cargar las preferencias:', err)
    }
    preferenciasPendientes = null
  })()
}

async function loadPersistedConfig() {
  const key = getPrefKey()
  if (!key) return null
  try {
    const val = prefStore.value.valor(key)
    if (val) return typeof val === 'string' ? JSON.parse(val) : val
    return null
  } catch (err) {
    console.error('[TableEditor] preferencias ilegibles:', err)
    return null
  }
}

async function savePersistedConfig() {
  const key = getPrefKey()
  if (!key) return
  const allFields = availableColumns.value.map(c => c.field)
  const visibles = new Set(selectedColumns.value.map(c => c.field))
  // Solo se guardan los anchos que el usuario cambió: los anchos por defecto (defaultColumnWidths) se recalculan en cada carga.
  const cw = {}
  for (const f of allFields) if (columnWidths.value[f]) cw[f] = columnWidths.value[f]
  // Sin reordenamiento del usuario no se guarda el orden: así sigue valiendo config.columnOrder.
  const orden = columnOrder.value.length ? { columnOrder: fullOrder.value, userOrder: true } : {}
  const hiddenFields = allFields.filter(f => !visibles.has(f))
  try {
    const res = await prefStore.value.guardarValores({
      [key]: JSON.stringify({ ...orden, columnWidths: cw, hiddenFields }),
    })
    if (isFailedResponse(res)) console.error('[TableEditor] no se pudieron guardar las preferencias:', res)
  } catch (err) {
    console.error('[TableEditor] no se pudieron guardar las preferencias:', err)
  }
}

function debouncedPersist() {
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    saveTimer = null
    savePersistedConfig()
  }, 500)
}

// Guarda de inmediato los cambios pendientes (evita perder la configuracion
// cuando la tabla se desmonta o el usuario cierra/navega fuera de la pagina).
function flushPersist() {
  if (!colsTimer && !saveTimer) return null
  clearTimeout(colsTimer)
  colsTimer = null
  clearTimeout(saveTimer)
  saveTimer = null
  return savePersistedConfig()
}

// ── Estado reactivo ──────────────────────────────────
const rows = ref([])
const columnDefs = ref([])
const selectedColumns = ref([])
const availableColumns = ref([])
// Firma de los campos de la última carga de columnas: si no cambia entre
// recargas de datos (ej. actualización en vivo), se preserva el estado de
// columnas de la sesión y no se re-leen preferencias persistidas.
const firmaColumnas = ref(null)
// Definiciones con las que se armaron las columnas actuales.
let firmaDefs = null
let lastColumnsSource = null
const isLoaded = ref(false)
const editEnabled = ref(true)
const selectionMode = ref('single')
const selectedRow = ref(null)
const selectedRows = ref(new Map())
const sortField = ref(null)
const sortOrder = ref('asc')
// Lo que muestran los controles de filtro...
const columnFilters = ref({})
const globalFilterValue = ref('')
// ...y lo que efectivamente se aplica: cambia al vencer el debounce.
const appliedColumnFilters = ref({})
const appliedGlobalFilter = ref('')
const page = ref(1)
const pageSize = ref(25)
const pageSizeOptions = ref([25, 50, 100, 200])
const scrollHeight = ref(null)
const showPaginator = ref(true)
const showFilterRow = ref(false)
const striped = ref(true)
const reorderableColumns = ref(true)
const selectionColWidth = ref('3rem')
const actionColWidth = ref('10rem')
const columnWidths = ref({})
// Ancho de una columna: el que eligió el usuario, si no el de config.defaultColumnWidths, si no 15rem.
function anchoColumna(field) {
  return columnWidths.value[field] || props.config?.defaultColumnWidths?.[field] || '15rem'
}
const columnOrder = ref([])
const loading = ref(false)
const totalRecords = ref(0)
const lazy = computed(() => props.config?.lazy === true)
const infiniteScroll = computed(() => props.config?.infiniteScroll === true || (props.config?.infiniteScroll !== false && lazy.value))
const isLoadingMore = ref(false)
const hasMorePages = ref(true)
const infinitePage = ref(1)
const sentinelRef = ref(null)
const scrollWrapRef = ref(null)
const colsDropdownRef = ref(null)
const colsDropdownOpen = ref(false)
let infiniteObserver = null

// Drag & drop
const dragField = ref(null)
const dragOverField = ref(null)
const dropSide = ref(null)

// Resize
const resizingField = ref(null)
let resizeStartX = null
let resizeStartWidth = null
let resizeX = null
let resizeFrame = null

// Inline editing
const editingCell = ref(null)
const inlineEditValue = ref('')
let inlineInitialText = ''
const inlineError = ref('')
let inlineErrorTimer = null
let inlineSaveTimer = null
let pendingInlineSave = null
// Mientras se reubica el editor tras reemplazar las filas, el blur del DOM no confirma la edición.
let restaurandoEditor = false
// Fallos de carga, exportación y borrado que se muestran en pantalla.
const loadError = ref('')
const deleteError = ref('')
const csvError = ref('')
const emptyText = computed(() => loadError.value ? 'No se pudieron cargar los datos' : 'Sin registros')
// Último guardado por celda (row -> { campo: job }), para que el rollback no pise ediciones más nuevas.
const lastInlineJobs = new WeakMap()
// Generación de las cargas lazy: las respuestas de una generación anterior se descartan.
let lazySeq = 0
// Cancela los pedidos lazy de la generación en curso cuando pasan a ser obsoletos.
let lazyAbort = null
let desmontado = false
let lastFieldsDef

// Filter debounce
let filterTimer = null
let gfTimer = null
let colsTimer = null

// Labels
const elementLabels = ref({
  create: 'Nuevo', edit: 'Editar', delete: 'Borrar',
  article: 'un', deleted: 'eliminado'
})

// ── Computed ─────────────────────────────────────────
// Orden inicial: el de config.columnOrder y, para lo que no liste, el de fields_def.
const baseOrder = computed(() => {
  const fields = availableColumns.value.map(c => c.field)
  const listed = Array.isArray(props.config?.columnOrder) ? props.config.columnOrder.filter(f => fields.includes(f)) : []
  return [...new Set([...listed, ...fields])]
})
// Orden de todas las columnas, visibles u ocultas (columnOrder sólo existe si el usuario reordenó).
const fullOrder = computed(() => completarOrden(columnOrder.value, baseOrder.value))
const visibleColumns = computed(() => {
  const porCampo = new Map(selectedColumns.value.map(c => [c.field, c]))
  return fullOrder.value.filter(f => porCampo.has(f)).map(f => porCampo.get(f))
})

// Devuelve los campos de `base` en el orden de `orden`; cada campo que falte en `orden`
// se inserta a continuación del que lo precede en `base`.
function completarOrden(orden, base) {
  if (!orden.length) return base
  const result = [...new Set(orden)].filter(f => base.includes(f))
  base.forEach((field, i) => {
    if (result.includes(field)) return
    let at = 0
    for (let j = i - 1; j >= 0; j--) {
      const prev = result.indexOf(base[j])
      if (prev >= 0) { at = prev + 1; break }
    }
    result.splice(at, 0, field)
  })
  return result
}

// Orden guardado que refleja una elección del usuario.
function ordenGuardado(saved) {
  const orden = saved?.columnOrder
  if (!Array.isArray(orden)) return []
  if (saved.userOrder === true) return orden
  // Hasta la 2.0.0 se guardaba el orden de fields_def aunque no se hubiera reordenado: ese valor se ignora.
  const natural = availableColumns.value.map(c => c.field).filter(f => orden.includes(f))
  const propio = orden.filter(f => natural.includes(f))
  return JSON.stringify(natural) === JSON.stringify(propio) ? [] : orden
}

// Los botones personalizados con `permissions` se muestran sólo si config.permissionsCheck lo aprueba.
const rowActionButtons = computed(() => (buttonGroups.value.rowActions || []).filter(b => hasPermission(b.permissions)))
const useToolbarActions = computed(() => props.config?.rowActionsMode === 'toolbar')
// Permite mostrar además los botones de acción dentro de la mobile-card aunque rowActionsMode sea 'toolbar'
// (la tabla de escritorio nunca tiene columna de acciones; esto sólo afecta la vista de cards en mobile).
const showCardActions = computed(() => useToolbarActions.value && props.config?.cardActions === true)
const toolbarActionButtons = computed(() => (useToolbarActions.value ? rowActionButtons.value.filter(b => b.isVisible()) : []))
// Filas efectivamente seleccionadas para las row actions del toolbar, válido tanto en
// selectionMode 'single' (usa selectedRow) como 'multiple' (usa el Map selectedRows).
const toolbarActionSelection = computed(() => visibleSelection())
const legacyLazy = computed(() => props.config?.lazyProtocol === 'legacy')
const hasFilterDefs = computed(() => !!props.config?.columnFilterDefs)
const dataPipeline = computed(() => props.config?.dataPipeline || null)
const stylingCfg = computed(() => props.config?.styling || null)
const hasPermissionsCheck = computed(() => typeof props.config?.permissionsCheck === 'function')

const totalColspan = computed(() => {
  let n = visibleColumns.value.length + 1
  if (selectionMode.value !== null) n++
  if (rowActionButtons.value.length && !useToolbarActions.value) n++
  return n
})

const hasColumnGroups = computed(() => props.config?.columnGroups?.length > 0)

// ── Vista lista en móviles ───────────────────────────
// Parametrizable: config.mobileListView (default false) y config.mobileBreakpoint (px, default 768).
const mobileListOption = computed(() => props.config?.mobileListView === true)
const mobileBreakpoint = computed(() => props.config?.mobileBreakpoint ?? 768)
const isMobileViewport = ref(false)
const useMobileList = computed(() => mobileListOption.value && isMobileViewport.value)
let mobileMql = null

function onMobileMqlChange(e) { isMobileViewport.value = e.matches }

function setupMobileQuery() {
  if (mobileMql) mobileMql.removeEventListener('change', onMobileMqlChange)
  mobileMql = null
  isMobileViewport.value = false
  if (!mobileListOption.value || typeof window === 'undefined' || !window.matchMedia) return
  mobileMql = window.matchMedia(`(max-width: ${mobileBreakpoint.value}px)`)
  isMobileViewport.value = mobileMql.matches
  mobileMql.addEventListener('change', onMobileMqlChange)
}

const inlineEditingConfig = computed(() => props.config?.inlineEditing)
const inlineEditFields = computed(() => inlineEditingConfig.value?.campos || {})

const columnGroupHeaders = computed(() => {
  if (!hasColumnGroups.value) return []
  const groups = props.config.columnGroups || []
  const cols = visibleColumns.value
  const fieldToGroup = {}
  for (let gi = 0; gi < groups.length; gi++) {
    for (const f of groups[gi].fields) fieldToGroup[f] = gi
  }
  const result = []
  let i = 0
  while (i < cols.length) {
    const col = cols[i]
    const gi = fieldToGroup[col.field]
    if (gi !== undefined) {
      const groupCols = []
      while (i < cols.length && fieldToGroup[cols[i].field] === gi) {
        groupCols.push(cols[i])
        i++
      }
      // Un grupo puede quedar en tramos separados: la clave incluye su primer campo.
      result.push({ _key: 'g-' + gi + '-' + groupCols[0].field, _type: 'group', headerName: groups[gi].headerName, _span: groupCols.length, _cols: groupCols })
    } else {
      result.push({ _key: 'c-' + col.field, _type: 'col', _col: col })
      i++
    }
  }
  return result
})

// Vacíos, luego números (también si llegan como texto, con punto decimal) y por último texto.
function claveOrden(v) {
  if (v == null || v === '') return { tipo: 0, texto: '' }
  const texto = String(v).toLowerCase()
  const esNumero = typeof v === 'number' ? !Number.isNaN(v) : typeof v === 'string' && /^\s*-?\d+(\.\d+)?\s*$/.test(v)
  return esNumero ? { tipo: 1, texto, numero: Number(v) } : { tipo: 2, texto }
}

// Equivale a localeCompare sin argumentos, pero sin preparar el comparador en cada llamada.
const collator = new Intl.Collator()

function compararClaves(x, y) {
  if (x.tipo !== y.tipo) return x.tipo - y.tipo
  if (x.tipo === 1 && x.numero !== y.numero) return x.numero < y.numero ? -1 : 1
  return collator.compare(x.texto, y.texto)
}

// Texto de un valor para buscar, filtrar y exportar: los objetos se serializan igual que en las columnas json.
function comoTexto(v) {
  return v !== null && typeof v === 'object' && !(v instanceof Date) ? JSON.stringify(v) : String(v)
}

// El dato de una celda: tras una edición con `format`, row[field] es el texto mostrado y el valor está en __raw.
function valorDato(row, field) {
  const crudo = row.__raw?.[field]
  return crudo !== undefined ? crudo : plainValue(row[field])
}

// Filtro y orden en cliente, separados: ordenar no vuelve a filtrar.
const matchingRows = computed(() => {
  let r = rows.value || []
  const gf = appliedGlobalFilter.value
  if (gf) {
    const q = gf.toLowerCase()
    r = r.filter(row => visibleColumns.value.some(c => {
      const v = valorDato(row, c.field)
      return v != null && comoTexto(v).toLowerCase().includes(q)
    }))
  }
  for (const col of visibleColumns.value) {
    const fv = appliedColumnFilters.value[col.field]
    if (hasFilterValue(fv)) {
      const q = String(fv).toLowerCase()
      const exact = col.filter?.type === 'select'
      r = r.filter(row => {
        const v = valorDato(row, col.field)
        if (v == null) return false
        return exact ? comoTexto(v) === String(fv) : comoTexto(v).toLowerCase().includes(q)
      })
    }
  }
  return r
})

const filteredRows = computed(() => {
  const r = matchingRows.value
  const field = sortField.value
  if (!field) return r
  const sentido = sortOrder.value === 'asc' ? 1 : -1
  // La clave se calcula una vez por fila y no en cada comparación.
  return r.map(row => ({ row, clave: claveOrden(valorDato(row, field)) }))
    .sort((a, b) => sentido * compararClaves(a.clave, b.clave))
    .map(x => x.row)
})

const totalRows = computed(() => lazy.value ? totalRecords.value : filteredRows.value.length)
const totalPages = computed(() => Math.max(1, Math.ceil(totalRows.value / pageSize.value)))

const displayRows = computed(() => {
  if (lazy.value) return rows.value || []
  // Scroll infinito en cliente: ventana incremental sobre las filas filtradas (rows no se toca).
  if (infiniteScroll.value) return filteredRows.value.slice(0, infinitePage.value * pageSize.value)
  const start = (page.value - 1) * pageSize.value
  return filteredRows.value.slice(start, start + pageSize.value)
})

const pageStart = computed(() => totalRows.value ? (page.value - 1) * pageSize.value + 1 : 0)
const pageEnd = computed(() => Math.min(page.value * pageSize.value, totalRows.value))

const isAllSelected = computed(() => {
  return displayRows.value.length > 0 && displayRows.value.every(r => isSelected(r))
})

// ── Toolbar buttons ──────────────────────────────────
const buttonGroups = ref({
  toolbar: [
    new BtnConfig({ key: 'refresh', icon: 'refresh', severity: 'outline-info',
      isVisible: () => !props.config?.hideRefresh,
      onClick: () => refresh() }),
    new BtnConfig({ key: 'csv', icon: 'download', severity: 'outline-info', label: 'CSV',
      isVisible: () => !props.config?.hideCsvExport,
      onClick: () => exportCsv() }),
    new BtnConfig({ key: 'create', icon: 'plus', severity: 'success',
      isVisible: () => props.api?.create != null && hasPermission(props.permisos?.create),
      getLabel: () => elementLabels.value.create,
      onClick: () => openCrud('create') }),
    new BtnConfig({ key: 'edit', icon: 'pencil', severity: 'warning',
      isVisible: () => props.api?.edit != null && hasPermission(props.permisos?.edit),
      getLabel: () => elementLabels.value.edit,
      isDisabled: () => editEnabled.value || (selectionMode.value === 'multiple' && selectedRows.value.size > 1),
      onClick: () => openCrud('edit') }),
    new BtnConfig({ key: 'delete', icon: 'trash', severity: 'danger',
      isVisible: () => props.api?.delete != null && hasPermission(props.permisos?.delete),
      getLabel: () => elementLabels.value.delete,
      isDisabled: () => editEnabled.value,
      onClick: () => deleteRecord() }),
  ],
  rowActions: []
})

function hasPermission(permiso) {
  if (permiso === false) return false
  if (!permiso) return true
  if (!hasPermissionsCheck.value) return true
  return !!props.config.permissionsCheck(permiso)
}

const toolbarButtons = computed(() => {
  const btns = []
  for (const b of buttonGroups.value.toolbar) {
    if (b.isVisible()) btns.push(b)
  }
  if (props.config?.buttons?.toolbar) {
    for (const b of props.config.buttons.toolbar) {
      const btn = toBtnConfig(b)
      if (btn.isVisible() && hasPermission(btn.permissions)) btns.push(btn)
    }
  }
  return btns
})

// ── Config ───────────────────────────────────────────
// null desactiva la selección; undefined equivale al valor por defecto ('single').
function setSelectionMode(mode) {
  const next = mode === undefined ? 'single' : mode
  if (next === selectionMode.value) return
  const hadSelection = !!selectedRow.value || selectedRows.value.size > 0
  selectionMode.value = next
  if (hadSelection) clearSelection()
}

// Último config.pageSize aplicado: sólo un valor distinto pisa el tamaño elegido por el usuario.
let pageSizeDeConfig

function applyConfig() {
  rowsVersion.value++
  setSelectionMode(props.config?.selectionMode)
  elementLabels.value = props.config?.elementName?.gender === 'F'
    ? { create: 'Nueva', edit: 'Editar', delete: 'Borrar', article: 'una', deleted: 'eliminada' }
    : { create: 'Nuevo', edit: 'Editar', delete: 'Borrar', article: 'un', deleted: 'eliminado' }
  const tamanio = props.config?.pageSize
  if (tamanio != null && tamanio !== pageSizeDeConfig) {
    pageSizeDeConfig = tamanio
    pageSize.value = tamanio
  }
  if (props.config?.pageSizeOptions != null) pageSizeOptions.value = props.config.pageSizeOptions
  if (props.config?.scrollHeight != null) scrollHeight.value = props.config.scrollHeight
  if (props.config?.showPaginator != null) showPaginator.value = props.config.showPaginator
  if (props.config?.showFilterRow != null) showFilterRow.value = props.config.showFilterRow
  buttonGroups.value.rowActions = (props.config?.buttons?.rowActions ?? []).map(toBtnConfig)
  nextTick(() => measureActionsColumn())
}

// ── Format helpers ───────────────────────────────────
// 'YYYY-MM-DD' se interpreta como fecha local (new Date(string) la toma como UTC y corre el día).
function parseDate(data) {
  const m = typeof data === 'string' && /^(\d{4})-(\d{2})-(\d{2})$/.exec(data)
  if (!m) return new Date(data)
  const [y, mo, d] = [Number(m[1]), Number(m[2]) - 1, Number(m[3])]
  const date = new Date(2000, 0, 1)
  date.setFullYear(y, mo, d)
  return date.getMonth() === mo && date.getDate() === d ? date : new Date(NaN)
}

// Cómo se muestra una columna, según su definición.
function tipoColumna(col) {
  if (col?.form_type === 'color' || col?.form_type === 'json') return col.form_type
  if (col?.type === 'datetime') return 'datetime'
  if (col?.type === 'date' || col?.field?.endsWith('_at') || col?.field?.endsWith('At')) return 'date'
  if (col?.type === 'boolean' || col?.type === 'bool') return 'boolean'
  return 'text'
}

// Lo que no depende de la fila se resuelve una vez por columna, no en cada celda.
// html: la celda se inserta con v-html; si no, con interpolación (que ya escapa).
const columnDescriptors = computed(() => visibleColumns.value.map(col => ({
  col,
  inline: !!getInlineEditCfg(col),
  html: !props.escaparHtml || tipoColumna(col) === 'color' || !!props.config?.columnasHtml?.includes(col.field),
})))
const columnTypes = computed(() => new Map(visibleColumns.value.map(col => [col, tipoColumna(col)])))

// html=false devuelve el texto sin escapar: sólo para interpolar, nunca para v-html.
function formatCell(row, col, html) {
  const data = plainValue(row[col?.field])
  if (data == null || data === '') return '-'
  const tipo = columnTypes.value.get(col)
  const formatter = props.config?.valueFormatters?.[col?.field]
  if (tipo !== 'text' && typeof formatter === 'function') avisarFormateadorIgnorado(col.field, tipo)
  // Todo dato que llega al v-html de la celda pasa por acá.
  const contenido = (v) => {
    if (!html) return v == null ? '' : String(v)
    return props.escaparHtml ? escapar(v) : v
  }
  if (tipo === 'color') {
    // Con escape activado, lo que no sea un color hexadecimal no entra en el atributo style.
    if (props.escaparHtml && !/^[0-9a-f]{6}$/i.test(String(data))) return contenido(data)
    const bg = '#' + (data || '000000')
    const fg = invertHexColor(bg) || '#ffffff'
    return `<span class="te-color-badge" style="background:${bg};color:${fg}">${data}</span>`
  }
  if (tipo === 'json') return contenido(JSON.stringify(data))
  if (tipo === 'datetime' || tipo === 'date') {
    const date = parseDate(data)
    if (Number.isNaN(date.getTime())) {
      console.error('[TableEditor] fecha inválida:', col.field, data)
      return contenido(String(data))
    }
    return tipo === 'datetime' ? date.toLocaleString() : date.toLocaleDateString()
  }
  if (tipo === 'boolean') return data ? 'Sí' : 'No'
  if (typeof formatter !== 'function') return contenido(String(data))
  // Sólo el resultado del formateador puede ser HTML: el dato sin formatear siempre respeta la prop.
  return props.config?.columnasHtml?.includes(col.field) ? formatter(row) : contenido(formatter(row))
}

// ── Contexto de las filas ────────────────────────────
// Sube con cada carga de datos o applyConfig(): las filas se repintan aunque conserven el mismo objeto
// (p. ej. mutado fuera de la reactividad antes de reasignar `data`).
const rowsVersion = ref(0)

// Identidad estable: los getters hacen que cada fila dependa sólo de lo que lee.
const rowCtx = {
  get columns() { return columnDescriptors.value },
  get selectionMode() { return selectionMode.value },
  get rowActions() { return rowActionButtons.value },
  get hasActionsColumn() { return rowActionButtons.value.length > 0 && !useToolbarActions.value },
  get hasCardActions() { return rowActionButtons.value.length > 0 && (!useToolbarActions.value || showCardActions.value) },
  get editValue() { return inlineEditValue.value },
  set editValue(v) { inlineEditValue.value = v },
  formatCell, severityClass, onRowClick, onRowDblClick, toggleRowSelection, selectSingle,
  startInlineEdit, confirmInlineEdit, cancelInlineEdit,
}

// ── Selection ────────────────────────────────────────
function clearSelection() {
  selectedRow.value = null
  selectedRows.value = new Map()
  editEnabled.value = true
  emit('rowSelected', selectionMode.value === 'multiple' ? [] : null)
}

// Clave estable de una fila: campo de `trackBy`, `id`, `__uid` o, a falta de ellos, `trackBy` como función
// (sin índice: una clave que dependa de la posición no identifica a la fila).
function selectionKey(row) {
  const trackBy = props.config?.trackBy
  const key = (typeof trackBy === 'string' ? row?.[trackBy] : undefined) ?? row?.id ?? row?.__uid
  if (key != null) return key
  return typeof trackBy === 'function' ? trackBy(row) : undefined
}

// Igualdad de contenido entre dos versiones de una fila; las claves internas `__*` (estilos, __raw) no cuentan.
function mismosDatos(a, b, vistos = new Set()) {
  if (Object.is(a, b)) return true
  if (typeof a === 'function' && typeof b === 'function') return true
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false
  if (a instanceof Date || b instanceof Date) return a instanceof Date && b instanceof Date && Object.is(a.getTime(), b.getTime())
  if (vistos.has(a)) return true
  vistos.add(a)
  const claves = o => Object.keys(o).filter(k => !k.startsWith('__') || k === '__style')
  const ka = claves(a)
  return ka.length === claves(b).length && ka.every(k => k in b && mismosDatos(a[k], b[k], vistos))
}

// Filas seleccionadas que están a la vista: las acciones nunca operan sobre otras
// (p. ej. mientras el scroll infinito recarga y la tabla está vacía).
function visibleSelection() {
  const selected = selectionMode.value === 'multiple'
    ? [...selectedRows.value.keys()]
    : (selectedRow.value ? [selectedRow.value] : [])
  if (!selected.length) return selected
  const visible = new Set(displayRows.value)
  return selected.filter(r => visible.has(r))
}

// Tras cambiar las filas visibles (carga, página, filtro, orden): la selección se traslada a
// los objetos nuevos por su clave y se descarta lo que dejó de verse.
function reconcileSelection() {
  // Durante una carga las filas son transitorias: se concilia al terminar.
  if (lazy.value && loading.value) return
  // Página fuera de rango: el watcher de totalPages la corrige y vuelve a pasar por acá.
  if (!infiniteScroll.value && page.value > totalPages.value) return
  const selected = selectionMode.value === 'multiple'
    ? [...selectedRows.value.keys()]
    : (selectedRow.value ? [selectedRow.value] : [])
  if (!selected.length) return

  const visible = new Set(displayRows.value)
  const byKey = new Map()
  for (const r of displayRows.value) {
    const key = selectionKey(r)
    // Una clave repetida no permite saber cuál era la fila: se marca como ambigua.
    if (key != null) byKey.set(key, byKey.has(key) ? null : r)
  }
  const next = new Set()
  let dropped = false
  let updated = false
  for (const row of selected) {
    const current = visible.has(row) ? row : byKey.get(selectionKey(row))
    if (current) {
      next.add(current)
      // Objeto nuevo para la misma fila: se avisa sólo si sus datos cambiaron.
      if (current !== row && !mismosDatos(row, current)) updated = true
    } else dropped = true
  }
  const changed = dropped || next.size !== selected.length || selected.some(r => !next.has(r))
  if (!changed) return

  if (selectionMode.value === 'multiple') {
    selectedRows.value = new Map([...next].map(r => [r, true]))
  } else {
    selectedRow.value = next.values().next().value ?? null
  }
  editEnabled.value = next.size === 0
  if (dropped || updated) emit('rowSelected', selectionMode.value === 'multiple' ? [...next] : selectedRow.value)
}

function isSelected(row) {
  if (selectionMode.value === 'single') return selectedRow.value === row
  return selectedRows.value.has(row)
}

function selectSingle(row) {
  if (selectedRow.value === row) {
    selectedRow.value = null
    editEnabled.value = true
    emit('rowSelected', null)
  } else {
    selectedRow.value = row
    editEnabled.value = false
    emit('rowSelected', row)
  }
}

function toggleRowSelection(row) {
  if (selectedRows.value.has(row)) selectedRows.value.delete(row)
  else selectedRows.value.set(row, true)
  editEnabled.value = selectedRows.value.size === 0
  emit('rowSelected', [...selectedRows.value.keys()])
}

function toggleSelectAll() {
  if (isAllSelected.value) {
    selectedRows.value = new Map()
    editEnabled.value = true
    emit('rowSelected', [])
  } else {
    const m = new Map()
    for (const r of displayRows.value) m.set(r, true)
    selectedRows.value = m
    editEnabled.value = false
    emit('rowSelected', [...m.keys()])
  }
}

function onRowClick(row, event) {
  if (resizingField.value || dragField.value || selectionMode.value === null) return
  // Con editOnDoubleClick, el segundo click del doble click no vuelve a alternar la selección.
  if (props.config?.editOnDoubleClick && event?.detail > 1) return
  if (selectionMode.value === 'multiple') toggleRowSelection(row)
  else selectSingle(row)
}

function onRowDblClick(row) {
  if (resizingField.value || dragField.value) return
  emit('rowDoubleClick', row)
  if (props.config?.editOnDoubleClick && props.api?.edit && hasPermission(props.permisos?.edit)) {
    if (selectionMode.value !== null && !isSelected(row)) {
      if (selectionMode.value === 'multiple') toggleRowSelection(row)
      else selectSingle(row)
    }
    openCrud('edit', row)
  }
}

// ── Sort ─────────────────────────────────────────────
function sortIconName(field) {
  if (sortField.value !== field) return 'sort'
  return sortOrder.value === 'asc' ? 'sort-asc' : 'sort-desc'
}

function onSortClick(field) {
  if (resizingField.value || dragField.value) return
  flushInlineEdit()
  const col = visibleColumns.value.find(c => c.field === field)
  if (col?.sortable === false) return
  applyPendingFilters()
  if (sortField.value === field) {
    sortOrder.value = sortOrder.value === 'asc' ? 'desc' : 'asc'
  } else {
    sortField.value = field
    sortOrder.value = 'asc'
  }
  page.value = 1
  reloadLazy()
}

// ── Filter ───────────────────────────────────────────
function hasFilterValue(v) {
  return v !== undefined && v !== null && v !== ''
}

// El valor y la página se aplican juntos: hasta entonces se sigue viendo el resultado anterior.
function applyGlobalFilter() {
  clearTimeout(gfTimer)
  gfTimer = null
  appliedGlobalFilter.value = globalFilterValue.value
  page.value = 1
}

function applyColumnFilters() {
  clearTimeout(filterTimer)
  filterTimer = null
  appliedColumnFilters.value = { ...columnFilters.value }
  page.value = 1
}

// Antes de ordenar, paginar, recargar o exportar se aplica lo que esté esperando el debounce.
function applyPendingFilters() {
  const pending = !!(gfTimer || filterTimer)
  if (gfTimer) applyGlobalFilter()
  if (filterTimer) applyColumnFilters()
  return pending
}

function reloadLazy() {
  if (!lazy.value) return
  if (infiniteScroll.value) rows.value = []
  loadLazyData()
}

function onGlobalFilterDebounced() {
  if (gfTimer) clearTimeout(gfTimer)
  gfTimer = setTimeout(() => {
    applyGlobalFilter()
    reloadLazy()
  }, 300)
}

function onColumnFilterDebounced() {
  if (filterTimer) clearTimeout(filterTimer)
  filterTimer = setTimeout(() => {
    applyColumnFilters()
    reloadLazy()
  }, 400)
}

// Los select no se escriben: se aplican de inmediato.
function onSelectFilterChange() {
  applyColumnFilters()
  reloadLazy()
}

function onColumnsChangeDebounced() {
  if (colsTimer) clearTimeout(colsTimer)
  colsTimer = setTimeout(() => {
    colsTimer = null
    debouncedPersist()
  }, 300)
}

// Una columna oculta no filtra: se borra su valor, también si esperaba el debounce.
function quitarFiltrosDe(ocultas) {
  const conValor = ocultas.filter(f => hasFilterValue(columnFilters.value[f]) || hasFilterValue(appliedColumnFilters.value[f]))
  if (!conValor.length) return
  const estabaAplicado = conValor.some(f => hasFilterValue(appliedColumnFilters.value[f]))
  const aplicados = { ...appliedColumnFilters.value }
  for (const f of conValor) {
    // '' y no undefined: así el select vuelve a mostrar "Todos".
    columnFilters.value[f] = ''
    delete aplicados[f]
  }
  if (!estabaAplicado) return
  appliedColumnFilters.value = aplicados
  page.value = 1
  reloadLazy()
}

watch(() => {
  const visibles = new Set(selectedColumns.value.map(c => c.field))
  return availableColumns.value.map(c => c.field).filter(f => !visibles.has(f))
}, quitarFiltrosDe)

// ── Pagination ───────────────────────────────────────
function goToPage(p) {
  flushInlineEdit()
  // Con un filtro recién aplicado, la página pedida ya no corresponde: se muestra la primera.
  if (applyPendingFilters()) { reloadLazy(); return }
  page.value = Math.max(1, Math.min(p, totalPages.value))
  if (lazy.value) loadLazyData()
}

function onPageSizeChange() {
  flushInlineEdit()
  applyPendingFilters()
  page.value = 1
  if (lazy.value) loadLazyData()
}

// ── Column resize (pointer events) ───────────────────
// Ancho desde el borde derecho de la celda que arranca el redimensionado.
const RESIZE_EDGE = 11

function onResizeStart(e, field) {
  const el = e.currentTarget.closest('th, td')
  if (el) startResize(e, el, field)
}

function startResize(e, el, field) {
  if (e.button !== 0 || dragField.value) return
  // Un arrastre que no terminó (sin pointerup) no puede dejar listeners duplicados.
  if (resizingField.value) onResizeEnd()
  e.preventDefault()
  const rect = el.getBoundingClientRect()
  if (rect.right - e.clientX > RESIZE_EDGE) return
  try { el.setPointerCapture(e.pointerId) } catch (err) {
    // No es crítico: el arrastre sigue funcionando con los listeners de document.
    console.log('[TableEditor] setPointerCapture no disponible:', err)
  }
  resizingField.value = field
  resizeStartX = e.clientX
  resizeStartWidth = el.offsetWidth
  document.body.style.cursor = 'col-resize'
  document.body.classList.add('te-resizing')
  document.addEventListener('pointermove', onResizeMove)
  document.addEventListener('pointerup', onResizeEnd)
  document.addEventListener('pointercancel', onResizeEnd)
}

// Los pointermove se acumulan: el ancho se aplica una vez por cuadro.
function onResizeMove(e) {
  if (!resizingField.value) return
  resizeX = e.clientX
  if (resizeFrame === null) resizeFrame = requestAnimationFrame(applyResize)
}

function applyResize() {
  resizeFrame = null
  if (!resizingField.value || resizeStartX == null || resizeStartWidth == null) return
  const nw = Math.max(100, resizeStartWidth + (resizeX - resizeStartX))
  columnWidths.value = { ...columnWidths.value, [resizingField.value]: nw + 'px' }
}

function onResizeEnd() {
  // Lo que esperaba el próximo cuadro se aplica antes de guardar.
  if (resizeFrame !== null) {
    cancelAnimationFrame(resizeFrame)
    applyResize()
  }
  document.removeEventListener('pointermove', onResizeMove)
  document.removeEventListener('pointerup', onResizeEnd)
  document.removeEventListener('pointercancel', onResizeEnd)
  document.body.style.cursor = ''
  document.body.classList.remove('te-resizing')
  if (resizingField.value) debouncedPersist()
  resizeStartX = null
  resizeStartWidth = null
  resizingField.value = null
}

function onResizeDblClick(e, field) {
  onResizeStart(e, field)
}

// Las celdas de datos no tienen asa propia: el tbody detecta la cercanía al borde derecho.
let edgePressed = false
let edgeCell = null

// Celda de datos de `tbody` cuyo borde de redimensionado está bajo el puntero.
function edgeAt(tbody, target, clientX) {
  let td = target.closest?.('td')
  // Un formateador HTML puede traer su propia tabla.
  while (td && td.parentElement?.parentElement !== tbody) td = td.parentElement?.closest('td')
  if (!td || !td.parentElement.classList.contains('te-tr')) return null
  const first = (selectionMode.value !== null ? 1 : 0) + (rowCtx.hasActionsColumn ? 1 : 0)
  const col = visibleColumns.value[td.cellIndex - first]
  if (!col) return null
  const rect = td.getBoundingClientRect()
  const distance = rect.right - clientX
  return rect.width > 0 && distance >= 0 && distance <= RESIZE_EDGE ? { td, field: col.field } : null
}

// Listeners nativos a propósito: un @click en el tbody haría que Vue descartara el del botón recién
// renderizado que recibe el mismo evento (compara la hora del evento con la de enlace del manejador).
const vResizeEdge = {
  mounted: el => bodyListeners().forEach(([type, fn, options]) => el.addEventListener(type, fn, options)),
  unmounted: el => bodyListeners().forEach(([type, fn, options]) => el.removeEventListener(type, fn, options)),
}
function bodyListeners() {
  return [
    ['pointerdown', onBodyPointerDown, true],
    ['click', onBodyClick, true],
    ['dblclick', onBodyDblClick, true],
    ['pointermove', onBodyPointerMove, false],
    ['pointerleave', clearEdgeHover, false],
    ['touchstart', onBodyTouchStart, { passive: false }],
  ]
}

function onBodyPointerDown(e) {
  const edge = e.button === 0 ? edgeAt(e.currentTarget, e.target, e.clientX) : null
  edgePressed = !!edge
  if (!edge) return
  e.stopPropagation()
  startResize(e, edge.td, edge.field)
}

// El click que cierra un arrastre, o sobre el borde, no selecciona la fila ni pulsa lo que haya debajo.
function onBodyClick(e) {
  const pressed = edgePressed
  edgePressed = false
  // detail 0: click de teclado o por código.
  if ((pressed && e.detail > 0) || edgeAt(e.currentTarget, e.target, e.clientX)) e.stopPropagation()
}

function onBodyDblClick(e) {
  if (edgeAt(e.currentTarget, e.target, e.clientX)) e.stopPropagation()
}

// En táctil, arrastrar desde el borde redimensiona en vez de desplazar la tabla.
function onBodyTouchStart(e) {
  const t = e.touches[0]
  if (t && e.cancelable && edgeAt(e.currentTarget, e.target, t.clientX)) e.preventDefault()
}

function onBodyPointerMove(e) {
  if (resizingField.value) return
  const td = edgeAt(e.currentTarget, e.target, e.clientX)?.td ?? null
  if (td === edgeCell) return
  clearEdgeHover()
  td?.classList.add('te-td-resize-edge')
  edgeCell = td
}

function clearEdgeHover() {
  edgeCell?.classList.remove('te-td-resize-edge')
  edgeCell = null
}

// ── Column reorder (drag & drop) ─────────────────────
function onDragStart(e, field) {
  if (resizingField.value) { e.preventDefault(); return }
  dragField.value = field
  dragOverField.value = null
  dropSide.value = null
  if (e.dataTransfer) {
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', field)
  }
}

function onDragEnter(e, field) {
  if (dragField.value === field || (e.relatedTarget && e.currentTarget.contains(e.relatedTarget))) return
  dragOverField.value = field
}

function onDragOver(e, field) {
  if (dragField.value === field) return
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'move'
  const rect = e.currentTarget.getBoundingClientRect()
  dropSide.value = e.clientX < rect.left + rect.width / 2 ? 'left' : 'right'
}

function onDragLeave(e, field) {
  if (e.currentTarget.contains(e.relatedTarget)) return
  if (dragOverField.value === field) { dragOverField.value = null; dropSide.value = null }
}

function onDrop(e, field) {
  if (!dragField.value || dragField.value === field) { onDragEnd(); return }
  const order = [...fullOrder.value]
  const from = order.indexOf(dragField.value)
  const to = order.indexOf(field)
  if (from < 0 || to < 0) { onDragEnd(); return }
  const [m] = order.splice(from, 1)
  const at = from < to
    ? (dropSide.value === 'right' ? to : to - 1)
    : (dropSide.value === 'left' ? to : to + 1)
  order.splice(Math.max(0, Math.min(order.length, at)), 0, m)
  columnOrder.value = order
  debouncedPersist()
  onDragEnd()
}

function onDragEnd() {
  dragField.value = null
  dragOverField.value = null
  dropSide.value = null
}

// ── Inline editing ───────────────────────────────────
function getInlineEditCfg(col) {
  return inlineEditFields.value[col?.field] || null
}

function isEditingCell(row, col) {
  if (!editingCell.value) return false
  return editingCell.value.row === row && editingCell.value.field === col.field
}

function startInlineEdit(event, row, col) {
  if (!getInlineEditCfg(col)) return
  event?.stopPropagation?.()
  let val = row.__raw?.[col.field] ?? plainValue(row[col.field]) ?? ''
  // En campos numéricos el decimal se edita con coma: así "1.234" escrito por el usuario son miles
  // y un valor como 1.234 (decimal) no se confunde con ellos.
  const type = getInlineEditCfg(col).type
  // Un texto "12.500" sin símbolo ni coma se toma como decimal crudo de la api.
  if ((type === 'number' || type === 'currency') && /^-?\d+(\.\d+)?$/.test(String(val))) {
    val = String(val).replace('.', ',')
  }
  // Enteros que llegan como "5.00": se quitan los ceros decimales ("5.000" son miles y queda igual).
  if (type === 'integer' && /^-?\d+\.0+$/.test(String(val)) && !/^-?[1-9]\d{0,2}(\.000)+$/.test(String(val))) {
    val = String(val).replace(/\.0+$/, '')
  }
  inlineInitialText = String(val)
  clearInlineError()
  editingCell.value = { row, field: col.field }
  inlineEditValue.value = val
  nextTick(() => {
    const el = editorEl()
    if (el) { el.focus(); el.select() }
  })
}

// Hay a lo sumo un editor abierto, dentro de alguna fila.
function editorEl() {
  return scrollWrapRef.value?.querySelector('.te-editing-input') ?? null
}

// Identificador con el que se guarda o borra una fila: `id` o, si no lo tiene, el campo de `trackBy`.
function claveFila(row) {
  const trackBy = props.config?.trackBy
  const candidatos = [row?.id, typeof trackBy === 'string' ? row?.[trackBy] : undefined]
  const clave = candidatos.map(plainValue).find(v => v !== undefined && v !== null && v !== '')
  return clave === undefined ? null : clave
}

function confirmInlineEdit(row, col) {
  if (restaurandoEditor || !isEditingCell(row, col)) return
  const cfg = getInlineEditCfg(col)
  // Sin cambios no se reinterpreta el texto, ni se reformatea ni se guarda.
  if (!cfg || String(inlineEditValue.value) === inlineInitialText) { cancelInlineEdit(); return }
  let val = inlineEditValue.value
  const parse = { currency: parsearMoneda, integer: parsearEntero, number: parsearNumero }[cfg.type]
  if (parse) {
    val = parse(val)
    if (Number.isNaN(val)) { rejectInlineEdit(row, col, 'no es un número válido'); return }
    if (cfg.min !== undefined && val < cfg.min) { rejectInlineEdit(row, col, `el mínimo es ${cfg.min}`); return }
  }
  const field = col.field
  // Se calcula antes de modificar la fila: la columna editada puede ser la propia clave.
  const id = claveFila(row)
  if (inlineEditingConfig.value?.api && id === null) {
    rejectInlineEdit(row, col, 'no se puede guardar porque la fila no tiene identificador')
    return
  }
  const previous = {
    display: row[field],
    hadRaw: !!row.__raw && field in row.__raw,
    raw: row.__raw?.[field],
  }
  if (val === (previous.hadRaw ? previous.raw : plainValue(previous.display))) { cancelInlineEdit(); return }
  const formatted = cfg.format ? cfg.format(val) : val
  const wrapped = previous.display != null && typeof previous.display === 'object' && '__style' in previous.display
  row[field] = wrapped ? { ...previous.display, value: formatted } : formatted
  if (!row.__raw) row.__raw = {}
  row.__raw[field] = val
  if (cfg.afterEdit) cfg.afterEdit(row, field, val)
  cancelInlineEdit()
  debouncedInlineSave(row, id, field, val, previous)
}

// Valor no aceptado: no se guarda, la celda conserva el anterior y se avisa.
function rejectInlineEdit(row, col, reason) {
  const text = String(inlineEditValue.value)
  const message = `${col.headerName || col.field}: "${text}" ${reason}. No se guardó.`
  console.warn('[TableEditor] edición rechazada:', message)
  cancelInlineEdit()
  showInlineError(message)
  emit('inlineEditRejected', { row, field: col.field, text, reason })
}

function clearInlineError() {
  clearTimeout(inlineErrorTimer)
  inlineErrorTimer = null
  inlineError.value = ''
}

// Cierra el editor; la fila no se modifica hasta confirmar.
function cancelInlineEdit() {
  editingCell.value = null
  inlineEditValue.value = ''
}

function debouncedInlineSave(row, id, field, value, previous) {
  const cfg = inlineEditingConfig.value
  if (!cfg?.api) return
  if (pendingInlineSave && pendingInlineSave.row === row && pendingInlineSave.field === field) {
    // Misma celda todavía sin enviar: se reemplaza, conservando el valor previo para el rollback.
    previous = pendingInlineSave.previous
    id = pendingInlineSave.data.id
    clearTimeout(inlineSaveTimer)
    pendingInlineSave = null
  } else {
    sendPendingInlineSave()
  }
  const job = { row, field, previous, api: cfg.api, onSave: cfg.onSave, data: { id, field, value } }
  const jobs = lastInlineJobs.get(row) || {}
  jobs[field] = job
  lastInlineJobs.set(row, jobs)
  pendingInlineSave = job
  inlineSaveTimer = setTimeout(sendPendingInlineSave, cfg.debounce_ms ?? 1000)
}

// Envía ya el guardado pendiente. Se quita de la cola antes de llamar a la api para no reenviarlo.
function sendPendingInlineSave() {
  clearTimeout(inlineSaveTimer)
  inlineSaveTimer = null
  const job = pendingInlineSave
  if (!job) return
  pendingInlineSave = null
  runInlineSave(job)
}

async function runInlineSave(job) {
  try {
    const res = await job.api(job.data)
    if (isFailedResponse(res)) {
      console.error('[TableEditor] inline save failed:', res)
      rollbackInlineSave(job)
      reportSaveError(job, { response: res })
      return
    }
  } catch (err) {
    console.error('[TableEditor] inline save error:', err)
    rollbackInlineSave(job)
    reportSaveError(job, { error: err })
    return
  }
  try {
    job.onSave?.()
  } catch (err) {
    // El guardado fue correcto: no se informa como fallo de guardado.
    console.error('[TableEditor] inline onSave error:', err)
    rollbackInlineSave(job)
  }
}

function reportSaveError(job, detail) {
  if (desmontado) return
  const { row, field, data: { value } } = job
  const titulo = columnDefs.value.find(c => c.field === field)?.headerName ?? field
  const message = `${titulo}: no se pudo guardar el cambio.`
  showInlineError(message)
  emit('error', { type: 'save', message, row, field, value, ...detail })
}

function showInlineError(message) {
  clearInlineError()
  inlineError.value = message
  inlineErrorTimer = setTimeout(clearInlineError, 6000)
}

function rollbackInlineSave(job) {
  const { row, field, previous } = job
  const latest = lastInlineJobs.get(row)?.[field]
  if (latest !== job) {
    // Hay una edición más nueva: si también falla, debe volver al último valor bueno.
    if (latest) latest.previous = previous
    return
  }
  row[field] = previous.display
  if (previous.hadRaw) row.__raw[field] = previous.raw
  else if (row.__raw) delete row.__raw[field]
}

function flushInlineEdit() {
  cancelInlineEdit()
  sendPendingInlineSave()
}

// Tras reemplazar las filas, el editor abierto pasa a la fila equivalente conservando lo escrito.
function reconcileEditor() {
  const cell = editingCell.value
  if (!cell) return
  let row = displayRows.value.includes(cell.row) ? cell.row : null
  const key = selectionKey(cell.row)
  if (!row && key != null) {
    const iguales = displayRows.value.filter(r => selectionKey(r) === key)
    if (iguales.length === 1) row = iguales[0]
  }
  if (!row || !visibleColumns.value.some(c => c.field === cell.field)) {
    console.log('[TableEditor] edición descartada: la fila o la columna ya no están a la vista:', cell.field, key)
    cancelInlineEdit()
    return
  }
  restaurandoEditor = true
  editingCell.value = { row, field: cell.field }
  nextTick(() => {
    restaurandoEditor = false
    // Al mover la fila en el DOM el navegador quita el foco.
    // Con scroll virtual el editor puede estar fuera de vista: recuperar el foco no debe mover el scroll.
    editorEl()?.focus(virtualActive.value ? { preventScroll: true } : undefined)
  })
}

// ── CRUD ─────────────────────────────────────────────
function crudPayload(action, row) {
  const extra = props.config?.extraFields?.[action] ?? []
  const isEdit = action === 'edit'
  const visibles = visibleSelection()
  const selected = selectionMode.value === 'multiple' || visibles.length ? visibles : [null]
  return {
    action,
    title: `${elementLabels.value[action]} ${props.config?.elementName?.singular || ''}`.trim(),
    campos: [...columnDefs.value, ...extra],
    modelo: isEdit ? (row ?? (selected.length === 1 ? selected[0] : null)) : {},
    onSubmit: props.api?.[action],
    guardado: () => refresh(),
    selectedRows: selected,
  }
}

function openCrud(action, row) {
  if (!props.api?.[action]) return
  // Sin fila que editar (p. ej. la selección no está a la vista durante una recarga) no se pide la edición.
  if (action === 'edit' && !row && !visibleSelection().length) {
    console.log('[TableEditor] edición ignorada: no hay una fila seleccionada a la vista')
    return
  }
  const hook = props.config?.crud?.openModal
  if (typeof hook === 'function') {
    hook(crudPayload(action, row))
    return
  }
  emit(action + 'Request', crudPayload(action, row))
}

async function deleteRecord() {
  const targets = visibleSelection()
  // Hay selección pero ninguna de sus filas se ve (recarga en curso): no se borra nada.
  if (!targets.length && (selectedRow.value || selectedRows.value.size)) {
    console.log('[TableEditor] borrado ignorado: la selección no está visible')
    return
  }
  const claves = targets.map(claveFila)
  deleteError.value = ''
  if (claves.includes(null)) {
    reportDeleteError('No se puede borrar: hay filas seleccionadas sin identificador.', { ids: [], rows: targets })
    return
  }
  const ids = [...new Set(claves)]
  if (!ids.length) {
    emit('deleteRequest', { ids: [], action: 'delete' })
    return
  }
  const confirmFn = props.config?.crud?.confirmDelete
  if (typeof confirmFn === 'function') {
    // Dentro de la promesa: un error síncrono se informa igual que un rechazo.
    new Promise(resolve => resolve(confirmFn(ids))).then(ok => {
      if (ok) executeDelete(ids)
    }).catch(err => reportDeleteError('No se pudo confirmar el borrado.', { ids, error: err }))
  } else {
    emit('deleteRequest', { ids, action: 'delete' })
  }
}

async function executeDelete(ids) {
  if (!props.api?.delete || !ids.length) return
  const failures = []
  for (const id of ids) {
    try {
      const res = await props.api.delete({ id })
      if (isFailedResponse(res)) failures.push({ id, response: res })
    } catch (err) {
      failures.push({ id, error: err })
    }
  }
  if (failures.length) {
    reportDeleteError(`No se pudieron borrar ${failures.length} de ${ids.length} registro(s).`,
      { ids: failures.map(f => f.id), failures })
  }
  refresh()
}

// ── Errores ──────────────────────────────────────────
function reportDeleteError(message, detail) {
  console.error('[TableEditor] delete error:', message, detail)
  deleteError.value = message
  emit('error', { type: 'delete', message, ...detail })
}

// type: 'load' | 'load-more' | 'csv'. detail: { response } o { error }.
function reportLoadError(type, detail) {
  const message = type === 'csv' ? 'No se pudieron obtener los datos para exportar.' : 'No se pudieron cargar los datos.'
  console.error(`[TableEditor] ${type} failed:`, detail.response ?? detail.error)
  if (type === 'csv') csvError.value = message
  else loadError.value = message
  emit('error', { type, message, ...detail })
}

// ── CSV Export ───────────────────────────────────────
function isFailedResponse(res) {
  return res != null && (res.status === false || res.stat === false)
}

async function exportCsv() {
  csvError.value = ''
  const fetchAll = !!(lazy.value && props.config?.csvFetchAll && props.api?.list)
  // En lazy sin csvFetchAll se exporta lo que está en pantalla: recargar ahora dejaría el archivo vacío.
  if ((!lazy.value || fetchAll) && applyPendingFilters()) reloadLazy()
  if (fetchAll) {
    try {
      const { filas, fields_def } = await pedirTodo()
      downloadCsv(transformRows(filas, fields_def))
    } catch (err) {
      reportLoadError('csv', err.response ? { response: err.response } : { error: err })
    }
    return
  }
  downloadCsv((lazy.value ? rows.value : filteredRows.value) || [])
}

// Todas las filas del listado. El total de la carga anterior puede no valer para los filtros actuales
// y el servidor puede limitar el tamaño de página: si faltan filas se vuelve a pedir y, si no se
// completan, se lanza un error (nunca se exporta incompleto).
async function pedirTodo() {
  const params = listParams({ page: 1 })
  const claveTamanio = legacyLazy.value ? 'rows' : 'pageSize'
  let total = 0
  let fields_def
  const pedir = async (page, tamanio) => {
    const res = await props.api.list({ ...params, page, [claveTamanio]: tamanio })
    if (isFailedResponse(res)) throw Object.assign(new Error('respuesta fallida'), { response: res })
    if (page === 1) {
      total = res?.data?.totalRecords || res?.data?.total || 0
      fields_def = res?.data?.fields_def
    }
    return res?.data?.rows || []
  }
  const tamanio = Math.max(totalRecords.value || 0, pageSize.value)
  let filas = await pedir(1, tamanio)
  if (total > filas.length && total > tamanio) filas = await pedir(1, total)
  const porPagina = filas.length
  for (let pagina = 2; porPagina > 0 && filas.length < total; pagina++) {
    const mas = await pedir(pagina, porPagina)
    if (!mas.length) break
    filas = filas.concat(mas)
  }
  if (filas.length < total) throw new Error(`exportación incompleta: ${filas.length} de ${total} filas`)
  return { filas, fields_def }
}

function downloadCsv(data) {
  if (!data.length) return
  const cols = visibleColumns.value
  let csv = cols.map(c => csvEscape(c.headerName)).join(',') + '\n'
  for (const r of data) {
    csv += cols.map(c => {
      const v = valorDato(r, c.field)
      return csvEscape(v != null ? comoTexto(v) : '')
    }).join(',') + '\n'
  }
  const url = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = 'datos.csv'
  a.click()
  // Se libera después de que el navegador haya iniciado la descarga.
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function csvEscape(v) {
  v = String(v).replace(/"/g, '""')
  return /[,"\r\n]/.test(v) ? '"' + v + '"' : v
}

// ── Helpers de UI ────────────────────────────────────
function severityClass(sev) {
  let s = String(sev || 'primary')
  if (s.startsWith('te-btn-')) return s
  if (s.startsWith('btn-')) s = s.slice(4)
  return 'te-btn-' + s
}

function onGlobalClick(e) {
  if (colsDropdownRef.value && !colsDropdownRef.value.contains(e.target)) {
    colsDropdownOpen.value = false
  }
}

// ── Data loading ─────────────────────────────────────
function refresh() {
  flushInlineEdit()
  applyPendingFilters()
  selectedRow.value = null
  selectedRows.value = new Map()
  editEnabled.value = true
  infinitePage.value = 1
  if (infiniteScroll.value && lazy.value) rows.value = []
  loadData()
}

function listParams(opts = {}) {
  const currentPage = opts.page ?? (infiniteScroll.value ? infinitePage.value : page.value)
  const p = {
    page: currentPage,
    [legacyLazy.value ? 'rows' : 'pageSize']: pageSize.value,
    sortField: sortField.value || '',
    sortOrder: sortOrder.value,
    [legacyLazy.value ? 'globalSearch' : 'search']: appliedGlobalFilter.value || '',
  }
  const cf = {}
  for (const k of Object.keys(appliedColumnFilters.value)) {
    const value = appliedColumnFilters.value[k]
    if (hasFilterValue(value)) {
      cf[k] = legacyLazy.value ? { value, matchMode: 'contains' } : value
    }
  }
  if (Object.keys(cf).length) p.filters = JSON.stringify(cf)
  return p
}

// Página y tamaño de las filas que están a la vista (paginador).
let paginaCargada = null

// Si la carga vigente falla, el paginador vuelve a describir lo que se ve. No dispara otro pedido.
function restaurarPagina() {
  if (infiniteScroll.value || !paginaCargada) return
  page.value = paginaCargada.page
  pageSize.value = paginaCargada.pageSize
}

async function loadLazyData() {
  // El editor abierto no se cierra: processData lo reubica si la fila sigue estando.
  sendPendingInlineSave()
  loadError.value = ''
  const seq = ++lazySeq
  lazyAbort?.abort()
  lazyAbort = new AbortController()
  // Cualquier "cargar más" en vuelo queda obsoleto.
  isLoadingMore.value = false
  // Sólo una carga correcta habilita las páginas siguientes.
  if (infiniteScroll.value) { infinitePage.value = 1; hasMorePages.value = false }
  loading.value = true
  const pedida = { page: page.value, pageSize: pageSize.value }
  try {
    const res = await props.api.list(listParams(), lazyAbort.signal)
    if (seq !== lazySeq) return
    if (isFailedResponse(res)) {
      restaurarPagina()
      reportLoadError('load', { response: res })
      return
    }
    if (preferenciasPendientes) {
      await preferenciasPendientes
      if (seq !== lazySeq) return
    }
    paginaCargada = pedida
    totalRecords.value = res?.data?.totalRecords || res?.data?.total || 0
    processData(res?.data)
    hasMorePages.value = rows.value.length < totalRecords.value
    rearmInfiniteScroll()
  } catch (err) {
    if (seq !== lazySeq) {
      console.log('[TableEditor] carga obsoleta cancelada o fallida:', err)
      return
    }
    restaurarPagina()
    reportLoadError('load', { error: err })
  } finally {
    if (seq === lazySeq) {
      loading.value = false
      reconcileSelection()
    }
  }
}

// Deja obsoletas las cargas en vuelo y cancela las lazy. Sus `finally` ya no apagan los indicadores.
function nuevaGeneracion() {
  lazyAbort?.abort()
  lazyAbort = null
  loading.value = false
  isLoadingMore.value = false
  return ++lazySeq
}

// `montaje`: en lazy con api.list, la prop `data` es sólo la primera carga; después manda el servidor.
async function loadData(dataOverride, { montaje = false } = {}) {
  const soloServidor = !montaje && lazy.value && !!props.api?.list
  const src = dataOverride || (soloServidor ? null : props.data)
  if (src != null) {
    if (src.rows === undefined) reportarDataSinFilas()
    // Una carga cancelada o fallida no puede dejar deshabilitadas las páginas siguientes.
    const recuperarScroll = loading.value || !!loadError.value
    const seq = nuevaGeneracion()
    if (preferenciasPendientes) await preferenciasPendientes
    if (desmontado) return
    if (seq === lazySeq) {
      loadError.value = ''
      processData(src)
      if (lazy.value) paginaCargada = { page: page.value, pageSize: pageSize.value }
      const total = src.totalRecords ?? src.total
      if (lazy.value && total != null) {
        totalRecords.value = total
        hasMorePages.value = rows.value.length < total
      } else if (recuperarScroll) hasMorePages.value = true
    }
    // Datos pasados por argumento = actualización en vivo: la selección se concilia al cambiar las filas.
    if (!dataOverride) clearSelection()
    return
  }
  if (props.api?.list && lazy.value) {
    // Se notifica antes de pedir: una respuesta lenta no puede borrar una selección posterior.
    clearSelection()
    return loadLazyData()
  }
  // Antes de pedir: no borra una selección hecha mientras llega la respuesta.
  clearSelection()
  if (!props.api?.list) return
  const seq = nuevaGeneracion()
  loading.value = true
  loadError.value = ''
  try {
    const res = await props.api.list()
    if (seq !== lazySeq) return
    if (isFailedResponse(res)) {
      reportLoadError('load', { response: res })
      return
    }
    if (preferenciasPendientes) {
      await preferenciasPendientes
      if (seq !== lazySeq) return
    }
    processData(res?.data)
  } catch (err) {
    if (seq !== lazySeq) {
      console.log('[TableEditor] carga obsoleta fallida:', err)
      return
    }
    reportLoadError('load', { error: err })
  } finally {
    if (seq === lazySeq) loading.value = false
  }
}

function transformRows(rowsArr, fields_def) {
  if (dataPipeline.value) {
    return dataPipeline.value.processRows?.(rowsArr, fields_def) || rowsArr
  }
  if (stylingCfg.value) return rowsArr.map(r => applyRowStyling(r, stylingCfg.value))
  return rowsArr
}

function processData(data) {
  if (!data) { isLoaded.value = true; emit('loaded', true); return }
  let fields_def = data.fields_def
  const rowsArr = transformRows(data.rows || [], fields_def)
  if (dataPipeline.value?.processFields) {
    fields_def = dataPipeline.value.processFields(fields_def, rowsArr[0], rowsArr) ?? fields_def
  }
  rows.value = rowsArr
  rowsVersion.value++
  // Se conserva para aplicar el pipeline a las páginas siguientes del scroll infinito.
  lastFieldsDef = data.fields_def
  sendPendingInlineSave()
  if (fields_def) applyColumns(fields_def)
  reconcileEditor()
  isLoaded.value = true
  emit('loaded', true)
}

function firmaDefiniciones(fields_def) {
  return JSON.stringify([fields_def, props.config?.extraFields?.list, props.config?.columnFilterDefs])
}

// Con campos nuevos se releen las preferencias (si no hay, los campos que siguen conservan su estado); si sólo cambia una definición (título, filtro, etc.)
// se reconstruyen las columnas conservando el estado de la sesión.
function applyColumns(fields_def) {
  const firma = JSON.stringify(fields_def.map(f => f?.field))
  const definiciones = firmaDefiniciones(fields_def)
  const mismosCampos = firma === firmaColumnas.value
  if (mismosCampos && definiciones === firmaDefs) return
  firmaColumnas.value = firma
  firmaDefs = definiciones
  lastColumnsSource = fields_def
  const visibles = new Set(selectedColumns.value.map(c => c.field))
  const ocultas = new Set(availableColumns.value.map(c => c.field).filter(f => !visibles.has(f)))
  // Copias: agregar css o filtro no debe modificar los objetos del consumidor.
  const cdefs = [...fields_def, ...(props.config?.extraFields?.list ?? [])].map(f => ({ ...f }))
  if (stylingCfg.value) applyFieldDefCss(cdefs, stylingCfg.value)
  const filterDefs = props.config?.columnFilterDefs
  if (filterDefs) {
    for (const c of cdefs) {
      if (filterDefs[c.field]) c.filter = { type: 'text', ...filterDefs[c.field] }
    }
  }
  // Campos de datos para alta y edición: sin las columnas de extraFields.list.
  columnDefs.value = cdefs.slice(0, fields_def.length)
  // Valores por defecto: lo que declare cada columna tiene prioridad. Antes del pipeline, que completa propiedades.
  const dcp = props.config?.defaultColumnProps
  let cols = dcp ? cdefs.map(c => ({ ...dcp, ...c })) : cdefs
  if (dataPipeline.value?.processColumns) cols = dataPipeline.value.processColumns(cols)
  // Ambas listas comparten los mismos objetos: de eso dependen los checkboxes del selector.
  availableColumns.value = [...cols]
  const conservadas = availableColumns.value.filter(c => !ocultas.has(c.field))
  selectedColumns.value = conservadas.length ? conservadas : [...availableColumns.value]
  if (mismosCampos) return
  loadPersistedConfig().then(saved => {
    // Sin preferencias guardadas vale el estado de la sesión (ocultas, orden y anchos).
    if (!saved) return
    selectedColumns.value = [...availableColumns.value]
    if (saved.columnWidths) {
      for (const [f, w] of Object.entries(saved.columnWidths)) {
        // Versiones anteriores guardaban '15rem' para todas las columnas: si hay ancho por defecto, ese valor no es una elección del usuario.
        if (w === '15rem' && props.config?.defaultColumnWidths?.[f]) continue
        columnWidths.value[f] = w
      }
    }
    columnOrder.value = ordenGuardado(saved)
    if (Array.isArray(saved?.hiddenFields) && saved.hiddenFields.length) {
      const guardadas = new Set(saved.hiddenFields)
      const restantes = selectedColumns.value.filter(c => !guardadas.has(c.field))
      if (restantes.length) selectedColumns.value = restantes
    }
  })
}

// ── Infinite scroll ──────────────────────────────────
function hasMoreInfinite() {
  return lazy.value ? hasMorePages.value : infinitePage.value * pageSize.value < filteredRows.value.length
}

function setupInfiniteScroll() {
  if (!infiniteScroll.value) return
  if (!scrollWrapRef.value || !sentinelRef.value) return
  infiniteObserver?.disconnect()
  // root: viewport, que también recorta por el contenedor con scroll. Así funciona tanto si
  // scrollea la tabla como si lo hace la página (scrollMargin anticipa la carga donde se soporta).
  infiniteObserver = new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting && !loading.value && !isLoadingMore.value && hasMoreInfinite()) {
      loadMoreInfinite()
    }
  }, { rootMargin: '0px 0px 200px 0px', scrollMargin: '0px 0px 200px 0px', threshold: 0 })
  infiniteObserver.observe(sentinelRef.value)
}

// Activado o desactivado después del montaje (post: el sentinel ya está en el DOM o ya se quitó).
watch(infiniteScroll, (activo) => {
  if (!activo) {
    infiniteObserver?.disconnect()
    infiniteObserver = null
    return
  }
  // En lazy, lo que se ve es la página actual: las siguientes continúan desde ahí.
  if (lazy.value) infinitePage.value = page.value
  setupInfiniteScroll()
}, { flush: 'post' })

// El observer solo avisa cuando cambia la visibilidad: si tras cargar el sentinel sigue
// a la vista, hay que volver a observarlo para que no se estanque.
function rearmInfiniteScroll() {
  nextTick(() => {
    if (!infiniteObserver || !sentinelRef.value) return
    infiniteObserver.unobserve(sentinelRef.value)
    infiniteObserver.observe(sentinelRef.value)
  })
}

async function loadMoreInfinite() {
  if (!lazy.value) {
    infinitePage.value++
    rearmInfiniteScroll()
    return
  }
  const seq = lazySeq
  // Con data inicial todavía no hubo ninguna carga lazy que creara el controlador.
  lazyAbort ??= new AbortController()
  const nextPage = infinitePage.value + 1
  isLoadingMore.value = true
  try {
    const res = await props.api.list(listParams({ page: nextPage }), lazyAbort.signal)
    if (seq !== lazySeq) return
    if (isFailedResponse(res)) {
      // Sin reintento automático: se reintenta al volver a scrollear.
      reportLoadError('load-more', { response: res })
      return
    }
    loadError.value = ''
    infinitePage.value = nextPage
    const newRows = transformRows(res?.data?.rows || [], res?.data?.fields_def ?? lastFieldsDef)
    if (newRows.length) rows.value = [...rows.value, ...newRows]
    totalRecords.value = res?.data?.totalRecords || res?.data?.total || 0
    hasMorePages.value = newRows.length > 0 && rows.value.length < totalRecords.value
    rearmInfiniteScroll()
  } catch (err) {
    if (seq !== lazySeq) {
      console.log('[TableEditor] load more obsoleto cancelado o fallido:', err)
      return
    }
    // Sin reintento automático: se reintenta al volver a scrollear.
    reportLoadError('load-more', { error: err })
  } finally {
    if (seq === lazySeq) isLoadingMore.value = false
  }
}

// ── Track helpers ────────────────────────────────────
// `config.trackBy` permite estabilizar las row keys cuando los datos se
// actualizan en vivo (nuevos objetos por recarga): acepta el nombre de un
// campo (ej. 'pid') o una función (row, index) => key. Sin trackBy se usa
// `row.id`, luego `row.__uid` y por último el índice (comportamiento previo).
function trackByRow(row, index) {
  const trackBy = props.config?.trackBy
  if (trackBy) {
    if (typeof trackBy === 'function') {
      const key = trackBy(row, index)
      if (key != null) return key
    } else if (row?.[trackBy] != null) {
      return row[trackBy]
    }
  }
  return row?.id ?? row?.__uid ?? index
}

// ── Watchers ─────────────────────────────────────────
function reportarDataSinFilas() {
  console.error('[TableEditor] la prop data debe ser un objeto { rows, fields_def }: no trae rows.')
}

watch(() => props.data, (nd) => {
  if (nd == null) return
  if (nd.rows !== undefined) loadData(nd)
  else reportarDataSinFilas()
})

watch(displayRows, () => {
  reconcileSelection()
  measureActionsColumn()
})

// Las opciones de filtro pueden llegar después de los datos (p. ej. cargadas por el consumidor).
watch(() => JSON.stringify(props.config?.columnFilterDefs), () => {
  if (lastColumnsSource) applyColumns(lastColumnsSource)
})

// Se observan los valores, no el objeto config (suele ser un computed que se regenera).
watch(() => props.config?.selectionMode, (mode) => setSelectionMode(mode))

watch(() => props.config?.buttons?.rowActions, (actions) => {
  buttonGroups.value.rowActions = (actions ?? []).map(toBtnConfig)
  measureActionsColumn()
}, { deep: true })

// Scroll infinito en cliente: al cambiar búsqueda, filtros u orden vuelve al principio.
watch([appliedGlobalFilter, appliedColumnFilters, sortField, sortOrder], () => {
  if (lazy.value || !infiniteScroll.value) return
  infinitePage.value = 1
  if (scrollWrapRef.value) scrollWrapRef.value.scrollTop = 0
  rearmInfiniteScroll()
}, { deep: true })

watch(() => rows.value, () => {
  if (!lazy.value && infiniteScroll.value) rearmInfiniteScroll()
})

// Si los datos se reducen, la página actual no puede quedar fuera de rango.
watch(totalPages, (total) => {
  if (infiniteScroll.value || page.value <= total) return
  page.value = total
  if (lazy.value) loadLazyData()
})

watch([mobileListOption, mobileBreakpoint], () => setupMobileQuery())

// ── Medición columna de acciones ─────────────────────
// Botones ya medidos. isVisible, isDisabled y getLabel no reciben la fila: todas las filas
// tienen los mismos, así que alcanza con medir la primera y repetir sólo si cambian.
let medido = null

function measureActionsColumn() {
  if (!rowActionButtons.value.length || useToolbarActions.value) return
  nextTick(() => {
    const wrap = scrollWrapRef.value
    if (!wrap) return
    const el = wrap.querySelector('.te-actions-wrap')
    if (!el || el.innerHTML === medido) return
    const width = el.scrollWidth
    // 0: la tabla está oculta; se vuelve a intentar en el próximo cambio de filas.
    if (width > 0) {
      medido = el.innerHTML
      actionColWidth.value = Math.max(56, width + 24) + 'px'
    }
  })
}

// ── Scroll virtual (config.virtualScroll, apagado por defecto) ──
// true o { rowHeight, overscan }. Las tarjetas móviles no se virtualizan: su alto es variable.
const virtualActive = computed(() => !!props.config?.virtualScroll && !useMobileList.value)
const configuredRowHeight = computed(() => {
  const h = Number(props.config?.virtualScroll?.rowHeight)
  return h > 0 ? h : 0
})
const overscan = computed(() => {
  const n = props.config?.virtualScroll?.overscan
  return Number.isInteger(n) && n >= 0 ? n : 10
})
// Alto natural de la primera fila (sin rowHeight configurado) y alto real ya aplicado.
const naturalRowHeight = ref(0)
const measuredRowHeight = ref(0)
// El alto que se impone a las filas; 0 mientras no se haya medido.
const targetRowHeight = computed(() => configuredRowHeight.value || naturalRowHeight.value)
// El alto con el que se calculan la ventana y los espaciadores.
const rowHeight = computed(() => measuredRowHeight.value || targetRowHeight.value || 40)
const windowStart = ref(0)
const windowSize = ref(30)

// Filas de la ventana más la fila en edición, que nunca se desmonta (perdería el editor y el
// blur confirmaría), con espaciadores en los huecos. Las claves de los espaciadores dependen de la
// fila que sigue: así las filas que permanecen nunca cambian de orden relativo.
const virtualItems = computed(() => {
  if (!virtualActive.value) return []
  const all = displayRows.value
  const n = all.length
  const start = Math.max(0, Math.min(windowStart.value, n - windowSize.value))
  const end = Math.min(n, start + windowSize.value)
  const indices = []
  for (let i = start; i < end; i++) indices.push(i)
  const editing = editingCell.value ? all.indexOf(editingCell.value.row) : -1
  if (editing >= 0 && editing < start) indices.unshift(editing)
  else if (editing >= end) indices.push(editing)

  const items = []
  let elements = 0
  let next = 0
  const spacer = (key, rows) => {
    items.push({ key, height: rows * rowHeight.value })
    elements++
  }
  for (const i of indices) {
    if (i > next) {
      spacer(`te-spacer-${i}`, i - next)
      // Una fila oculta mantiene la paridad de nth-child (rayado) de la tabla completa.
      if (elements % 2 !== i % 2) {
        items.push({ key: `te-parity-${i}`, parity: true })
        elements++
      }
    }
    items.push({ key: trackByRow(all[i], i), row: all[i] })
    elements++
    next = i + 1
  }
  if (n > next) spacer('te-spacer-end', n - next)
  return items
})

function updateWindow() {
  if (!virtualActive.value) return
  const wrap = scrollWrapRef.value
  // Sin alto (tabla oculta) se conserva la ventana: el ResizeObserver avisa al mostrarse.
  if (!wrap?.clientHeight) return
  const h = rowHeight.value
  const size = Math.ceil(wrap.clientHeight / h) + 2 * overscan.value + 1
  const first = Math.floor(wrap.scrollTop / h) - overscan.value
  windowStart.value = Math.max(0, Math.min(first, displayRows.value.length - size))
  windowSize.value = size
}

function renderedRows() {
  return [...(scrollWrapRef.value?.querySelectorAll(':scope > .te-table > tbody > tr.te-tr') ?? [])]
    .filter(tr => !tr.querySelector('.te-editing-input'))
}

const warned = new Set()
function warnOnce(key, message, nivel = 'warn') {
  if (warned.has(key)) return
  warned.add(key)
  console[nivel]('[TableEditor] ' + message)
}

// console.log y no warn: hay consumidores que definen formateadores para todos los campos.
function avisarFormateadorIgnorado(field, tipo) {
  warnOnce('formatter:' + field, `valueFormatters.${field} se ignora: la columna es de tipo "${tipo}".`, 'log')
}

async function adjustVirtual() {
  if (!virtualActive.value) return
  if (!targetRowHeight.value) {
    const h = renderedRows()[0]?.getBoundingClientRect().height
    if (h) {
      naturalRowHeight.value = h
      await nextTick()
    }
  }
  const heights = renderedRows().map(tr => tr.getBoundingClientRect().height).filter(h => h > 0)
  if (heights.length) {
    const average = heights.reduce((a, b) => a + b, 0) / heights.length
    if (Math.abs(average - measuredRowHeight.value) > 0.5) measuredRowHeight.value = average
    if (Math.max(...heights) - Math.min(...heights) > 1) {
      warnOnce('height', 'virtualScroll: las filas tienen altos distintos y se supone un alto fijo; revisar los formateadores o estilos propios.')
    }
  }
  updateWindow()
  await nextTick()
  const wrap = scrollWrapRef.value
  // El contenedor creció hasta contener todo: scrollea la página y se dibujan todas las filas.
  if (wrap && wrap.clientHeight > window.innerHeight && wrap.scrollHeight - wrap.clientHeight <= 1) {
    warnOnce('unbounded', 'virtualScroll sin efecto: la tabla no tiene una altura acotada. Definir config.scrollHeight o dar altura al contenedor.')
  }
}

// Si cambia lo que determina el alto de una fila, se vuelve a medir. Se compara una firma: al regenerarse
// config, las columnas y los botones son arrays nuevos aunque no haya cambiado nada. Lo ya medido se conserva
// hasta tener la medida nueva, para que la ventana y el scroll no salten mientras tanto.
const rowLayoutSignature = computed(() => JSON.stringify([
  virtualActive.value, visibleColumns.value.map(c => c.field), rowActionButtons.value.map(b => b.key),
  useToolbarActions.value, configuredRowHeight.value,
]))
watch(rowLayoutSignature, () => {
  naturalRowHeight.value = 0
  if (virtualActive.value) nextTick(adjustVirtual)
})
watch([displayRows, overscan], () => adjustVirtual(), { flush: 'post' })
watch(() => !!props.config?.virtualScroll && useMobileList.value, (mobile) => {
  if (mobile) console.log('[TableEditor] virtualScroll no se aplica a la vista móvil de tarjetas')
}, { immediate: true })

let wrapObserver = null

// ── Lifecycle ────────────────────────────────────────
onMounted(async () => {
  applyConfig()
  setupMobileQuery()
  document.addEventListener('click', onGlobalClick)
  window.addEventListener('beforeunload', flushPersist)
  if (typeof ResizeObserver !== 'undefined') {
    wrapObserver = new ResizeObserver(() => adjustVirtual())
    wrapObserver.observe(scrollWrapRef.value)
  }
  pedirPreferencias()
  await loadData(undefined, { montaje: true })
  nextTick(() => setupInfiniteScroll())
})

onUnmounted(() => {
  document.removeEventListener('click', onGlobalClick)
  if (mobileMql) mobileMql.removeEventListener('change', onMobileMqlChange)
  // Desmontar en medio de un redimensionado: quita listeners, cursor y clase de <body> (antes de guardar).
  if (resizingField.value) onResizeEnd()
  window.removeEventListener('beforeunload', flushPersist)
  flushPersist()
  infiniteObserver?.disconnect()
  infiniteObserver = null
  wrapObserver?.disconnect()
  wrapObserver = null
  desmontado = true
  lazySeq++
  lazyAbort?.abort()
  sendPendingInlineSave()
  if (filterTimer) clearTimeout(filterTimer)
  if (gfTimer) clearTimeout(gfTimer)
  if (colsTimer) clearTimeout(colsTimer)
  clearTimeout(inlineErrorTimer)
})

defineExpose({ loadData, applyConfig, refresh })
</script>
