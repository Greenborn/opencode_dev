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

    <!-- Scroll wrap -->
    <div class="te-scroll-wrap" :style="scrollHeight ? { height: scrollHeight, minHeight: scrollHeight } : {}"
      ref="scrollWrapRef">
      <!-- Loading overlay -->
      <div v-if="loading" class="te-loading-overlay">
        <div class="te-loading-spinner" role="status">
          <span class="te-sr-only">Cargando...</span>
        </div>
      </div>

      <!-- Vista lista en móviles (config.mobileListView) -->
      <div v-if="useMobileList" class="te-mobile-list">
        <div v-for="(row, rIdx) of displayRows" :key="trackByRow(row, rIdx)"
          :class="['te-mobile-card', row.__css_class, {
            'te-tr-selected': isSelected(row),
            'te-tr-highlight': selectedRow === row
          }]"
          :style="row.__style"
          @click="onRowClick(row)"
          @dblclick="onRowDblClick(row)">
          <div class="te-mobile-card-head">
            <div v-if="selectionMode !== null" class="te-mobile-card-sel" @click.stop>
              <input v-if="selectionMode === 'multiple'" type="checkbox"
                :checked="isSelected(row)" @change="toggleRowSelection(row)" class="te-checkbox" />
              <input v-else type="radio" :checked="selectedRow === row"
                @click="selectSingle(row)" class="te-checkbox" />
            </div>
            <span v-if="mobileTitleColumn" class="te-mobile-card-title"
              v-html="formatCell(row, mobileTitleColumn)"></span>
          </div>
          <dl v-if="mobileDetailColumns.length" class="te-mobile-card-body">
            <template v-for="col of mobileDetailColumns" :key="col.field">
              <dt>{{ col.headerName }}</dt>
              <dd v-html="formatCell(row, col)"></dd>
            </template>
          </dl>
          <div v-if="rowActionButtons.length && (!useToolbarActions || showCardActions)" class="te-mobile-card-actions" @click.stop>
            <template v-for="btn of rowActionButtons" :key="btn.key">
              <button v-if="btn.isVisible()"
                :class="['te-btn', severityClass(btn.severity), btn.class]"
                :disabled="btn.isDisabled()"
                @click.stop="btn.onClick(row)"
                :title="btn.getLabel()"
          :data-help="btn.helpKey || undefined">
                <span v-if="btn.icon" class="te-btn-icon" v-html="iconSvg(btn.icon)"></span> {{ btn.getLabel() }}
              </button>
            </template>
          </div>
        </div>
        <div v-if="!displayRows.length" class="te-mobile-empty">Sin registros</div>
      </div>

      <table v-else class="te-table" :class="{ 'te-striped': striped }">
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
                @change="onColumnFilterDebounced" class="te-filter-input te-filter-select">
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

        <tbody>
          <tr v-for="(row, rIdx) of displayRows" :key="trackByRow(row, rIdx)"
            :class="['te-tr', row.__css_class, {
              'te-tr-selected': isSelected(row),
              'te-tr-highlight': selectedRow === row
            }]"
            :style="row.__style"
            @click="onRowClick(row)"
            @dblclick="onRowDblClick(row)">
            <td v-if="selectionMode !== null" class="te-td te-td-sel" @click.stop>
              <input v-if="selectionMode === 'multiple'" type="checkbox"
                :checked="isSelected(row)" @change="toggleRowSelection(row)" class="te-checkbox" />
              <input v-else type="radio" :checked="selectedRow === row"
                @click="selectSingle(row)" class="te-checkbox" />
            </td>
            <td v-if="rowActionButtons.length && !useToolbarActions" class="te-td te-td-acts">
              <div class="te-actions-wrap">
                <template v-for="btn of rowActionButtons" :key="btn.key">
                  <button v-if="btn.isVisible()"
                    :class="['te-btn', severityClass(btn.severity), btn.class]"
                    :disabled="btn.isDisabled()"
                    @click.stop="btn.onClick(row)"
                    :title="btn.getLabel()"
          :data-help="btn.helpKey || undefined">
                    <span v-if="btn.icon" class="te-btn-icon" v-html="iconSvg(btn.icon)"></span> {{ btn.getLabel() }}
                  </button>
                </template>
              </div>
            </td>
            <td v-for="col of visibleColumns" :key="col.field"
              :class="['te-td', col.css, {
                'te-td-inline-edit': !!getInlineEditCfg(col)
              }]"
              :style="cellStyle(row, col)">
              <template v-if="isEditingCell(row, col)">
                <input v-model="inlineEditValue" type="text" class="te-editing-input"
                  @blur="confirmInlineEdit(row, col)"
                  @keydown.enter="confirmInlineEdit(row, col)"
                  @keydown.escape="cancelInlineEdit"
                  ref="inlineEditRef" />
              </template>
              <div v-else class="te-cell-wrap">
                <span @dblclick="startInlineEdit($event, row, col)" v-html="formatCell(row, col)"></span>
                <button v-if="getInlineEditCfg(col)" class="te-inline-edit-btn"
                  @click.stop="startInlineEdit($event, row, col)" title="Editar inline">
                  <span class="te-btn-icon" v-html="iconSvg('pencil')"></span>
                </button>
              </div>
              <div class="te-resize-handle" draggable="false"
                @pointerdown.stop="onResizeStart($event, col.field)"
                @dblclick.stop="onResizeDblClick($event, col.field)" @click.stop></div>
            </td>
            <td class="te-td te-td-filler"></td>
          </tr>
          <tr v-if="!displayRows.length">
            <td :colspan="totalColspan" class="te-td te-empty">Sin registros</td>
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
import { invertHexColor, unwrapCell, cellStyle, applyRowStyling, applyFieldDefCss } from '../core/styling.js'
import { escaparHtml as escapar } from '../core/escapar.js'

