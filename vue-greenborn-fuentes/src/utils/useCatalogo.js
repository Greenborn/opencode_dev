import { computed, onScopeDispose, reactive, ref, watch } from 'vue'

/** Listado paginado con filtros, compartido por el selector y el gestor. */
export function useCatalogo(obtenerBiblioteca, { tamano, activa }) {
  const fuentes = ref([])
  const total = ref(null)
  const cargando = ref(false)
  const error = ref(null)
  const categorias = ref([])
  const filtros = reactive({ buscar: '', categoria: null, activa, orden: 'nombre', sentido: 'asc' })
  const pagina = ref(0)
  const hayMas = computed(() => total.value !== null && pagina.value * tamano < total.value)
  let turno = 0
  let iniciado = false
  let demora = null

  async function pedir(siguiente) {
    const mio = ++turno
    cargando.value = true
    error.value = null
    try {
      const r = await obtenerBiblioteca().listar({ ...filtros, buscar: filtros.buscar.trim(), pagina: siguiente, tamano })
      if (mio !== turno) return // llegó tarde: ya hay otro pedido con otros filtros
      // Si alguien agregó fuentes entre página y página, una puede repetirse.
      const vistas = siguiente === 1 ? [] : fuentes.value
      fuentes.value = [...vistas, ...r.fuentes.filter((f) => !vistas.some((v) => v.id === f.id))]
      total.value = r.total
      pagina.value = siguiente
    } catch (e) {
      console.log('[fuentes] No se pudo listar:', e.message)
      if (mio === turno) error.value = e
    } finally {
      if (mio === turno) cargando.value = false
    }
  }

  async function cargarCategorias() {
    try {
      categorias.value = await obtenerBiblioteca().categorias()
    } catch (e) {
      // El listado informa el error al usuario; sin categorías solo falta ese filtro.
      console.log('[fuentes] No se pudieron leer las categorías:', e.message)
    }
  }

  const recargar = () => {
    cargarCategorias()
    return pedir(1)
  }

  watch(filtros, () => {
    if (!iniciado) return
    clearTimeout(demora)
    demora = setTimeout(() => pedir(1), 250)
  })
  onScopeDispose(() => clearTimeout(demora))

  return {
    fuentes, total, cargando, error, categorias, filtros, recargar, hayMas,
    iniciar() {
      if (iniciado) return
      iniciado = true
      recargar()
    },
    cargarMas() {
      if (!cargando.value && !error.value && hayMas.value) pedir(pagina.value + 1)
    },
  }
}
