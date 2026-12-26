<template>
  <div class="repo-view d-flex flex-column h-100">
    <template v-if="loading && !commits.length">
      <div class="flex-grow-1 d-flex align-items-center justify-content-center text-muted small">
        Verificando repositorio...
      </div>
    </template>

    <template v-else-if="!isGitRepo">
      <div class="flex-grow-1 d-flex flex-column align-items-center justify-content-center text-muted small gap-1">
        <span>{{ mensajeSinRepo }}</span>
        <span class="text-secondary" style="font-size: 0.65rem;">{{ directorio || '(directorio no disponible)' }}</span>
        <button class="btn btn-sm btn-outline-secondary py-0 px-2 mt-2" style="font-size: 0.7rem;" @click="refresh">⟳ Reintentar</button>
      </div>
    </template>

    <template v-else>
      <div class="repo-toolbar d-flex align-items-center flex-wrap gap-1 px-2 py-1 flex-shrink-0">
        <span class="current-branch-label small text-truncate" style="font-size: 0.75rem; max-width: 40%;" :title="rootPath">
          <span class="text-success">●</span> {{ currentBranch || '—' }}
        </span>
        <span class="text-secondary" style="font-size: 0.65rem;">
          {{ commits.length }}<template v-if="total > commits.length"> / {{ total }}</template> commits
        </span>
        <div class="d-flex align-items-center ms-auto gap-1">
          <label class="small text-secondary d-flex align-items-center gap-1 mb-0" style="font-size: 0.65rem; cursor: pointer;" title="Actualizar automáticamente cada 10 segundos">
            <input type="checkbox" v-model="autoRefresh" /> auto
          </label>
          <button class="btn btn-sm btn-outline-secondary py-0 px-1" @click="zoomOut" :disabled="zoom <= 50" style="font-size: 0.7rem; line-height: 1.4;">−</button>
          <span class="small text-secondary" style="font-size: 0.65rem; min-width: 32px; text-align: center;">{{ zoom }}%</span>
          <button class="btn btn-sm btn-outline-secondary py-0 px-1" @click="zoomIn" :disabled="zoom >= 200" style="font-size: 0.7rem; line-height: 1.4;">+</button>
          <button class="btn btn-sm btn-outline-secondary py-0 px-1" @click="resetZoom" :disabled="zoom === 100" style="font-size: 0.65rem; line-height: 1.4;">⟲</button>
          <button class="btn btn-sm btn-outline-secondary py-0 px-2" @click="showRefs = !showRefs" :class="{ active: showRefs }" style="font-size: 0.7rem;" title="Ramas y tags">Refs</button>
          <button class="btn btn-sm btn-outline-secondary py-0 px-2" @click="refresh" :disabled="loading" style="font-size: 0.7rem;">
            <span :class="{ 'spin': loading }" style="display: inline-block;">⟳</span> Actualizar
          </button>
        </div>
      </div>

      <div class="d-flex flex-grow-1" style="min-height: 0;">
        <div class="flex-grow-1 d-flex flex-column" style="min-width: 0; min-height: 0;">
          <div class="flex-grow-1" style="min-height: 0;">
            <GitGraph
              :commits="commits"
              :zoom="zoom"
              :branches="branches"
              :selected-hash="selectedHash"
              @select="selectedHash = $event"
            />
          </div>
          <div v-if="commits.length < total" class="text-center py-1 flex-shrink-0 load-more">
            <button class="btn btn-sm btn-outline-secondary py-0 px-2" style="font-size: 0.7rem;" :disabled="loading" @click="loadMore">
              Cargar más commits
            </button>
          </div>
          <div v-if="selectedCommit" class="commit-detail flex-shrink-0 px-2 py-1">
            <div class="d-flex align-items-center gap-2">
              <code class="text-info" style="font-size: 0.7rem;">{{ selectedCommit.hash }}</code>
              <button class="btn btn-sm btn-outline-secondary py-0 px-1" style="font-size: 0.65rem;" @click="copyHash(selectedCommit.hash)">Copiar</button>
              <span class="text-secondary ms-auto" style="font-size: 0.65rem;">{{ selectedCommit.author }} · {{ selectedCommit.date }}</span>
            </div>
            <div class="small text-light" style="font-size: 0.75rem; word-break: break-word;">{{ selectedCommit.message }}</div>
          </div>
        </div>

        <div v-if="showRefs" class="git-branches-panel flex-shrink-0 overflow-y-auto px-2 py-2 border-start border-secondary" style="width: 170px;">
          <div class="small text-secondary mb-1" style="font-size: 0.7rem;">Ramas</div>
          <div
            v-for="b in branches"
            :key="b.name"
            class="branch-item small px-1"
            :class="{ current: b.isCurrent }"
            :title="b.name"
            style="font-size: 0.7rem;"
          >{{ b.isCurrent ? '●' : '○' }} {{ b.name }}</div>
          <template v-if="remotes.length">
            <div class="small text-secondary mt-3 mb-1" style="font-size: 0.7rem;">Remotas</div>
            <div v-for="r in remotes" :key="r" class="remote-item small px-1" :title="r" style="font-size: 0.65rem;">{{ r }}</div>
          </template>
          <template v-if="tags.length">
            <div class="small text-secondary mt-3 mb-1" style="font-size: 0.7rem;">Tags</div>
            <div v-for="t in tags" :key="t.name" class="tag-item small px-1" :title="t.name" style="font-size: 0.65rem;">{{ t.name }}</div>
          </template>
        </div>
      </div>
    </template>
  </div>