const props = defineProps({
  api: { type: Object, default: null },
  permisos: { type: Object, default: () => ({}) },
  config: { type: Object, default: () => ({}) },
  data: { type: [Array, Object], default: null },
  id: { type: String, default: null },
  // Trata el contenido de las celdas como texto (incluido lo que devuelven los valueFormatters).
  // Por defecto false: las celdas se insertan como HTML.
  escaparHtml: { type: Boolean, default: false },
})

const emit = defineEmits(['loaded', 'rowSelected', 'rowDoubleClick', 'createRequest', 'editRequest', 'deleteRequest'])

const STORAGE_KEY_PREFIX = 'te_cfg'

// ── Preferencias ─────────────────────────────────────
const prefStore = computed(() => props.config?.preferencesStore || getGlobalPreferencesAdapter())

function getPrefKey() { return props.id ? `${STORAGE_KEY_PREFIX}_${props.id}` : null }

let saveTimer = null
async function loadPersistedConfig() {
  const key = getPrefKey()
  if (!key) return null
  try {
    const val = prefStore.value.valor(key)
    if (val) return typeof val === 'string' ? JSON.parse(val) : val
    return null
  } catch { return null }
}

async function savePersistedConfig() {
  const key = getPrefKey()
  if (!key) return
  const allFields = availableColumns.value.map(c => c.field)
  const visibles = new Set(selectedColumns.value.map(c => c.field))
  // Solo se guardan los anchos que el usuario cambió: los anchos por defecto (defaultColumnWidths) se recalculan en cada carga.
  const cw = {}
  for (const f of allFields) if (columnWidths.value[f]) cw[f] = columnWidths.value[f]
  const ord = columnOrder.value.length ? columnOrder.value : allFields
  const hiddenFields = allFields.filter(f => !visibles.has(f))
  await prefStore.value.guardarValores({
    [key]: JSON.stringify({ columnOrder: ord, columnWidths: cw, hiddenFields }),
  })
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
  if (colsTimer) {
    clearTimeout(colsTimer)
    colsTimer = null
    return savePersistedConfig()
  }
  if (!saveTimer) return null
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
const isLoaded = ref(false)
const editEnabled = ref(true)
const selectionMode = ref('single')
const selectedRow = ref(null)
const selectedRows = ref(new Map())
const sortField = ref(null)
const sortOrder = ref('asc')
const columnFilters = ref({})
const globalFilterValue = ref('')
const page = ref(1)
const pageSize = ref(25)
const pageSizeOptions = ref([25, 50, 100, 200])
const scrollHeight = ref(null)
const showPaginator = ref(true)
const showFilterRow = ref(false)
const striped = ref(true)
const resizableColumns = ref(true)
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

// Inline editing
const editingCell = ref(null)
const inlineEditValue = ref('')
const inlineEditRef = ref(null)
const inlineOriginalValue = ref(null)
let inlineSaveTimer = null
let pendingInlineSave = null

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
const visibleColumns = computed(() => {
  const sel = selectedColumns.value
  if (columnOrder.value.length) {
    const ordered = []
    for (const f of columnOrder.value) {
      const found = sel.find(c => c.field === f)
      if (found) ordered.push(found)
    }
    for (const c of sel) if (!ordered.some(x => x.field === c.field)) ordered.push(c)
    return ordered
  }
  return sel
})

const rowActionButtons = computed(() => buttonGroups.value.rowActions || [])
const useToolbarActions = computed(() => props.config?.rowActionsMode === 'toolbar')
// Permite mostrar además los botones de acción dentro de la mobile-card aunque rowActionsMode sea 'toolbar'
// (la tabla de escritorio nunca tiene columna de acciones; esto sólo afecta la vista de cards en mobile).
const showCardActions = computed(() => useToolbarActions.value && props.config?.cardActions === true)
const toolbarActionButtons = computed(() => (useToolbarActions.value ? rowActionButtons.value : []))
// Filas efectivamente seleccionadas para las row actions del toolbar, válido tanto en
// selectionMode 'single' (usa selectedRow) como 'multiple' (usa el Map selectedRows).
const toolbarActionSelection = computed(() => {
  if (selectionMode.value === 'multiple') return [...selectedRows.value.keys()]
  return selectedRow.value ? [selectedRow.value] : []
})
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
const mobileTitleColumn = computed(() => visibleColumns.value[0] || null)
const mobileDetailColumns = computed(() => visibleColumns.value.slice(1))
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
      result.push({ _key: 'g-' + gi, _type: 'group', headerName: groups[gi].headerName, _span: groupCols.length, _cols: groupCols })
    } else {
      result.push({ _key: 'c-' + col.field, _type: 'col', _col: col })
      i++
    }
  }
  return result
})

