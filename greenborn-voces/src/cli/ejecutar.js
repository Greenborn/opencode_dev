import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { CATALOGO, MODELO_POR_DEFECTO, modeloPorId } from '../catalogo.js'
import { eliminarModelo, instalarModelo, listarInstalados, listarModelos } from '../instalar.js'
import { crearMotor } from '../motor.js'
import { crearBarraProgreso, formatearBytes } from '../progreso.js'
import { resolverDirectorioDatos } from '../rutas.js'
import { codificarWav } from '../wav.js'

const require = createRequire(import.meta.url)
const VERSION = require('../../package.json').version

const OPCIONES_BOOLEANAS = new Set(['--ayuda', '-h', '--version', '--forzar', '--sin-progreso', '--json', '--instalados'])
const OPCIONES_DE_VALOR = new Set(['--modelo', '-m', '--voz', '--salida', '-o', '--velocidad', '--texto', '--archivo', '--idioma', '--directorio'])
const ALIAS = { '-h': '--ayuda', '-m': '--modelo', '-o': '--salida' }

export function analizarArgumentos(argv) {
  const posicionales = []
  const opciones = {}
  for (let i = 0; i < argv.length; i++) {
    const argumento = argv[i]
    if (argumento === '--') {
      posicionales.push(...argv.slice(i + 1))
      break
    }
    if (argumento.startsWith('--') && argumento.includes('=')) {
      const [nombre, ...resto] = argumento.split('=')
      if (!OPCIONES_DE_VALOR.has(nombre)) throw new Error(`Opción desconocida: ${nombre}`)
      opciones[nombre.slice(2)] = resto.join('=')
      continue
    }
    if (OPCIONES_BOOLEANAS.has(argumento)) {
      const nombre = ALIAS[argumento] ?? argumento
      opciones[nombre.slice(2)] = true
      continue
    }
    if (OPCIONES_DE_VALOR.has(argumento)) {
      const nombre = ALIAS[argumento] ?? argumento
      const valor = argv[++i]
      if (valor === undefined) throw new Error(`Falta el valor de ${argumento}`)
      opciones[nombre.slice(2)] = valor
      continue
    }
    if (argumento.startsWith('-') && argumento !== '-') throw new Error(`Opción desconocida: ${argumento}`)
    posicionales.push(argumento)
  }
  const [comando = 'ayuda', ...resto] = posicionales
  return { comando, argumentos: resto, opciones }
}

function ayuda() {
  return `greenborn-voces ${VERSION} — generación de voz local (TTS) para Node.js

Uso:
  greenborn-voces <comando> [opciones]

Comandos:
  modelos [--instalados] [--json]
      Lista el catálogo de modelos y cuáles están instalados.
  voces [--modelo <id>] [--idioma <código>] [--json]
      Lista las voces disponibles (por defecto de todos los modelos).
  instalar <id>... [--forzar]
      Descarga e instala uno o más modelos (con barra de progreso).
  eliminar <id>...
      Borra modelos instalados.
  generar [texto] [--texto <texto>] [--archivo <ruta>] [--modelo <id>]
          [--voz <id>] [--velocidad <n>] [--salida <archivo.wav|->]
      Genera audio desde un prompt y lo exporta a WAV (por defecto audio.wav).
      Si no se pasa texto, lee --archivo o la entrada estándar (stdin).
  estado
      Muestra la versión y el directorio de datos en uso.
  ayuda | --ayuda
  --version

Opciones comunes:
  --directorio <ruta>   Directorio de datos (o variable GREENBORN_VOCES_DIR)
  --sin-progreso        No muestra barras de progreso
  --json                Salida legible por máquinas (en modelos y voces)

Ejemplos:
  greenborn-voces instalar vits-piper-es_ES-davefx-medium-int8
  greenborn-voces instalar kokoro-int8-multi-lang-v1_0
  greenborn-voces generar "Hola, ¿cómo estás?" --modelo kokoro-int8-multi-lang-v1_0 --voz ef_dora -o hola.wav
  cat texto.txt | greenborn-voces generar --modelo vits-piper-es_ES-carlfm-x_low-int8 -o salida.wav
`
}

function contextoDirectorio(opciones, entorno, cwd) {
  return resolverDirectorioDatos({ directorioDatos: opciones.directorio, entorno, cwd })
}

