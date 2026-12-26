import { ref, shallowRef } from 'vue'

// Estado y paginación del historial. `cargar` es la función del consumidor.
export function useGitHistorial(cargar, { pageSize = 200, onDatos } = {}) {
  const loading = ref(false)
  const isGitRepo = ref(false)
  const rootPath = ref('')
  const commits = shallowRef([])
  const branches = shallowRef([])
  const remotes = shallowRef([])
  const tags = shallowRef([])
  const total = ref(0)
  let maxCount = pageSize
  // Descarta respuestas de pedidos anteriores que lleguen tarde.
  let pedido = 0

  async function refresh() {
    const actual = ++pedido
    loading.value = true
    try {
      const datos = await cargar({ maxCount })
      if (actual !== pedido) return
      isGitRepo.value = datos.isRepo
      if (!datos.isRepo) return
      rootPath.value = datos.rootPath
      commits.value = datos.commits
      branches.value = datos.branches
      remotes.value = datos.remotes
      tags.value = datos.tags
      total.value = datos.total
      if (onDatos) onDatos(datos)
    } catch (err) {
      // Se conservan los datos ya cargados, si los hay.
      console.error('[git-graph] Error al obtener datos del repositorio:', err)
    } finally {
      if (actual === pedido) loading.value = false
    }
  }

  function loadMore() {
    maxCount += pageSize
    return refresh()
  }

  return { loading, isGitRepo, rootPath, commits, branches, remotes, tags, total, refresh, loadMore }
}