// Data filtering (client-side)
const filteredRows = computed(() => {
  let r = rows.value || []
  const gf = globalFilterValue.value
  if (gf) {
    const q = gf.toLowerCase()
    r = r.filter(row => visibleColumns.value.some(c => {
      const v = row[c.field]
      return v != null && String(v).toLowerCase().includes(q)
    }))
  }
  for (const col of visibleColumns.value) {
    const fv = columnFilters.value[col.field]
    if (fv) {
      const q = fv.toLowerCase()
      r = r.filter(row => {
        const v = row[col.field]
        return v != null && String(v).toLowerCase().includes(q)
      })
    }
  }
  if (sortField.value) {
    r = [...r].sort((a, b) => {
      let va = a[sortField.value], vb = b[sortField.value]
      if (va == null) va = ''
      if (vb == null) vb = ''
      if (typeof va === 'number' && typeof vb === 'number')
        return sortOrder.value === 'asc' ? va - vb : vb - va
      va = String(va).toLowerCase()
      vb = String(vb).toLowerCase()
      return sortOrder.value === 'asc' ? va.localeCompare(vb) : vb.localeCompare(va)
    })
  }
  return r
})

const totalRows = computed(() => lazy.value ? totalRecords.value : filteredRows.value.length)
const totalPages = computed(() => Math.max(1, Math.ceil(totalRows.value / pageSize.value)))

const displayRows = computed(() => {
  if (infiniteScroll.value) return rows.value || []
  if (lazy.value) return rows.value || []
  const start = (page.value - 1) * pageSize.value
  return filteredRows.value.slice(start, start + pageSize.value)
})

const pageStart = computed(() => (page.value - 1) * pageSize.value + 1)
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
      isDisabled: () => editEnabled.value,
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
      btns.push(toBtnConfig(b))
    }
  }
  return btns
})

