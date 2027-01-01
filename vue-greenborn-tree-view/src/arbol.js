// Estado del árbol (carga, expansión y foco), separado de la plantilla para poder probarlo sin DOM.
// El estado de cada nodo se indexa por su ruta de ids, así sobrevive a las recargas.
import { computed, reactive } from 'vue'

const nuevoEstado = () => ({ abierto: false, hijos: null, cargando: false, error: null, version: 0, promesa: null })

export function crearArbol({ cargarNodos, campoId, campoTieneHijos }) {
  const raiz = reactive(nuevoEstado())
  const estados = reactive(new Map())
  const vacio = Object.freeze(nuevoEstado())
  let generacion = 0
  let refrescoActual = null

  const claveDe = (clavePadre, nodo) => `${clavePadre}/${JSON.stringify(nodo[campoId()]) ?? ''}`
  const tieneHijos = (nodo) => {
    const v = nodo[campoTieneHijos()]
    return v === undefined ? true : !!v
  }
  const leer = (clave) => estados.get(clave) ?? vacio
  function estadoDe(clave) {
    if (!estados.has(clave)) estados.set(clave, nuevoEstado())
    return estados.get(clave)
  }

  // Sin `forzar`, reutiliza el pedido en curso. Con `forzar`, la respuesta anterior se descarta.
  function pedir(estado, nodo, forzar) {
    if (estado.promesa && !forzar) return estado.promesa
    const version = ++estado.version
    estado.cargando = true
    estado.error = null
    const promesa = (async () => {
      try {
        // El `then` difiere también los errores síncronos de cargarNodos.
        const hijos = await Promise.resolve().then(() => cargarNodos()(nodo))
        if (version === estado.version) estado.hijos = hijos || []
      } catch (e) {
        console.error('[gb-tree-view] error al cargar nodos de', nodo === null ? 'la raíz' : nodo, e)
        if (version === estado.version) estado.error = e?.message || (nodo === null ? 'Error al cargar el árbol' : 'Error al cargar')
      } finally {
        if (version === estado.version) {
          estado.cargando = false
          estado.promesa = null
        }
      }
    })()
    estado.promesa = promesa
    return promesa
  }

  // Espera también a los pedidos que hayan reemplazado al actual.
  async function asentar(estado) {
    while (estado.promesa) await estado.promesa
  }

  const cargar = () => pedir(raiz, null, false)

  function abrir(nodo, clave) {
    const estado = estadoDe(clave)
    estado.abierto = true
    if (estado.hijos === null || estado.error) pedir(estado, nodo, false)
    return estado
  }

  function alternar(nodo, clave) {
    if (!tieneHijos(nodo)) return
    if (leer(clave).abierto) estadoDe(clave).abierto = false
    else abrir(nodo, clave)
  }

  async function refrescarRamas(hijos, clavePadre, gen) {
    for (const nodo of hijos ?? []) {
      if (gen !== generacion) return
      const clave = claveDe(clavePadre, nodo)
      const estado = estados.get(clave)
      if (!estado) continue
      if (!tieneHijos(nodo)) estado.abierto = false
      if (estado.abierto) {
        await pedir(estado, nodo, true)
        await refrescarRamas(estado.hijos, clave, gen)
      } else {
        // Nodo cerrado: solo se invalida su caché (y el pedido que tuviera en curso).
        Object.assign(estado, { hijos: null, cargando: false, error: null, promesa: null, version: estado.version + 1 })
      }
    }
  }

  function podar() {
    const vivas = new Set()
    const marcar = (hijos, clavePadre) => {
      for (const nodo of hijos ?? []) {
        const clave = claveDe(clavePadre, nodo)
        vivas.add(clave)
        marcar(estados.get(clave)?.hijos, clave)
      }
    }
    marcar(raiz.hijos, '')
    for (const clave of [...estados.keys()]) if (!vivas.has(clave)) estados.delete(clave)
  }

  // Recarga la raíz y las ramas abiertas sin desmontar ni colapsar. La llamada más nueva gana
  // y las anteriores se resuelven recién cuando ella termina.
  function refrescar() {
    const gen = ++generacion
    const propio = (async () => {
      await pedir(raiz, null, true)
      await refrescarRamas(raiz.hijos, '', gen)
      if (gen === generacion) podar()
    })()
    refrescoActual = propio
    return propio.then(() => (gen === generacion ? undefined : refrescoActual))
  }

  // Abre en orden los nodos de una ruta de ids (desde la raíz). Devuelve false si no pudo completarla.
  async function expandir(ids) {
    if (raiz.hijos === null) pedir(raiz, null, false)
    let estado = raiz
    let clave = ''
    for (const id of ids) {
      await asentar(estado)
      const nodo = estado.hijos?.find((n) => n[campoId()] === id)
      if (!nodo || !tieneHijos(nodo)) {
        console.warn('[gb-tree-view] expandir: no se encontró el nodo o no tiene hijos', id)
        return false
      }
      clave = claveDe(clave, nodo)
      estado = abrir(nodo, clave)
    }
    await asentar(estado)
    return !estado.error
  }

  // Nodos visibles en orden de pantalla (el mismo orden que en el DOM).
  const visibles = computed(() => {
    const lista = []
    const recorrer = (hijos, clavePadre) => {
      for (const nodo of hijos ?? []) {
        const clave = claveDe(clavePadre, nodo)
        const abierto = tieneHijos(nodo) && leer(clave).abierto
        lista.push({ nodo, clave, clavePadre, abierto })
        if (abierto) recorrer(leer(clave).hijos, clave)
      }
    }
    recorrer(raiz.hijos, '')
    return lista
  })

  // Aplica una tecla de navegación sobre el nodo `clave`. Devuelve null si la tecla no es de navegación;
  // si lo es, { foco } con la clave a enfocar.
  function tecla(key, clave) {
    const lista = visibles.value
    const i = lista.findIndex((v) => v.clave === clave)
    if (i < 0) return null
    const actual = lista[i]
    const en = (j) => ({ foco: (lista[j] ?? actual).clave })
    if (key === 'ArrowDown') return en(i + 1)
    if (key === 'ArrowUp') return en(i - 1)
    if (key === 'Home') return en(0)
    if (key === 'End') return en(lista.length - 1)
    if (key === 'ArrowRight') {
      if (!actual.abierto) alternar(actual.nodo, clave)
      else if (lista[i + 1]?.clavePadre === clave) return en(i + 1)
      return en(i)
    }
    if (key === 'ArrowLeft') {
      if (actual.abierto) alternar(actual.nodo, clave)
      else if (actual.clavePadre) return { foco: actual.clavePadre }
      return en(i)
    }
    return null
  }

  return { raiz, visibles, claveDe, tieneHijos, leer, cargar, alternar, refrescar, expandir, tecla }
}
