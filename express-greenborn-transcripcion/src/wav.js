export const FRECUENCIA_ASR = 16000

export function codificarWav(muestras, frecuenciaMuestreo = FRECUENCIA_ASR) {
  if (!(muestras instanceof Float32Array)) throw new TypeError('muestras debe ser un Float32Array')
  if (!Number.isFinite(frecuenciaMuestreo) || frecuenciaMuestreo <= 0) {
    throw new RangeError('frecuenciaMuestreo inválida')
  }
  const datos = Buffer.alloc(muestras.length * 2)
  for (let i = 0; i < muestras.length; i++) {
    const valor = Math.max(-1, Math.min(1, Number.isFinite(muestras[i]) ? muestras[i] : 0))
    datos.writeInt16LE(Math.round(valor * 32767), i * 2)
  }
  const cabecera = Buffer.alloc(44)
  cabecera.write('RIFF', 0, 'ascii')
  cabecera.writeUInt32LE(36 + datos.length, 4)
  cabecera.write('WAVE', 8, 'ascii')
  cabecera.write('fmt ', 12, 'ascii')
  cabecera.writeUInt32LE(16, 16)
  cabecera.writeUInt16LE(1, 20)
  cabecera.writeUInt16LE(1, 22)
  cabecera.writeUInt32LE(frecuenciaMuestreo, 24)
  cabecera.writeUInt32LE(frecuenciaMuestreo * 2, 28)
  cabecera.writeUInt16LE(2, 32)
  cabecera.writeUInt16LE(16, 34)
  cabecera.write('data', 36, 'ascii')
  cabecera.writeUInt32LE(datos.length, 40)
  return Buffer.concat([cabecera, datos])
}

export function esWav(buffer) {
  return buffer.length >= 12
    && buffer.toString('ascii', 0, 4) === 'RIFF'
    && buffer.toString('ascii', 8, 12) === 'WAVE'
}

export function decodificarWav(contenido) {
  const buffer = Buffer.isBuffer(contenido) ? contenido : Buffer.from(contenido)
  if (!esWav(buffer)) throw new Error('WAV inválido: falta cabecera RIFF/WAVE')
  let offset = 12
  let formato = null
  let datos = null
  while (offset + 8 <= buffer.length) {
    const id = buffer.toString('ascii', offset, offset + 4)
    const tamano = buffer.readUInt32LE(offset + 4)
    const inicio = offset + 8
    const fin = Math.min(buffer.length, inicio + tamano)
    if (id === 'fmt ') {
      formato = {
        tipo: buffer.readUInt16LE(inicio),
        canales: buffer.readUInt16LE(inicio + 2),
        frecuenciaMuestreo: buffer.readUInt32LE(inicio + 4),
        bits: buffer.readUInt16LE(inicio + 14),
      }
    } else if (id === 'data') {
      datos = buffer.subarray(inicio, fin)
    }
    offset = inicio + tamano + (tamano % 2)
  }
  if (!formato || !datos) throw new Error('WAV inválido: faltan bloques fmt o data')
  const esPcm = formato.tipo === 1 || formato.tipo === 0xfffe
  const esFloat = formato.tipo === 3
  if (!esPcm && !esFloat) {
    throw new Error(`WAV no soportado: formato ${formato.tipo} (solo PCM o float)`)
  }
  const bytesMuestra = formato.bits / 8
  if (!Number.isInteger(bytesMuestra) || bytesMuestra < 1) {
    throw new Error(`WAV no soportado: ${formato.bits} bits por muestra`)
  }
  const totalMuestras = Math.floor(datos.length / bytesMuestra)
  const canales = Math.max(1, formato.canales)
  const porCanal = Math.floor(totalMuestras / canales)
  const muestras = new Float32Array(porCanal)
  for (let i = 0; i < porCanal; i++) {
    let suma = 0
    for (let canal = 0; canal < canales; canal++) {
      const pos = (i * canales + canal) * bytesMuestra
      let valor = 0
      if (esFloat) {
        if (formato.bits === 32) valor = datos.readFloatLE(pos)
        else if (formato.bits === 64) valor = datos.readDoubleLE(pos)
        else throw new Error(`WAV float no soportado: ${formato.bits} bits`)
      } else if (formato.bits === 8) {
        valor = (datos.readUInt8(pos) - 128) / 128
      } else if (formato.bits === 16) {
        valor = datos.readInt16LE(pos) / 32768
      } else if (formato.bits === 24) {
        valor = datos.readIntLE(pos, 3) / 8388608
      } else if (formato.bits === 32) {
        valor = datos.readInt32LE(pos) / 2147483648
      } else {
        throw new Error(`WAV PCM no soportado: ${formato.bits} bits`)
      }
      suma += valor
    }
    muestras[i] = suma / canales
  }
  return {
    muestras,
    frecuenciaMuestreo: formato.frecuenciaMuestreo,
    canales,
    bits: formato.bits,
  }
}

export function remuestrearLineal(muestras, origen, destino = FRECUENCIA_ASR) {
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

export function prepararAudio16k(contenido, { frecuencia = FRECUENCIA_ASR, duracionMinima = 0.1, duracionMaxima = 600 } = {}) {
  const buffer = Buffer.isBuffer(contenido) ? contenido : Buffer.from(contenido)
  let decodificado
  try {
    decodificado = decodificarWav(buffer)
  } catch (error) {
    throw Object.assign(new Error(error.message), { code: 'audio_invalido' })
  }
  if (!decodificado.muestras.length) {
    throw Object.assign(new Error('El audio está vacío'), { code: 'audio_vacio' })
  }
  const duracion = decodificado.muestras.length / decodificado.frecuenciaMuestreo
  if (duracion < duracionMinima) {
    throw Object.assign(new Error('El audio es demasiado corto'), { code: 'audio_demasiado_corto' })
  }
  if (duracion > duracionMaxima) {
    throw Object.assign(new Error(`El audio supera el máximo de ${duracionMaxima} segundos`), { code: 'audio_demasiado_largo' })
  }
  const muestras = remuestrearLineal(decodificado.muestras, decodificado.frecuenciaMuestreo, frecuencia)
  return {
    muestras,
    frecuenciaMuestreo: frecuencia,
    duracion,
    frecuenciaOriginal: decodificado.frecuenciaMuestreo,
    canales: decodificado.canales,
    bits: decodificado.bits,
  }
}