// ── Config ───────────────────────────────────────────
function applyConfig() {
  if (props.config?.selectionMode != null) selectionMode.value = props.config.selectionMode
  if (props.config?.elementName?.gender === 'F') {
    elementLabels.value = { create: 'Nueva', edit: 'Editar', delete: 'Borrar', article: 'una', deleted: 'eliminada' }
  }
  if (props.config?.pageSize != null) pageSize.value = props.config.pageSize
  if (props.config?.pageSizeOptions != null) pageSizeOptions.value = props.config.pageSizeOptions
  if (props.config?.scrollHeight != null) scrollHeight.value = props.config.scrollHeight
  if (props.config?.showPaginator != null) showPaginator.value = props.config.showPaginator
  if (props.config?.showFilterRow != null) showFilterRow.value = props.config.showFilterRow
  if (props.config?.buttons?.rowActions) {
    buttonGroups.value.rowActions = props.config.buttons.rowActions.map(toBtnConfig)
  }
  nextTick(() => measureActionsColumn())
}

// ── Format helpers ───────────────────────────────────
function formatCell(row, col) {
  let { value: data } = unwrapCell(row, col)
  if (data == null || data === '') return '-'
  const formatter = props.config?.valueFormatters?.[col?.field]
  // Todo dato que llega al v-html de la celda pasa por acá.
  const contenido = (v) => (props.escaparHtml ? escapar(v) : v)
  if (col?.form_type === 'color') {
    // Con escape activado, lo que no sea un color hexadecimal no entra en el atributo style.
    if (props.escaparHtml && !/^[0-9a-f]{6}$/i.test(String(data))) return escapar(data)
    const bg = '#' + (data || '000000')
    const fg = invertHexColor(bg) || '#ffffff'
    return `<span class="te-color-badge" style="background:${bg};color:${fg}">${data}</span>`
  }
  if (col?.form_type === 'json') return contenido(JSON.stringify(data))
  if (col?.type === 'date' || col?.field?.endsWith('_at') || col?.field?.endsWith('At')) {
    try { return new Date(data).toLocaleDateString() } catch (err) {
      console.error('[TableEditor] fecha inválida:', err)
      return contenido(data)
    }
  }
  if (col?.type === 'datetime') {
    try { return new Date(data).toLocaleString() } catch (err) {
      console.error('[TableEditor] fecha inválida:', err)
      return contenido(data)
    }
  }
  if (col?.type === 'boolean' || col?.type === 'bool') return data ? 'Sí' : 'No'
  return contenido(typeof formatter === 'function' ? formatter(row) : String(data))
}

// ── Selection ────────────────────────────────────────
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

function onRowClick(row) {
  if (resizingField.value || dragField.value) return
  if (selectionMode.value === 'multiple') toggleRowSelection(row)
  else selectSingle(row)
}

