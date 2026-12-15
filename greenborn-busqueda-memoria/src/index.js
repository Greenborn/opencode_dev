'use strict'

const { normalizar, tokenizar } = require('./texto')

// Crea un índice de búsqueda en memoria. Toda la lógica de negocio entra por opciones:
//  - clave(item): identifica la entrada; varias entradas con la misma clave se reemplazan
//    al agregar (en reconstruir() se conservan todas).
//  - nombre(item): texto buscable (default item.nombre).
//  - precio(item): precio para ordenar (default item.precio). precioNoDisponible
//    (default -1) va siempre al final.
//  - palabrasVacias, maxPalabras, normalizar: ajustes de idioma y de tokenización.
//  - desempatar(a, b): comparador opcional de items, aplicado tras el nombre normalizado
//    y antes de la clave, para que el orden sea estable al paginar.
function crearBuscador(opciones = {}) {
  const {
    clave,
    nombre = (item) => item.nombre,
    precio = (item) => item.precio,
    precioNoDisponible = -1,
    palabrasVacias = [],
    maxPalabras = 5,
    normalizar: normalizarFn = normalizar,
    desempatar = null,
  } = opciones

  if (typeof clave !== 'function') throw new TypeError('crearBuscador: "clave" debe ser una función')

  const tokOpts = { palabrasVacias, maxPalabras, normalizar: normalizarFn }

  let indice = new Map()   // clave (string) -> [entrada]
  let listaCache = null    // vista plana del índice, se reconstruye solo si cambió

  // Entrada interna: el item original (no se modifica) + datos derivados para buscar
  function envolver(item) {
    const texto = nombre(item)
    if (!texto) return null
    const p = Number(precio(item))
    return {
      item,
      clave: String(clave(item)),
      nombre: String(texto),
      nombreNorm: normalizarFn(texto),
      precioNum: Number.isFinite(p) && p !== precioNoDisponible ? p : Infinity,
    }
  }

  function todas() {
    if (listaCache) return listaCache
    const out = []
    for (const arr of indice.values()) for (const e of arr) out.push(e)
    listaCache = out
    return out
  }

  function comparar(a, b, sentido) {
    if (a.precioNum !== b.precioNum) {
      if (a.precioNum === Infinity) return 1
      if (b.precioNum === Infinity) return -1
      return (a.precioNum - b.precioNum) * sentido
    }
    return 0
  }

  return {
    // Reemplaza todo el índice por los items recibidos (sin validar duplicados de clave)
    reconstruir(items) {
      const nuevo = new Map()
      for (const item of items) {
        const e = envolver(item)
        if (!e) continue
        if (!nuevo.has(e.clave)) nuevo.set(e.clave, [])
        nuevo.get(e.clave).push(e)
      }
      indice = nuevo
      listaCache = null
    },

    // Agrega o reemplaza la entrada de esa clave. false si faltan nombre o clave.
    agregar(item) {
      const e = envolver(item)
      if (!e || !e.clave) return false
      indice.set(e.clave, [e])
      listaCache = null
      return true
    },

    // Quita la entrada de esa clave. true si existía.
    eliminar(claveItem) {
      const borrado = indice.delete(String(claveItem))
      if (borrado) listaCache = null
      return borrado
    },

    // Quita las entradas para las que predicado(item) es true. Devuelve los items quitados.
    purgar(predicado) {
      const quitados = []
      for (const [k, arr] of indice) {
        const quedan = arr.filter(e => {
          if (predicado(e.item)) { quitados.push(e.item); return false }
          return true
        })
        if (quedan.length === 0) indice.delete(k)
        else if (quedan.length !== arr.length) indice.set(k, quedan)
      }
      if (quitados.length) listaCache = null
      return quitados
    },

    vaciar() {
      indice = new Map()
      listaCache = null
    },

    get tamanio() {
      return todas().length
    },

    // Búsqueda por palabras. Grupo 1 = contiene todas las palabras; grupo 2 = alguna.
    // Dentro de cada grupo: más coincidencias primero, luego precio según `orden`
    // ('precio_desc' descendente; cualquier otro valor ascendente), luego desempate fijo.
    // Devuelve [{ item, grupo, coincidencias }] sin truncar, para paginar.
    ranking(termino, orden) {
      const palabras = tokenizar(termino, tokOpts)
      if (palabras.length === 0) return []
      const np = palabras.length
      const encontrados = []
      for (const e of todas()) {
        let n = 0
        for (const w of palabras) if (e.nombreNorm.includes(w)) n++
        if (n === 0) continue
        encontrados.push({ e, n, grupo: n === np ? 1 : 2 })
      }
      const sentido = orden === 'precio_desc' ? -1 : 1
      encontrados.sort((a, b) => {
        if (a.grupo !== b.grupo) return a.grupo - b.grupo
        if (a.n !== b.n) return b.n - a.n
        const dp = comparar(a.e, b.e, sentido)
        if (dp !== 0) return dp
        if (a.e.nombreNorm !== b.e.nombreNorm) return a.e.nombreNorm < b.e.nombreNorm ? -1 : 1
        if (desempatar) {
          const d = desempatar(a.e.item, b.e.item)
          if (d) return d
        }
        return a.e.clave < b.e.clave ? -1 : a.e.clave > b.e.clave ? 1 : 0
      })
      return encontrados.map(({ e, n, grupo }) => ({ item: e.item, grupo, coincidencias: n }))
    },

    // Nombres distintos que contienen todas las palabras del término.
    // Primero los que empiezan con el término, luego por largo.
    sugerencias(termino, limite = 8) {
      const norm = normalizarFn(termino)
      const palabras = [...new Set(norm.split(' ').filter(p => p.length > 0))]
      if (palabras.length === 0) return []
      const vistos = new Map()   // nombreNorm -> { nombre, empieza }
      for (const e of todas()) {
        if (vistos.has(e.nombreNorm)) continue
        if (palabras.every(w => e.nombreNorm.includes(w)))
          vistos.set(e.nombreNorm, { nombre: e.nombre, empieza: e.nombreNorm.startsWith(norm) })
      }
      return [...vistos.values()]
        .sort((a, b) => (b.empieza - a.empieza) || (a.nombre.length - b.nombre.length))
        .slice(0, limite)
        .map(v => v.nombre)
    },
  }
}

module.exports = { crearBuscador, normalizar, tokenizar }
