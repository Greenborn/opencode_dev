// Carga de miniaturas diferidas: cola con concurrencia limitada, caché LRU por clave y
// revocación de las blob URLs. Sin Vue ni DOM para poder probarlo con `node --test`.
export function crearMiniaturas({
  concurrencia = 4,
  maximo = 200,
  crearUrl = (blob) => URL.createObjectURL(blob),
  revocarUrl = (url) => URL.revokeObjectURL(url),
  alCambiar = () => {}, // (clave, url | null)
} = {}) {
  const cache = new Map() // clave -> url; el orden de inserción es el orden de uso
  const fallidas = new Set()
  const cola = new Map() // clave -> cargar
  const enCurso = new Map() // clave -> AbortController
  let activas = 0
  let destruido = false

  function expulsar(clave) {
    const url = cache.get(clave)
    if (url === undefined) return
    cache.delete(clave)
    revocarUrl(url)
    alCambiar(clave, null)
  }

  function guardar(clave, url) {
    cache.set(clave, url)
    alCambiar(clave, url)
    while (cache.size > maximo) expulsar(cache.keys().next().value)
  }

  async function ejecutar(clave, cargar, control) {
    let resultado = null
    try {
      resultado = await cargar(clave, control.signal)
    } catch (e) {
      if (!control.signal.aborted) console.warn('[gb-file-explorer] no se pudo cargar la miniatura', clave, e)
    }
    // `reiniciar` ya descontó las abortadas: una carga que ignora `signal` no ocupa lugar en la cola nueva.
    if (!control.signal.aborted) activas--
    // Resultado tardío (se reinició o destruyó): se descarta sin dejar la URL viva.
    if (control.signal.aborted) {
      if (typeof resultado === 'string' && resultado) revocarUrl(resultado)
    } else {
      enCurso.delete(clave)
      if (typeof resultado === 'string' && resultado) guardar(clave, resultado)
      else if (resultado?.type?.startsWith('image/')) guardar(clave, crearUrl(resultado))
      else fallidas.add(clave)
    }
    avanzar()
  }

  function avanzar() {
    while (!destruido && activas < concurrencia && cola.size) {
      const [clave, cargar] = cola.entries().next().value
      cola.delete(clave)
      const control = new AbortController()
      enCurso.set(clave, control)
      activas++
      ejecutar(clave, cargar, control)
    }
  }

  // Vacía la cola, aborta lo que está en curso, olvida los fallos y revoca todo.
  function reiniciar() {
    cola.clear()
    for (const control of enCurso.values()) control.abort()
    enCurso.clear()
    activas = 0
    fallidas.clear()
    for (const clave of [...cache.keys()]) expulsar(clave)
  }

  return {
    pedir(clave, cargar) {
      if (destruido || fallidas.has(clave) || enCurso.has(clave) || cola.has(clave)) return
      const url = cache.get(clave)
      if (url !== undefined) {
        cache.delete(clave)
        cache.set(clave, url)
        return
      }
      cola.set(clave, cargar)
      avanzar()
    },
    // Saca de la cola algo que todavía no empezó.
    descartar(clave) {
      cola.delete(clave)
    },
    // La URL no sirve como imagen: se revoca y no se reintenta.
    fallar(clave) {
      fallidas.add(clave)
      expulsar(clave)
    },
    reiniciar,
    destruir() {
      destruido = true
      reiniciar()
    },
  }
}
