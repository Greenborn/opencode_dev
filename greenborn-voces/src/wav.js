import { writeFile } from 'node:fs/promises'

export function normalizarMuestras(muestras, pico = 0.95) {
  let maximo = 0
  for (let i = 0; i < muestras.length; i++) {
    const valor = Math.abs(muestras[i])
    if (valor > maximo) maximo = valor
  }
  if (maximo === 0 || maximo >= pico) return muestras
  const factor = pico / maximo
  const resultado = new Float32Array(muestras.length)
  for (let i = 0; i < muestras.length; i++) resultado[i] = muestras[i] * factor
  return resultado
}

export function codificarWav(muestras, frecuenciaMuestreo = 24000) {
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

export async function guardarWav(ruta, { muestras, frecuenciaMuestreo = 24000 }) {
  const contenido = codificarWav(muestras, frecuenciaMuestreo)
  await writeFile(ruta, contenido)
  return { ruta, bytes: contenido.length }
}
