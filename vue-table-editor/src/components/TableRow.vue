<template>
  <tr :class="['te-tr', row.__css_class, {
      'te-tr-selected': selected,
      'te-tr-highlight': highlight
    }]"
    :style="row.__style"
    @click="ctx.onRowClick(row, $event)"
    @dblclick="ctx.onRowDblClick(row)">
    <td v-if="ctx.selectionMode !== null" class="te-td te-td-sel" @click.stop>
      <input v-if="ctx.selectionMode === 'multiple'" type="checkbox"
        :checked="selected" @change="ctx.toggleRowSelection(row)" class="te-checkbox" />
      <input v-else type="radio" :checked="highlight"
        @click="ctx.selectSingle(row)" class="te-checkbox" />
    </td>
    <td v-if="ctx.hasActionsColumn" class="te-td te-td-acts">
      <div class="te-actions-wrap">
        <template v-for="btn of ctx.rowActions" :key="btn.key">
          <button v-if="btn.isVisible()"
            :class="['te-btn', ctx.severityClass(btn.severity), btn.class]"
            :disabled="btn.isDisabled()"
            @click.stop="btn.onClick(row)"
            :title="btn.getLabel()"
            :data-help="btn.helpKey || undefined">
            <span v-if="btn.icon" class="te-btn-icon" v-html="iconSvg(btn.icon)"></span> {{ btn.getLabel() }}
          </button>
        </template>
      </div>
    </td>
    <td v-for="{ col, inline, html } of ctx.columns" :key="col.field"
      :class="['te-td', col.css, {
        'te-td-inline-edit': inline
      }]"
      :style="cellStyle(row, col)">
      <template v-if="editingField === col.field">
        <input v-model="ctx.editValue" type="text" class="te-editing-input"
          @click.stop @dblclick.stop
          @blur="ctx.confirmInlineEdit(row, col)"
          @keydown.enter="ctx.confirmInlineEdit(row, col)"
          @keydown.escape="ctx.cancelInlineEdit()" />
      </template>
      <div v-else class="te-cell-wrap">
        <span v-if="html" @dblclick="ctx.startInlineEdit($event, row, col)" v-html="ctx.formatCell(row, col, true)"></span>
        <span v-else @dblclick="ctx.startInlineEdit($event, row, col)">{{ ctx.formatCell(row, col, false) }}</span>
        <button v-if="inline" class="te-inline-edit-btn"
          @click.stop="ctx.startInlineEdit($event, row, col)" title="Editar inline">
          <span class="te-btn-icon" v-html="iconSvg('pencil')"></span>
        </button>
      </div>
    </td>
    <td class="te-td te-td-filler"></td>
  </tr>
</template>

<script setup>
// Componente interno: una fila de la tabla. Se vuelve a renderizar sólo si cambian sus props o algo
// reactivo que haya leído (la fila, ctx o lo que lean los callbacks del consumidor).
import { iconSvg } from '../core/icons.js'
import { cellStyle } from '../core/styling.js'

defineProps({
  row: { type: Object, required: true },
  selected: Boolean,
  highlight: Boolean,
  editingField: { type: String, default: null },
  // Cambia con cada carga de datos: sólo sirve para forzar el repintado.
  version: { type: Number, required: true },
  // Objeto de identidad estable, con getters sobre el estado de la tabla.
  ctx: { type: Object, required: true },
})
</script>
