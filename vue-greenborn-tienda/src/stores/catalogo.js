import { ref } from 'vue'
import { defineStore } from 'pinia'
import { useTienda } from '../core/contexto.js'

/** Categorías (árbol con `hijas`), marcas, atributos y el último listado de productos. */
export const useCatalogoStore = defineStore('tienda-catalogo', () => {
  const { http } = useTienda()
  const categorias = ref([])
  const marcas = ref([])
  const atributos = ref([])
  const resultado = ref({ items: [], total: 0, pagina: 1, por_pagina: 24 })
  const cargando = ref(false)
  const error = ref(null)
  let base = null
  let ultima = 0

  function cargarBase({ forzar = false } = {}) {
    if (base && !forzar) return base
    base = Promise.all([http.get('/categorias'), http.get('/marcas'), http.get('/atributos')])
      .then(([c, m, a]) => {
        categorias.value = c
        marcas.value = m
        atributos.value = a
      })
      .catch((e) => {
        base = null
        console.error('[tienda] no se pudo cargar el catálogo base:', e)
        throw e
      })
    return base
  }

  /** `filtros`: parámetros de GET /productos. Las respuestas viejas se descartan. */
  async function buscar(filtros = {}) {
    const pedido = ++ultima
    cargando.value = true
    error.value = null
    try {
      const data = await http.get('/productos', { params: filtros })
      if (pedido === ultima) resultado.value = data
    } catch (e) {
      console.error('[tienda] no se pudieron buscar productos:', e)
      if (pedido === ultima) error.value = e
    } finally {
      if (pedido === ultima) cargando.value = false
    }
  }

  return {
    categorias,
    marcas,
    atributos,
    resultado,
    cargando,
    error,
    cargarBase,
    buscar,
    listar: (filtros) => http.get('/productos', { params: filtros }),
    producto: (slug) => http.get(`/productos/${encodeURIComponent(slug)}`),
    sugerencias: (q) => http.get('/productos/sugerencias', { params: { q } }),
    banners: () => http.get('/banners'),
    pagina: (slug) => http.get(`/paginas/${encodeURIComponent(slug)}`),
  }
})