</template>

<script>
import { computed, onActivated, onBeforeUnmount, onDeactivated, onMounted, ref, watch } from 'vue'
import GitGraph from './GitGraph.vue'
import { useGitHistorial } from '../composables/useGitHistorial.js'

export default {
  name: 'GitRepoView',
  components: { GitGraph },
  props: {
    // async ({ maxCount }) => { isRepo, rootPath, commits, branches, remotes, tags, total }
    cargar: { type: Function, required: true },
    directorio: { type: String, default: '' },
    zoom: { type: Number, default: 100 },
    mensajeSinRepo: { type: String, default: 'El directorio no contiene un repositorio Git' },
    pageSize: { type: Number, default: 200 },
    autoRefreshMs: { type: Number, default: 10000 },
  },
  emits: ['update:zoom', 'datos'],
  setup(props, { emit }) {
    const historial = useGitHistorial(props.cargar, {
      pageSize: props.pageSize,
      onDatos: (datos) => emit('datos', datos),
    })
    const selectedHash = ref(null)
    const showRefs = ref(false)
    const autoRefresh = ref(false)
    let timer = null
    let isActive = true

    const currentBranch = computed(() => {
      const b = historial.branches.value.find(b => b.isCurrent)
      return b ? b.name : null
    })
    const selectedCommit = computed(() =>
      historial.commits.value.find(c => c.hash === selectedHash.value) || null
    )

    async function copyHash(hash) {
      try {
        await navigator.clipboard.writeText(hash)
      } catch (err) {
        console.error('No se pudo copiar el hash al portapapeles:', err)
      }
    }

    function stopTimer() {
      if (timer) { clearInterval(timer); timer = null }
    }
    function syncTimer() {
      stopTimer()
      if (autoRefresh.value && isActive) {
        timer = setInterval(() => {
          if (!document.hidden && !historial.loading.value) historial.refresh()
        }, props.autoRefreshMs)
      }
    }
    watch(autoRefresh, syncTimer)

    onMounted(() => historial.refresh())
    // Dentro de <keep-alive>: al volver a mostrarse se actualiza el grafo.
    onActivated(() => {
      // La primera activación coincide con el montaje, que ya cargó los datos.
      const volvio = !isActive
      isActive = true
      syncTimer()
      if (volvio) historial.refresh()
    })
    onDeactivated(() => {
      isActive = false
      stopTimer()
    })
    onBeforeUnmount(stopTimer)

    return {
      ...historial, currentBranch, selectedHash, selectedCommit, showRefs, autoRefresh, copyHash,
      zoomIn: () => emit('update:zoom', Math.min(200, props.zoom + 10)),
      zoomOut: () => emit('update:zoom', Math.max(50, props.zoom - 10)),
      resetZoom: () => emit('update:zoom', 100),
    }
  },
}
</script>

<style scoped>
.repo-view { background: #1a1a2e; }
.repo-toolbar { background: #16213e; border-bottom: 1px solid #374151; }
.current-branch-label { color: #cbd5e1; }
.git-branches-panel { background: #16213e; }
.load-more { background: #0d1117; border-top: 1px solid #21262d; }
.commit-detail { background: #161b22; border-top: 1px solid #30363d; max-height: 25%; overflow-y: auto; }
.branch-item, .remote-item, .tag-item {
  line-height: 1.8;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  color: #8b949e;
}
.branch-item.current { color: #3fb950; font-weight: 600; }
.remote-item { color: #f0883e; }
.tag-item { color: #d29922; }
.spin { animation: repo-spin 0.8s linear infinite; }
@keyframes repo-spin { to { transform: rotate(360deg); } }
</style>
