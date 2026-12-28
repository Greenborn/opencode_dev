import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { CATALOGO, modeloPorId, ordenarPorHumanidad, roboticidadDe } from './catalogo.js'
import { eliminarModelo, instalarModelo, listarInstalados } from './instalar.js'
import { crearMotor } from './motor.js'
import { resolverDirectorioDatos } from './rutas.js'
import { codificarWav } from './wav.js'

const require = createRequire(import.meta.url)
export const VERSION = require('../package.json').version

export async function estado({ directorioDatos, entorno, cwd } = {}) {
  return {
    version: VERSION,
    directorioDatos: resolverDirectorioDatos({ directorioDatos, entorno, cwd }),
  }
}

export async function listarVoces({ directorioDatos, modelo, idioma } = {}) {
  const directorio = resolverDirectorioDatos({ directorioDatos })
  let modelos = ordenarPorHumanidad(CATALOGO)
  if (modelo) {
    const encontrado = modeloPorId(modelo)
    if (!encontrado) throw new Error(`Modelo desconocido: ${modelo}. Ver "greenborn-voces modelos"`)
    modelos = [encontrado]
  }
  const instalados = new Set((await listarInstalados({ directorioDatos: directorio })).map((m) => m.id))
  return modelos.map((entrada) => ({
    modelo: entrada.id,
    instalado: instalados.has(entrada.id),
    humanidad: entrada.humanidad,
    roboticidad: roboticidadDe(entrada),
    vozPorDefecto: entrada.vozPorDefecto,
    voces: entrada.voces.filter((voz) => !idioma
      || voz.idioma === idioma
      || voz.idioma.startsWith(`${idioma}-`)
      || voz.idiomas?.includes(idioma)),
  })).filter((entrada) => entrada.voces.length)
}

export async function instalarModelos(ids, opciones = {}) {
  const lista = Array.isArray(ids) ? ids : [ids]
  if (!lista.length || lista.some((id) => !id)) {
    throw new Error('Falta el id del modelo. Ver "greenborn-voces modelos"')
  }
  const resultados = []
  for (const id of lista) resultados.push(await instalarModelo(id, opciones))
  return resultados
}

export async function eliminarModelos(ids, opciones = {}) {
  const lista = Array.isArray(ids) ? ids : [ids]
  if (!lista.length || lista.some((id) => !id)) {
    throw new Error('Falta el id del modelo a eliminar')
  }
  const resultados = []
  for (const id of lista) {
    resultados.push({ id, eliminado: await eliminarModelo(id, opciones) })
  }
  return resultados
}

export async function elegirModelo({ modelo, voz, directorioDatos, entorno, cwd } = {}) {
  const directorio = resolverDirectorioDatos({ directorioDatos, entorno, cwd })
  if (modelo) {
    if (!modeloPorId(modelo)) throw new Error(`Modelo desconocido: ${modelo}. Ver "greenborn-voces modelos"`)
    return modelo
  }
  const instalados = await listarInstalados({ directorioDatos: directorio })
  const vozBuscada = voz ? String(voz).toLowerCase() : null
  const conVoz = vozBuscada
    ? instalados.find((entrada) => entrada.voces.some((v) => v.id.toLowerCase() === vozBuscada))
    : null
  if (conVoz) return conVoz.id
  if (!instalados.length) {
    throw new Error('No hay modelos instalados. Instalá uno con: greenborn-voces instalar vits-piper-es_ES-davefx-medium-int8')
  }
  if (instalados.length === 1) return instalados[0].id
  if (vozBuscada) {
    const enCatalogo = CATALOGO.find((entrada) => entrada.voces.some((v) => v.id.toLowerCase() === vozBuscada))
    if (enCatalogo) throw new Error(`La voz ${voz} pertenece a ${enCatalogo.id}, que no está instalado`)
  }
  const masHumano = ordenarPorHumanidad(instalados)[0]
  if (masHumano) return masHumano.id
  throw new Error(`Hay varios modelos instalados (${instalados.map((m) => m.id).join(', ')}). Indicá modelo`)
}

export async function leerTexto({ texto, archivo, cwd = process.cwd() } = {}) {
  if (texto !== undefined && texto !== null) return String(texto)
  if (archivo) return readFile(resolve(cwd, archivo), 'utf8')
  throw new Error('Falta el texto: pasalo con texto o archivo')
}

export async function generarAudio({
  texto,
  archivo,
  modelo,
  voz,
  velocidad = 1,
  idioma,
  normalizar = true,
  directorioDatos,
  entorno,
  cwd,
  hilos,
  proveedor,
  debug,
  alProgresar,
} = {}) {
  const contenidoTexto = (await leerTexto({ texto, archivo, cwd })).trim()
  if (!contenidoTexto) throw new Error('El texto (prompt) está vacío')
  const directorio = resolverDirectorioDatos({ directorioDatos, entorno, cwd })
  const idModelo = await elegirModelo({ modelo, voz, directorioDatos: directorio })
  const motor = await crearMotor({
    modelo: idModelo,
    directorioDatos: directorio,
    ...(hilos !== undefined ? { hilos } : {}),
    ...(proveedor !== undefined ? { proveedor } : {}),
    ...(debug !== undefined ? { debug } : {}),
  })
  try {
    return await motor.generar({
      texto: contenidoTexto,
      voz,
      velocidad: Number(velocidad),
      idioma,
      normalizar,
      alProgresar,
    })
  } finally {
    motor.cerrar()
  }
}

export async function generarWav({ salida = 'audio.wav', cwd, ...opciones } = {}) {
  const audio = await generarAudio({ ...opciones, cwd })
  const contenido = codificarWav(audio.muestras, audio.frecuenciaMuestreo)
  let archivo = null
  if (salida !== '-') {
    archivo = resolve(cwd ?? process.cwd(), salida)
    await mkdir(dirname(archivo), { recursive: true })
    await writeFile(archivo, contenido)
  }
  return {
    archivo,
    salida,
    bytes: contenido.length,
    duracion: Number(audio.duracion.toFixed(2)),
    modelo: audio.modelo,
    voz: audio.voz,
    frecuenciaMuestreo: audio.frecuenciaMuestreo,
    contenido,
  }
}