async function comandoModelos(opciones, io) {
  const lista = await listarModelos({ directorioDatos: io.directorio })
  const filtrada = opciones.instalados ? lista.filter((modelo) => modelo.instalado) : lista
  if (opciones.json) {
    io.stdout.write(JSON.stringify(filtrada.map(({ voces, ...resto }) => ({ ...resto, voces: voces.length })), null, 2) + '\n')
    return 0
  }
  if (!filtrada.length) {
    io.stdout.write('No hay modelos instalados.\n')
    return 0
  }
  for (const modelo of filtrada) {
    const estado = modelo.instalado ? 'instalado' : 'sin instalar'
    const voces = `${modelo.voces.length} ${modelo.voces.length === 1 ? 'voz' : 'voces'}`
    io.stdout.write(`${modelo.instalado ? '*' : ' '} ${modelo.id}\n`)
    io.stdout.write(`    ${modelo.nombre} — ~${modelo.tamanoMB} MB, ${voces}, ${estado}\n`)
    io.stdout.write(`    ${modelo.descripcion}\n`)
  }
  io.stdout.write('\n* = instalado. Directorio: ' + io.directorio + '\n')
  return 0
}

async function comandoVoces(opciones, io) {
  let modelos = CATALOGO
  if (opciones.modelo) {
    const modelo = modeloPorId(opciones.modelo)
    if (!modelo) throw new Error(`Modelo desconocido: ${opciones.modelo}. Ver "greenborn-voces modelos"`)
    modelos = [modelo]
  }
  const instalados = new Set((await listarInstalados({ directorioDatos: io.directorio })).map((modelo) => modelo.id))
  const salida = modelos.map((modelo) => ({
    modelo: modelo.id,
    instalado: instalados.has(modelo.id),
    vozPorDefecto: modelo.vozPorDefecto,
    voces: modelo.voces.filter((voz) => !opciones.idioma || voz.idioma === opciones.idioma || voz.idioma.startsWith(`${opciones.idioma}-`)),
  })).filter((entrada) => entrada.voces.length)
  if (opciones.json) {
    io.stdout.write(JSON.stringify(salida, null, 2) + '\n')
    return 0
  }
  for (const entrada of salida) {
    io.stdout.write(`\n${entrada.modelo}${entrada.instalado ? '' : ' (sin instalar)'}\n`)
    for (const voz of entrada.voces) {
      const defecto = voz.id === entrada.vozPorDefecto ? ' (por defecto)' : ''
      io.stdout.write(`  ${voz.id.padEnd(18)} ${voz.nombre.padEnd(12)} ${voz.genero.padEnd(10)} ${voz.idioma}${defecto}\n`)
    }
  }
  return 0
}

async function comandoInstalar(opciones, argumentos, io) {
  if (!argumentos.length) throw new Error('Falta el id del modelo. Ver "greenborn-voces modelos"')
  for (const id of argumentos) {
    const resultado = await instalarModelo(id, {
      directorioDatos: io.directorio,
      forzar: Boolean(opciones.forzar),
      silencioso: Boolean(opciones['sin-progreso']),
    })
    io.stdout.write(resultado.yaInstalado
      ? `${id} ya estaba instalado en ${resultado.carpeta}\n`
      : `${id} instalado en ${resultado.carpeta}\n`)
  }
  return 0
}

async function comandoEliminar(argumentos, io) {
  if (!argumentos.length) throw new Error('Falta el id del modelo a eliminar')
  for (const id of argumentos) {
    const eliminado = await eliminarModelo(id, { directorioDatos: io.directorio })
    io.stdout.write(eliminado ? `${id} eliminado\n` : `${id} no estaba instalado\n`)
  }
  return 0
}

async function leerTexto(opciones, argumentos, io) {
  if (opciones.texto !== undefined) return opciones.texto
  if (argumentos.length) return argumentos.join(' ')
  if (opciones.archivo) return readFile(resolve(io.cwd, opciones.archivo), 'utf8')
  if (!io.stdin.isTTY) {
    const trozos = []
    for await (const trozo of io.stdin) trozos.push(trozo)
    return Buffer.concat(trozos.map((t) => (Buffer.isBuffer(t) ? t : Buffer.from(String(t))))).toString('utf8')
  }
  throw new Error('Falta el texto: pasalo como argumento, con --texto, --archivo o por stdin')
}

