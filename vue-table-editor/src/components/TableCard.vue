<template>
  <div :class="['te-mobile-card', row.__css_class, {
      'te-tr-selected': selected,
      'te-tr-highlight': highlight
    }]"
    :style="row.__style"
    @click="ctx.onRowClick(row, $event)"
    @dblclick="ctx.onRowDblClick(row)">
    <div class="te-mobile-card-head">
      <div v-if="ctx.selectionMode !== null" class="te-mobile-card-sel" @click.stop>
        <input v-if="ctx.selectionMode === 'multiple'" type="checkbox"
          :checked="selected" @change="ctx.toggleRowSelection(row)" class="te-checkbox" />
        <input v-else type="radio" :checked="highlight"
          @click="ctx.selectSingle(row)" class="te-checkbox" />
      </div>
      <template v-if="title">
        <span v-if="title.html" class="te-mobile-card-title" v-html="ctx.formatCell(row, title.col, true)"></span>
        <span v-else class="te-mobile-card-title">{{ ctx.formatCell(row, title.col, false) }}</span>
      </template>
    </div>
    <dl v-if="details.length" class="te-mobile-card-body">
      <template v-for="{ col, html } of details" :key="col.field">
        <dt>{{ col.headerName }}</dt>
        <dd v-if="html" v-html="ctx.formatCell(row, col, true)"></dd>
        <dd v-else>{{ ctx.formatCell(row, col, false) }}</dd>
      </template>
    </dl>
    <div v-if="ctx.hasCardActions" class="te-mobile-card-actions" @click.stop>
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
  </div>
</template>

<script setup>
// Componente interno: tarjeta de la vista móvil (ver TableRow.vue).
import { computed } from 'vue'
import { iconSvg } from '../core/icons.js'

const props = defineProps({
  row: { type: Object, required: true },
  selected: Boolean,
  highlight: Boolean,
  version: { type: Number, required: true },
  ctx: { type: Object, required: true },
})

const title = computed(() => props.ctx.columns[0] || null)
const details = computed(() => props.ctx.columns.slice(1))
</script>
