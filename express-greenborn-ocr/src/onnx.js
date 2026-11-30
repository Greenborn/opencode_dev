// Carga de modelos ONNX (YOLOv5 de caracteres) y lectura de metadatos.
// onnxruntime-node no expone custom_metadata_map, así que los metadatos
// (clave 'names' que exporta YOLOv5) se leen del protobuf del archivo:
// ModelProto.metadata_props es el campo 14 (StringStringEntryProto).
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import * as ort from 'onnxruntime-node'

function readVarint(buf, pos) {
  let result = 0
  let shift = 0
  let b
  do {
    if (pos >= buf.length) throw new Error('ONNX: varint fuera de rango')
    b = buf[pos++]
    result += (b & 0x7f) * 2 ** shift
    shift += 7
  } while (b & 0x80)
  return [result, pos]
}

function skipField(buf, pos, wire) {
  if (wire === 0) return readVarint(buf, pos)[1]
  if (wire === 1) return pos + 8
  if (wire === 5) return pos + 4
  throw new Error(`ONNX: wire type no soportado (${wire})`)
}

function parseEntry(buf) {
  let pos = 0
  let key = ''
  let value = ''
  while (pos < buf.length) {
    const [tag, p1] = readVarint(buf, pos)
    const field = Math.floor(tag / 8)
    const wire = tag % 8
    pos = p1
    if (wire === 2) {
      const [len, p2] = readVarint(buf, pos)
      const str = buf.subarray(p2, p2 + len).toString('utf8')
      pos = p2 + len
      if (field === 1) key = str
      else if (field === 2) value = str
    } else {
      pos = skipField(buf, pos, wire)
    }
  }
  return [key, value]
}

// Devuelve un objeto {clave: valor} con los metadata_props del modelo.
export function readOnnxMetadata(buf) {
  const meta = {}
  let pos = 0
  while (pos < buf.length) {
    const [tag, p1] = readVarint(buf, pos)
    const field = Math.floor(tag / 8)
    const wire = tag % 8
    pos = p1
    if (wire === 2) {
      const [len, p2] = readVarint(buf, pos)
      if (field === 14) {
        const [k, v] = parseEntry(buf.subarray(p2, p2 + len))
        meta[k] = v
      }
      pos = p2 + len
    } else {
      pos = skipField(buf, pos, wire)
    }
  }
  return meta
}

const cache = new Map()

// Carga (y cachea) la sesión ONNX y sus metadatos. `modelPath` es la ruta
// al archivo .onnx, indicada por el consumidor del paquete.
export function cargarModelo(modelPath) {
  const abs = path.resolve(modelPath)
  if (!cache.has(abs)) {
    const p = (async () => {
      const buf = await readFile(abs)
      const session = await ort.InferenceSession.create(new Uint8Array(buf), {
        executionProviders: ['cpu'],
      })
      return { session, metadata: readOnnxMetadata(buf), modelPath: abs }
    })()
    cache.set(abs, p)
    p.catch(() => cache.delete(abs))
  }
  return cache.get(abs)
}

// Tamaño de entrada cuadrado del modelo; si la entrada es dinámica usa el
// valor por defecto.
export function tamanoEntrada(session, porDefecto) {
  const shape = session.inputMetadata?.[0]?.shape ?? []
  const h = shape[2]
  const w = shape[3]
  return Number.isInteger(h) && Number.isInteger(w) && h === w ? h : porDefecto
}

export { ort }