async function elegirModelo(opciones, io) {
  const instalados = await listarInstalados({ directorioDatos: io.directorio })
  if (opciones.modelo) {
    if (!modeloPorId(opciones.modelo)) throw new Error(`Modelo desconocido: ${opciones.modelo}. Ver "greenborn-voces modelos"`)
    return opciones.modelo
  }
  if (opciones.voz) {
    const voz = String(opciones.voz).toLowerCase()
    const conVoz = instalados.find((modelo) => modelo.voces.some((v) => v.id.toLowerCase() === voz))
    if (conVoz) return conVoz.id
  }
  if (!instalados.length) {
    throw new Error('No hay modelos instalados. Instalá uno con: greenborn-voces instalar vits-piper-es_ES-davefx-medium-int8')
  }
  if (instalados.length === 1) return instalados[0].id
  const porDefecto = instalados.find((modelo) => modelo.id === MODELO_POR_DEFECTO)
  if (porDefecto) return porDefecto.id
  if (opciones.voz) {
    const enCatalogo = CATALOGO.find((modelo) => modelo.voces.some((v) => v.id.toLowerCase() === String(opciones.voz).toLowerCase()))
    if (enCatalogo) throw new Error(`La voz ${opciones.voz} pertenece a ${enCatalogo.id}, que no está instalado`)
  }
  throw new Error(`Hay varios modelos instalados (${instalados.map((m) => m.id).join(', ')}). Indicá --modelo`)
}

async function comandoGenerar(opciones, argumentos, io) {
  const texto = (await leerTexto(opciones, argumentos, io)).trim()
  if (!texto) throw new Error('El texto (prompt) está vacío')
  const idModelo = await elegirModelo(opciones, io)
  const motor = await crearMotor({ modelo: idModelo, directorioDatos: io.directorio })
  const velocidad = opciones.velocidad !== undefined ? Number(opciones.velocidad) : 1
  const salida = opciones.salida ?? 'audio.wav'
  const barras = crearBarraProgreso({ salida: io.stderr, activa: !opciones['sin-progreso'] && salida !== '-' })
  io.stderr.write(`Generando con ${motor.modelo.nombre}…\n`)
  let audio
  try {
    audio = await motor.generar({
      texto,
      voz: opciones.voz,
      velocidad,
      alProgresar: (info) => {
        if (info.etapa === 'generando') {
          barras.actualizar(info.fraccion, info.voz ?? 'sintetizando')
        }
      },
    })
  } finally {
    barras.terminar()
  }
  const contenido = codificarWav(audio.muestras, audio.frecuenciaMuestreo)
  if (salida === '-') {
    io.stdout.write(contenido)
    return 0
  }
  const ruta = resolve(io.cwd, salida)
  await mkdir(dirname(ruta), { recursive: true })
  await writeFile(ruta, contenido)
  if (opciones.json) {
    io.stdout.write(JSON.stringify({
      archivo: ruta,
      bytes: contenido.length,
      duracion: Number(audio.duracion.toFixed(2)),
      modelo: audio.modelo,
      voz: audio.voz,
      frecuenciaMuestreo: audio.frecuenciaMuestreo,
    }) + '\n')
  } else {
    io.stdout.write(`Audio exportado: ${ruta} (${audio.duracion.toFixed(2)} s, ${formatearBytes(contenido.length)})\n`)
  }
  return 0
}

export async function ejecutar(argv, {
  stdout = process.stdout,
  stderr = process.stderr,
  stdin = process.stdin,
  entorno = process.env,
  cwd = process.cwd(),
} = {}) {
  const { comando, argumentos, opciones } = analizarArgumentos(argv)
  if (opciones.version) {
    stdout.write(`${VERSION}\n`)
    return 0
  }
  if (comando === 'ayuda' || comando === 'help' || opciones.ayuda) {
    stdout.write(ayuda())
    return 0
  }
  const io = { stdout, stderr, stdin, cwd, directorio: contextoDirectorio(opciones, entorno, cwd) }
  switch (comando) {
    case 'modelos': return comandoModelos(opciones, io)
    case 'voces': return comandoVoces(opciones, io)
    case 'instalar': return comandoInstalar(opciones, argumentos, io)
    case 'eliminar': return comandoEliminar(argumentos, io)
    case 'generar': return comandoGenerar(opciones, argumentos, io)
    case 'estado':
      stdout.write(`greenborn-voces ${VERSION}\nDirectorio de datos: ${io.directorio}\n`)
      return 0
    default:
      throw new Error(`Comando desconocido: ${comando}. Ver "greenborn-voces --ayuda"`)
  }
}
