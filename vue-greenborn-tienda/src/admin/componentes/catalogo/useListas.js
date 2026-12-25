import { computed, onMounted, ref } from 'vue'
import { useTienda } from '../../../core/contexto.js'
import { useAvisos } from '../../../core/avisos.js'
import { aplanarCategorias } from './util.js'

/** Categorías y marcas para filtros y selectores; solo pide lo que el usuario puede ver. */
export function useListas() {
  const { http, sso } = useTienda()
  const avisos = useAvisos()
  const arbol = ref([])
  const marcas = ref([])
  const categorias = computed(() => aplanarCategorias(arbol.value))

  async function cargar() {
    try {
      if (sso.tienePermiso('tienda_categorias.listar')) arbol.value = await http.get('/admin/categorias/arbol')
      if (sso.tienePermiso('tienda_marcas.listar')) {
        marcas.value = (await http.get('/admin/marcas/list', { params: { pageSize: 500, sortField: 'nombre', sortOrder: 'asc' } })).rows
      }
    } catch (error) {
      avisos.error(error, 'no se pudieron cargar categorías y marcas')
    }
  }

  onMounted(cargar)
  return { categorias, marcas, recargar: cargar }
}