function onRowDblClick(row) {
  if (resizingField.value || dragField.value) return
  emit('rowDoubleClick', row)
  if (props.config?.editOnDoubleClick && props.api?.edit && hasPermission(props.permisos?.edit)) {
    if (selectionMode.value === 'single') selectedRow.value = row
    openCrud('edit')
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
  if (sortField.value === field) {
    sortOrder.value = sortOrder.value === 'asc' ? 'desc' : 'asc'
  } else {
    sortField.value = field
    sortOrder.value = 'asc'
  }
  page.value = 1
  if (lazy.value) {
    if (infiniteScroll.value) { infinitePage.value = 1; hasMorePages.value = true; rows.value = [] }
    loadLazyData()
  }
}

// ── Filter ───────────────────────────────────────────
function onGlobalFilterDebounced() {
  if (gfTimer) clearTimeout(gfTimer)
  gfTimer = setTimeout(() => {
    page.value = 1
    if (lazy.value) {
      if (infiniteScroll.value) { infinitePage.value = 1; hasMorePages.value = true; rows.value = [] }
      loadLazyData()
    }
  }, 300)
}

function onColumnFilterDebounced() {
  if (filterTimer) clearTimeout(filterTimer)
  filterTimer = setTimeout(() => {
    page.value = 1
    if (lazy.value) {
      if (infiniteScroll.value) { infinitePage.value = 1; hasMorePages.value = true; rows.value = [] }
      loadLazyData()
    }
  }, 400)
}

function onColumnsChangeDebounced() {
  if (colsTimer) clearTimeout(colsTimer)
  colsTimer = setTimeout(() => debouncedPersist(), 300)
}

// ── Pagination ───────────────────────────────────────
function goToPage(p) {
  flushInlineEdit()
  page.value = Math.max(1, Math.min(p, totalPages.value))
  if (lazy.value) loadLazyData()
}

function onPageSizeChange() {
  flushInlineEdit()
  page.value = 1
  if (lazy.value) loadLazyData()
}

// ── Column resize (pointer events) ───────────────────
function onResizeStart(e, field) {
  if (e.button !== 0 || dragField.value) return
  e.preventDefault()
  const el = e.currentTarget.closest('th, td')
  if (!el) return
  const rect = el.getBoundingClientRect()
  if (rect.right - e.clientX > 11) return
  try { el.setPointerCapture(e.pointerId) } catch (_) {}
  resizingField.value = field
  resizeStartX = e.clientX
  resizeStartWidth = el.offsetWidth
  document.body.style.cursor = 'col-resize'
  document.body.classList.add('te-resizing')
  document.addEventListener('pointermove', onResizeMove)
  document.addEventListener('pointerup', onResizeEnd)
}

function onResizeMove(e) {
  if (!resizingField.value || resizeStartX == null || resizeStartWidth == null) return
  const nw = Math.max(100, resizeStartWidth + (e.clientX - resizeStartX))
  columnWidths.value = { ...columnWidths.value, [resizingField.value]: nw + 'px' }
}

function onResizeEnd() {
  document.removeEventListener('pointermove', onResizeMove)
  document.removeEventListener('pointerup', onResizeEnd)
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
  const order = columnOrder.value.length ? [...columnOrder.value] : selectedColumns.value.map(c => c.field)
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
  const cfg = getInlineEditCfg(col)
  if (!cfg) return
  event?.stopPropagation?.()
  const raw = row.__raw?.[col.field]
  const val = raw ?? row[col.field] ?? ''
  inlineOriginalValue.value = val
  editingCell.value = { row, field: col.field }
  inlineEditValue.value = val
  nextTick(() => {
    const el = Array.isArray(inlineEditRef.value) ? inlineEditRef.value[0] : inlineEditRef.value
    if (el && typeof el.focus === 'function') { el.focus(); el.select() }
  })
}

function confirmInlineEdit(row, col) {
  if (!editingCell.value) return
  const cfg = getInlineEditCfg(col)
  if (!cfg) { cancelInlineEdit(); return }
  let val = inlineEditValue.value
  if (cfg.type === 'currency') {
    const cleaned = String(val).replace(/[^0-9,\-]/g, '').replace(',', '.')
    val = parseFloat(cleaned)
    if (isNaN(val)) { cancelInlineEdit(); return }
  } else if (cfg.type === 'integer') {
    val = parseInt(val, 10)
    if (isNaN(val) || (cfg.min !== undefined && val < cfg.min)) { cancelInlineEdit(); return }
  } else if (cfg.type === 'number') {
    val = parseFloat(val)
    if (isNaN(val) || (cfg.min !== undefined && val < cfg.min)) { cancelInlineEdit(); return }
  }
  row[col.field] = cfg.format ? cfg.format(val) : val
  if (!row.__raw) row.__raw = {}
  row.__raw[col.field] = val
  if (cfg.afterEdit) cfg.afterEdit(row, col.field, val)
  editingCell.value = null
  inlineEditValue.value = ''
  debouncedInlineSave(row, col.field, val)
}

function cancelInlineEdit() {
  if (editingCell.value && inlineOriginalValue.value !== null) {
    const { row, field } = editingCell.value
    row[field] = inlineOriginalValue.value
  }
  editingCell.value = null
  inlineEditValue.value = ''
  inlineOriginalValue.value = null
}

function debouncedInlineSave(row, field, value) {
  const cfg = inlineEditingConfig.value
  if (!cfg?.api) return
  const id = row.id
  if (!id) return
  if (inlineSaveTimer) { clearTimeout(inlineSaveTimer); inlineSaveTimer = null }
  if (pendingInlineSave) { pendingInlineSave.api(pendingInlineSave.data); pendingInlineSave = null }
  const originalValue = inlineOriginalValue.value ?? row[field]
  pendingInlineSave = { api: cfg.api, data: { id, field, value } }
  inlineSaveTimer = setTimeout(async () => {
    const res = await cfg.api({ id, field, value })
    pendingInlineSave = null
    if (isFailedResponse(res)) {
      row[field] = originalValue
      console.error('[TableEditor] inline save failed:', res)
    } else if (cfg.onSave) {
      cfg.onSave()
    }
  }, cfg.debounce_ms ?? 1000)
}

function flushInlineEdit() {
  editingCell.value = null
  inlineEditValue.value = ''
  inlineOriginalValue.value = null
  if (inlineSaveTimer) { clearTimeout(inlineSaveTimer); inlineSaveTimer = null }
  if (pendingInlineSave) { pendingInlineSave.api(pendingInlineSave.data); pendingInlineSave = null }
}

// ── CRUD ─────────────────────────────────────────────
function crudPayload(action) {
  const extra = props.config?.extraFields?.[action === 'create' ? 'create' : (action === 'edit' ? 'edit' : 'list')] || []
  const isEdit = action === 'edit'
  return {
    action,
    title: `${elementLabels.value[action]} ${props.config?.elementName?.singular || ''}`.trim(),
    campos: [...columnDefs.value, ...extra],
    modelo: isEdit ? selectedRow.value : {},
    onSubmit: props.api?.[action],
    guardado: () => refresh(),
    selectedRows: selectionMode.value === 'multiple' ? [...selectedRows.value.keys()] : [selectedRow.value],
  }
}

function openCrud(action) {
  if (!props.api?.[action]) return
  const hook = props.config?.crud?.openModal
  if (typeof hook === 'function') {
    hook(crudPayload(action))
    return
  }
  emit(action + 'Request', crudPayload(action))
}

async function deleteRecord() {
  const rows = selectionMode.value === 'multiple'
    ? [...selectedRows.value.keys()]
    : [selectedRow.value]
  const ids = rows.map(r => r?.id).filter(Boolean)
  if (!ids.length) {
    emit('deleteRequest', { ids: [], action: 'delete' })
    return
  }
  const confirmFn = props.config?.crud?.confirmDelete
  if (typeof confirmFn === 'function') {
    Promise.resolve(confirmFn(ids)).then(ok => {
      if (ok) executeDelete(ids)
    }).catch(err => console.error('[TableEditor] confirmDelete error:', err))
  } else {
    emit('deleteRequest', { ids, action: 'delete' })
  }
}

async function executeDelete(ids) {
  if (!props.api?.delete || !ids.length) return
  try {
    const res = await props.api.delete({ id: ids[0] })
    if (isFailedResponse(res)) {
      console.error('[TableEditor] delete failed:', res)
      return
    }
    selectedRow.value = null
    selectedRows.value = new Map()
    editEnabled.value = true
    refresh()
  } catch (err) {
    console.error('[TableEditor] delete error:', err)
  }
}

// ── CSV Export ───────────────────────────────────────
function isFailedResponse(res) {
  return res != null && (res.status === false || res.stat === false)
}

async function exportCsv() {
  if (lazy.value && props.config?.csvFetchAll && props.api?.list) {
    try {
      const p = listParams({ page: 1 })
      p[legacyLazy.value ? 'rows' : 'pageSize'] = Math.max(totalRecords.value || 0, pageSize.value)
      const res = await props.api.list(p)
      if (isFailedResponse(res)) {
        console.error('[TableEditor] CSV fetch error:', res)
        return
      }
      downloadCsv(res?.data?.rows || [])
      return
    } catch (err) {
      console.error('[TableEditor] CSV fetch error:', err)
      return
    }
  }
  downloadCsv(rows.value || [])
}

function downloadCsv(data) {
  if (!data.length) return
  const cols = visibleColumns.value
  let csv = cols.map(c => csvEscape(c.headerName)).join(',') + '\n'
  for (const r of data) {
    csv += cols.map(c => csvEscape(r[c.field] != null ? String(r[c.field]) : '')).join(',') + '\n'
  }
  const a = document.createElement('a')
  a.href = 'data:text/csv;charset=utf-8,' + encodeURIComponent('\uFEFF' + csv)
  a.download = 'datos.csv'
  a.click()
}

function csvEscape(v) {
  v = String(v).replace(/"/g, '""')
  return v.includes(',') || v.includes('"') || v.includes('\n') ? '"' + v + '"' : v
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
  selectedRow.value = null
  selectedRows.value = new Map()
  editEnabled.value = true
  if (infiniteScroll.value) { infinitePage.value = 1; hasMorePages.value = true; rows.value = [] }
  loadData()
}

function listParams(opts = {}) {
  const currentPage = opts.page ?? (infiniteScroll.value ? infinitePage.value : page.value)
  const p = {
    page: currentPage,
    [legacyLazy.value ? 'rows' : 'pageSize']: pageSize.value,
    sortField: sortField.value || '',
    sortOrder: sortOrder.value,
    [legacyLazy.value ? 'globalSearch' : 'search']: globalFilterValue.value || '',
  }
  const cf = {}
  for (const k of Object.keys(columnFilters.value)) {
    if (columnFilters.value[k]) {
      cf[k] = legacyLazy.value ? { value: columnFilters.value[k], matchMode: 'contains' } : columnFilters.value[k]
    }
  }
  if (Object.keys(cf).length) p.filters = JSON.stringify(cf)
  return p
}

async function loadLazyData() {
  flushInlineEdit()
  loading.value = true
  try {
    const res = await props.api.list(listParams())
    if (!isFailedResponse(res)) {
      totalRecords.value = res?.data?.totalRecords || res?.data?.total || 0
      processData(res?.data)
    }
  } catch (err) {
    console.error('[TableEditor] load error:', err)
  } finally {
    loading.value = false
  }
}

async function loadData(dataOverride) {
  const src = dataOverride || props.data
  if (src != null) return processData(src)
  if (props.api?.list) {
    if (lazy.value) return loadLazyData()
    loading.value = true
    try {
      const res = await props.api.list()
      if (!isFailedResponse(res)) processData(res?.data)
    } catch (err) {
      console.error('[TableEditor] load error:', err)
    } finally {
      loading.value = false
    }
  }
  emit('rowSelected', selectionMode.value === 'single' ? null : [])
  selectedRow.value = null
  selectedRows.value = new Map()
}

function processData(data) {
  if (!data) { isLoaded.value = true; emit('loaded', true); return }
  let rowsArr = data.rows || []
  let fields_def = data.fields_def
  if (dataPipeline.value) {
    if (dataPipeline.value.processRows) rowsArr = dataPipeline.value.processRows(rowsArr, fields_def) || rowsArr
    if (dataPipeline.value.processFields) fields_def = dataPipeline.value.processFields(fields_def, rowsArr[0]) ?? fields_def
  } else if (stylingCfg.value) {
    rowsArr = rowsArr.map(r => applyRowStyling(r, stylingCfg.value))
  }
  rows.value = rowsArr
  flushInlineEdit()
  if (fields_def) {
    const firma = JSON.stringify(fields_def.map(f => f?.field))
    if (firma === firmaColumnas.value) return
    firmaColumnas.value = firma
    let cdefs = [...fields_def]
    if (props.config?.extraFields?.list) cdefs.push(...props.config.extraFields.list)
    if (stylingCfg.value) applyFieldDefCss(cdefs, stylingCfg.value)
    const filterDefs = props.config?.columnFilterDefs
    if (filterDefs) {
      for (const c of cdefs) {
        if (filterDefs[c.field]) c.filter = { type: 'text', ...filterDefs[c.field] }
      }
    }
    columnDefs.value = cdefs
    let cols = cdefs
    if (dataPipeline.value?.processColumns) cols = dataPipeline.value.processColumns(cdefs)
    selectedColumns.value = [...cols]
    availableColumns.value = [...cols]
    if (props.config?.defaultColumnProps) {
      for (let c = 0; c < selectedColumns.value.length; c++) {
        selectedColumns.value[c] = { ...selectedColumns.value[c], ...props.config.defaultColumnProps }
      }
    }
    if (props.config?.columnOrder) {
      const ordered = []
      for (const f of props.config.columnOrder) {
        const found = selectedColumns.value.find(c => c.field === f)
        if (found) ordered.push(found)
      }
      for (const c of selectedColumns.value) {
        if (!ordered.some(x => x.field === c.field)) ordered.push(c)
      }
      selectedColumns.value = ordered
    }
    loadPersistedConfig().then(saved => {
      if (saved?.columnWidths) {
        for (const [f, w] of Object.entries(saved.columnWidths)) {
          // Versiones anteriores guardaban '15rem' para todas las columnas: si hay ancho por defecto, ese valor no es una elección del usuario.
          if (w === '15rem' && props.config?.defaultColumnWidths?.[f]) continue
          columnWidths.value[f] = w
        }
      }
      columnOrder.value = saved?.columnOrder || []
      if (Array.isArray(saved?.hiddenFields) && saved.hiddenFields.length) {
        const ocultas = new Set(saved.hiddenFields)
        const restantes = selectedColumns.value.filter(c => !ocultas.has(c.field))
        if (restantes.length) selectedColumns.value = restantes
      }
    })
  }
  isLoaded.value = true
  emit('loaded', true)
}

// ── Infinite scroll ──────────────────────────────────
function setupInfiniteScroll() {
  if (!infiniteScroll.value) return
  const wrap = scrollWrapRef.value
  if (!wrap || !sentinelRef.value) return
  infiniteObserver?.disconnect()
  infiniteObserver = new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting && hasMorePages.value && !isLoadingMore.value) {
      loadMoreInfinite()
    }
  }, { root: wrap, rootMargin: '0px 0px 200px 0px', threshold: 0 })
  infiniteObserver.observe(sentinelRef.value)
}

