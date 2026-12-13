import { crearClienteFuentes } from './cliente.js'

/** Valor seguro para `font-family`: escapa comillas y barras del nombre. */
export const cssFamilia = (familia) => `"${String(familia).replace(/["\\]/g, '\\$&')}"`

/** Variante más parecida a la pedida: primero el estilo y después la distancia de peso. */
export function elegirVariante(variantes, { peso = 400, estilo = 'normal' } = {}) {
  if (variantes.length === 0) return null
  const costo = (v) => (v.estilo === estilo ? 0 : 10_000) + Math.abs(v.peso - peso)
  return variantes.reduce((mejor, v) => (costo(v) < costo(mejor) ? v : mejor))
}

const MUESTRAS_MAX = 150

/**
 * Cliente del catálogo más la carga de fuentes en la página. Se crea una por aplicación.
 *
 * Los archivos se bajan con las cabeceras de sesión y se registran en `document.fonts`: una regla
 * @font-face común no podría enviarlas. Por eso la `url` que se entrega es un `blob:`, válido solo
 * en esta página: lo que se guarda en un documento es { familia, peso, estilo }.
 */
export function crearBibliotecaFuentes(config) {
  const cliente = crearClienteFuentes(config)
  const cargadas = new Map() // id de variante -> { promesa, retenida, quitar }

  function descartarMuestras() {
    const muestras = [...cargadas].filter(([, c]) => !c.retenida && c.quitar)
    for (const [id, c] of muestras.slice(0, Math.max(0, muestras.length - MUESTRAS_MAX))) {
      cargadas.delete(id)
      c.quitar()
    }
  }

  async function registrar(variante, entrada) {
    const blob = await cliente.archivo(variante.id)
    const cara = new FontFace(variante.familia, await blob.arrayBuffer(), {
      weight: String(variante.peso), style: variante.estilo,
    })
    await cara.load() // rechaza si el navegador no acepta el archivo
    // Si mientras bajaba se llamó a liberar(), no se registra nada.
    if (cargadas.get(variante.id) !== entrada) throw new Error('La carga fue descartada')
    document.fonts.add(cara)
    const url = URL.createObjectURL(blob)
    entrada.quitar = () => {
      document.fonts.delete(cara)
      URL.revokeObjectURL(url)
    }
    descartarMuestras()
    return {
      id: variante.id, fuenteId: variante.fuente_id, familia: variante.familia, peso: variante.peso,
      estilo: variante.estilo, variante: variante.variante, formato: variante.formato, url,
    }
  }

  /**
   * Carga una variante y la deja lista para dibujar (DOM, SVG o canvas).
   * Con `retener: false` es una muestra: se descarta cuando se acumulan demasiadas.
   * @returns {Promise<{id, fuenteId, familia, peso, estilo, variante, formato, url}>}
   */
  function cargar(variante, { retener = true } = {}) {
    let entrada = cargadas.get(variante.id)
    if (entrada) {
      // Vuelve al final de la lista: se descartan primero las menos usadas.
      cargadas.delete(variante.id)
    } else {
      entrada = { promesa: null, retenida: false, quitar: null }
    }
    cargadas.set(variante.id, entrada)
    entrada.retenida ||= retener
    entrada.promesa ??= registrar(variante, entrada).catch((error) => {
      // Permite reintentar: un fallo de red no debe quedar guardado.
      if (cargadas.get(variante.id) === entrada) cargadas.delete(variante.id)
      throw error
    })
    return entrada.promesa
  }

  return {
    ...cliente,
    cargar,

    /**
     * Carga las fuentes que usa un documento guardado.
     * @param {Array<{familia:string, peso?:number, estilo?:string}>} referencias
     * @returns {Promise<{fuentes: Array, faltantes: Array}>} `fuentes` tiene la forma que esperan los
     *   editores ({ familia, peso, estilo, url }); `faltantes`, las referencias que no se pudieron cargar.
     */
    async resolver(referencias) {
      const familias = [...new Set(referencias.map((r) => r.familia))]
      const variantes = []
      for (let i = 0; i < familias.length; i += 50) {
        variantes.push(...await cliente.variantesDeFamilias(familias.slice(i, i + 50)))
      }
      const fuentes = new Map()
      const faltantes = []
      await Promise.all(referencias.map(async (referencia) => {
        const variante = elegirVariante(variantes.filter((v) => v.familia === referencia.familia), referencia)
        try {
          if (variante) fuentes.set(variante.id, await cargar(variante))
          else faltantes.push(referencia)
        } catch (error) {
          console.log(`[fuentes] No se pudo cargar "${referencia.familia}":`, error.message)
          faltantes.push(referencia)
        }
      }))
      return { fuentes: [...fuentes.values()], faltantes }
    },

    /** Quita de la página todas las fuentes cargadas y libera su memoria. */
    liberar() {
      const todas = [...cargadas.values()]
      cargadas.clear()
      for (const c of todas) c.quitar?.()
    },
  }
}
