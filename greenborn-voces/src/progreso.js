const ANCHO_POR_DEFECTO = 30

function acotar(fraccion) {
  if (!Number.isFinite(fraccion)) return null
  return Math.max(0, Math.min(1, fraccion))
}

export function formatearBarra(fraccion, { ancho = ANCHO_POR_DEFECTO, detalle = '' } = {}) {
  const valor = acotar(fraccion)
  const proporcion = valor ?? 0
  const llenos = Math.round(proporcion * ancho)
  const barra = '█'.repeat(llenos) + '░'.repeat(ancho - llenos)
  const porcentaje = valor === null ? '  ?' : String(Math.round(valor * 100)).padStart(3)
  return `[${barra}] ${porcentaje}%${detalle ? ` ${detalle}` : ''}`
}

export function formatearBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '?'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`
}

export function crearBarraProgreso({
  salida = process.stderr,
  activa = true,
  ancho = ANCHO_POR_DEFECTO,
} = {}) {
  let ultimoEscrito = ''
  let ultimoPorcentaje = -1
  const esTty = Boolean(salida.isTTY)

  function escribir(linea, conRetorno) {
    if (!activa) return
    if (!esTty && conRetorno) return
    salida.write(conRetorno ? `\r${linea}` : `${linea}\n`)
  }

  return {
    actualizar(fraccion, detalle = '') {
      const valor = acotar(fraccion)
      const linea = formatearBarra(valor, { ancho, detalle })
      if (valor === null) {
        escribir(linea, true)
        return
      }
      const porcentaje = Math.round(valor * 100)
      if (esTty) {
        if (linea !== ultimoEscrito) {
          escribir(linea, true)
          ultimoEscrito = linea
        }
        return
      }
      if (porcentaje !== ultimoPorcentaje && (porcentaje === 100 || porcentaje >= ultimoPorcentaje + 10)) {
        salida.write(`${linea}\n`)
        ultimoPorcentaje = porcentaje
      }
    },
    terminar(detalle = '') {
      if (!activa) return
      if (esTty && ultimoEscrito) salida.write('\n')
      if (detalle) salida.write(`${detalle}\n`)
      ultimoEscrito = ''
      ultimoPorcentaje = -1
    },
  }
}