async function loadMoreInfinite() {
  isLoadingMore.value = true
  if (lazy.value) {
    infinitePage.value++
    try {
      const res = await props.api.list(listParams({ page: infinitePage.value }))
      if (!isFailedResponse(res)) {
        const newRows = res?.data?.rows || []
        if (newRows.length) rows.value = [...rows.value, ...newRows]
        totalRecords.value = res?.data?.totalRecords || res?.data?.total || 0
      }
      hasMorePages.value = rows.value.length < totalRecords.value
    } catch (err) {
      console.error('[TableEditor] load more error:', err)
      hasMorePages.value = false
    }
  } else {
    const total = filteredRows.value.length
    const shown = rows.value.length
    const next = Math.min(shown + pageSize.value, total)
    if (next > shown) rows.value = [...filteredRows.value.slice(0, next)]
    hasMorePages.value = rows.value.length < total
  }
  isLoadingMore.value = false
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
watch(() => props.data, (nd) => {
  if (nd?.rows !== undefined) loadData(nd)
})

watch(displayRows, () => measureActionsColumn())

watch([mobileListOption, mobileBreakpoint], () => setupMobileQuery())

// ── Medición columna de acciones ─────────────────────
function measureActionsColumn() {
  if (!rowActionButtons.value.length || useToolbarActions.value) return
  nextTick(() => {
    const wrap = scrollWrapRef.value
    if (!wrap) return
    let max = 0
    wrap.querySelectorAll('.te-actions-wrap').forEach((el) => {
      max = Math.max(max, el.scrollWidth)
    })
    if (max > 0) {
      actionColWidth.value = Math.max(56, max + 24) + 'px'
    }
  })
}

// ── Lifecycle ────────────────────────────────────────
onMounted(async () => {
  applyConfig()
  setupMobileQuery()
  document.addEventListener('click', onGlobalClick)
  window.addEventListener('beforeunload', flushPersist)
  if (prefStore.value.fetchMisPreferencias) {
    await prefStore.value.fetchMisPreferencias()
  }
  await loadData()
  nextTick(() => setupInfiniteScroll())
})

onUnmounted(() => {
  document.removeEventListener('click', onGlobalClick)
  if (mobileMql) mobileMql.removeEventListener('change', onMobileMqlChange)
  document.removeEventListener('pointermove', onResizeMove)
  document.removeEventListener('pointerup', onResizeEnd)
  window.removeEventListener('beforeunload', flushPersist)
  flushPersist()
  infiniteObserver?.disconnect()
  if (inlineSaveTimer) { clearTimeout(inlineSaveTimer); inlineSaveTimer = null }
  if (pendingInlineSave) { pendingInlineSave.api(pendingInlineSave.data); pendingInlineSave = null }
  if (filterTimer) clearTimeout(filterTimer)
  if (gfTimer) clearTimeout(gfTimer)
  if (colsTimer) clearTimeout(colsTimer)
})

defineExpose({ loadData, applyConfig, refresh })
</script>
