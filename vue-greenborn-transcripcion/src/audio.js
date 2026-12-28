export const FRECUENCIA_ASR = 16000

export function remuestrear(muestras, origen, destino = FRECUENCIA_ASR) {
  if (!Number.isFinite(origen) || origen <= 0) throw new RangeError('Frecuencia de origen inválida')
  if (!Number.isFinite(destino) || destino <= 0) throw new RangeError('Frecuencia de destino inválida')
  if (origen === destino) return muestras
  const longitud = Math.max(1, Math.round(muestras.length * destino / origen))
  const resultado = new Float32Array(longitud)
  const paso = origen / destino
  const ultimo = muestras.length - 1
  for (let i = 0; i < longitud; i++) {
    const posicion = i * paso
    const i0 = Math.floor(posicion)
    if (i0 >= ultimo) {
      resultado[i] = muestras[ultimo] ?? 0
      continue
    }
    const fraccion = posicion - i0
    resultado[i] = muestras[i0] * (1 - fraccion) + muestras[i0 + 1] * fraccion
  }
  return resultado
}

function escribirAscii(vista, offset, texto) {
  for (let i = 0; i < texto.length; i++) vista.setUint8(offset + i, texto.charCodeAt(i))
}

export function codificarWavMono(muestras, frecuenciaMuestreo = FRECUENCIA_ASR) {
  if (!(muestras instanceof Float32Array)) throw new TypeError('muestras debe ser un Float32Array')
  if (!Number.isFinite(frecuenciaMuestreo) || frecuenciaMuestreo <= 0) throw new RangeError('frecuenciaMuestreo inválida')
  const datosBytes = muestras.length * 2
  const bytes = new Uint8Array(44 + datosBytes)
  const vista = new DataView(bytes.buffer)
  escribirAscii(vista, 0, 'RIFF')
  vista.setUint32(4, 36 + datosBytes, true)
  escribirAscii(vista, 8, 'WAVE')
  escribirAscii(vista, 12, 'fmt ')
  vista.setUint32(16, 16, true)
  vista.setUint16(20, 1, true)
  vista.setUint16(22, 1, true)
  vista.setUint32(24, frecuenciaMuestreo, true)
  vista.setUint32(28, frecuenciaMuestreo * 2, true)
  vista.setUint16(32, 2, true)
  vista.setUint16(34, 16, true)
  escribirAscii(vista, 36, 'data')
  vista.setUint32(40, datosBytes, true)
  for (let i = 0; i < muestras.length; i++) {
    const valor = Math.max(-1, Math.min(1, Number.isFinite(muestras[i]) ? muestras[i] : 0))
    vista.setInt16(44 + i * 2, Math.round(valor * 32767), true)
  }
  return bytes
}

export function bytesABase64(bytes) {
  const arreglo = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  let binario = ''
  const TROZO = 0x8000
  for (let i = 0; i < arreglo.length; i += TROZO) {
    binario += String.fromCharCode(...arreglo.subarray(i, i + TROZO))
  }
  return btoa(binario)
}

export async function blobABase64(blob) {
  return bytesABase64(new Uint8Array(await blob.arrayBuffer()))
}

async function cerrarContexto(ctx) {
  try {
    await ctx.close?.()
  } catch (error) {
    console.log('Transcripcion: no se pudo cerrar el AudioContext:', error)
  }
}

async function decodificarBlob(blob, AudioContextClass) {
  const ctx = new AudioContextClass()
  try {
    const datos = await blob.arrayBuffer()
    const buffer = await new Promise((resolve, reject) => {
      let resuelto = false
      const ok = (valor) => { if (!resuelto) { resuelto = true; resolve(valor) } }
      const mal = (error) => { if (!resuelto) { resuelto = true; reject(error) } }
      try {
        const posible = ctx.decodeAudioData(datos, ok, mal)
        if (posible && typeof posible.then === 'function') posible.then(ok, mal)
      } catch (error) {
        mal(error)
      }
    })
    return { buffer, ctx }
  } catch (error) {
    await cerrarContexto(ctx)
    throw error
  }
}

function mezclarCanales(buffer) {
  const canales = Math.max(1, buffer.numberOfChannels)
  const largo = buffer.length
  const mono = new Float32Array(largo)
  for (let canal = 0; canal < canales; canal++) {
    const datos = buffer.getChannelData(canal)
    for (let i = 0; i < largo; i++) mono[i] += datos[i] / canales
  }
  return mono
}

export async function decodificarAudioA16k(blob, {
  AudioContextClass = globalThis.AudioContext || globalThis.webkitAudioContext,
  OfflineAudioContextClass = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext,
} = {}) {
  if (!AudioContextClass) throw new Error('Web Audio no está disponible en este entorno')
  const { buffer, ctx } = await decodificarBlob(blob, AudioContextClass)
  try {
    const duracion = buffer.duration
    if (!Number.isFinite(duracion) || duracion <= 0) throw new Error('Audio vacío o inválido')
    if (OfflineAudioContextClass) {
      const cuadros = Math.max(1, Math.ceil(duracion * FRECUENCIA_ASR))
      const offline = new OfflineAudioContextClass(1, cuadros, FRECUENCIA_ASR)
      const fuente = offline.createBufferSource()
      fuente.buffer = buffer
      fuente.connect(offline.destination)
      fuente.start(0)
      const renderizado = await offline.startRendering()
      const muestras = new Float32Array(renderizado.getChannelData(0))
      return { muestras, frecuenciaMuestreo: FRECUENCIA_ASR, duracion }
    }
    const mono = mezclarCanales(buffer)
    const muestras = remuestrear(mono, buffer.sampleRate, FRECUENCIA_ASR)
    return { muestras, frecuenciaMuestreo: FRECUENCIA_ASR, duracion }
  } finally {
    await cerrarContexto(ctx)
  }
}

export async function audioAWav16kBase64(blob, opciones = {}) {
  const { muestras, frecuenciaMuestreo, duracion } = await decodificarAudioA16k(blob, opciones)
  const wav = codificarWavMono(muestras, frecuenciaMuestreo)
  return {
    audioB64: bytesABase64(wav),
    duracion,
    frecuenciaMuestreo,
    muestras: muestras.length,
    bytes: wav.length,
  }
}
