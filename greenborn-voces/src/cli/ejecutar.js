import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { NOTA_HUMANIDAD, modeloPorId, roboticidadDe } from '../catalogo.js'
import {
  VERSION,
  elegirModelo,
  eliminarModelos,
  estado,
  generarWav,
  instalarModelos,
  listarVoces,
} from '../administracion.js'
import { listarModelos } from '../instalar.js'
import { crearBarraProgreso, formatearBytes } from '../progreso.js'
import { resolverDirectorioDatos } from '../rutas.js'
import { modoInteractivo } from './interactivo.js'

const OPCIONES_BOOLEANAS = new Set(['--ayuda', '-h', '--version', '--forzar', '--sin-progreso', '--json', '--instalados'])
const OPCIONES_DE_VALOR = new Set(['--modelo', '-m', '--voz', '--salida', '-o', '--velocidad', '--texto', '--archivo', '--idioma', '--directorio', '--orden'])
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

export function textoAyuda() {
  return `greenborn-voces ${VERSION} — generación de voz local (TTS) para Node.js

Uso:
  greenborn-voces                 (sin parámetros: modo interactivo)
  greenborn-voces <comando> [opciones]

Comandos:
  interactivo
      Abre el menú interactivo (también se abre al invocar sin parámetros).
  modelos [--instalados] [--orden humanidad|id|tamano] [--json]
      Lista el catálogo de modelos con su nivel de humanidad/roboticidad (0-10)
      y cuáles están instalados. Ordena por humanidad (el menos robótico primero).
  voces [--modelo <id>] [--idioma <código>] [--json]
      Lista las voces disponibles (por defecto de todos los modelos).
  instalar <id>... [--forzar]
      Descarga e instala uno o más modelos (con barra de progreso).
  eliminar <id>...
      Borra modelos instalados.
  generar [texto] [--texto <texto>] [--archivo <ruta>] [--modelo <id>]
          [--voz <id>] [--velocidad <n>] [--idioma <código>]
          [--salida <archivo.wav|->]
      Genera audio desde un prompt y lo exporta a WAV (por defecto audio.wav).
      Si no se pasa texto, lee --archivo o la entrada estándar (stdin).
      Si no se indica --modelo, usa el modelo instalado con mayor humanidad.
  estado
      Muestra la versión y el directorio de datos en uso.
  ayuda | --ayuda
  --version

Opciones comunes:
  --directorio <ruta>   Directorio de datos (o variable GREENBORN_VOCES_DIR)
  --idioma <código>     Idioma para modelos multi (Supertonic y Pocket TTS; por defecto es)
  --sin-progreso        No muestra barras de progreso
  --json                Salida legible por máquinas (en modelos y voces)

Humanidad/roboticidad:
  Cada modelo tiene una humanidad estimada de 0 a 10 (roboticidad = 10 - humanidad).
  Supertonic 3 es el menos robótico (9/10); le siguen Kitten TTS 2, Pocket TTS y Kokoro (8/10) y Piper (3-6/10).
  Kitten TTS 2 Mini se instala con su propio entorno Python aislado (requiere Python 3.10+).
  ${NOTA_HUMANIDAD}

Ejemplos:
  greenborn-voces instalar sherpa-onnx-supertonic-3-tts-int8-2026-05-11
  greenborn-voces instalar pocket-tts-multilingue
  greenborn-voces instalar kitten-tts-2-mini-es
  greenborn-voces instalar vits-piper-es_ES-davefx-medium-int8
  greenborn-voces modelos
  greenborn-voces generar "Hola, ¿cómo estás?" --modelo sherpa-onnx-supertonic-3-tts-int8-2026-05-11 --voz F1 -o hola.wav
  greenborn-voces generar "Hello, how are you?" --modelo sherpa-onnx-supertonic-3-tts-int8-2026-05-11 --voz M1 --idioma en -o hello.wav
  greenborn-voces generar "Hola, ¿qué tal?" --modelo pocket-tts-multilingue -o hola.wav
  greenborn-voces generar "Good morning" --modelo pocket-tts-multilingue --idioma en -o hello.wav
  greenborn-voces generar "Hola" --modelo kitten-tts-2-mini-es --voz lucia -o hola.wav
  cat texto.txt | greenborn-voces generar --modelo kokoro-int8-multi-lang-v1_0 --voz ef_dora -o salida.wav
`
}

function contextoDirectorio(opciones, entorno, cwd) {
  return resolverDirectorioDatos({ directorioDatos: opciones.directorio, entorno, cwd })
}

async function comandoModelos(opciones, io) {
  const orden = opciones.orden ?? 'humanidad'
  const filtrada = await listarModelos({
    directorioDatos: io.directorio,
    orden,
    instalados: Boolean(opciones.instalados),
  })
  if (opciones.json) {
    io.stdout.write(JSON.stringify(filtrada.map(({ voces, ...resto }) => ({
      ...resto,
      roboticidad: roboticidadDe(resto),
      voces: voces.length,
    })), null, 2) + '\n')
    return 0
  }
  if (!filtrada.length) {
    io.stdout.write('No hay modelos instalados.\n')
    return 0
  }
  for (const modelo of filtrada) {
    const estado = modelo.instalado ? 'instalado' : 'sin instalar'
    const voces = `${modelo.voces.length} ${modelo.voces.length === 1 ? 'voz' : 'voces'}`
    const humanidad = modelo.humanidad ?? 0
    io.stdout.write(`${modelo.instalado ? '*' : ' '} ${modelo.id}\n`)
    io.stdout.write(`    ${modelo.nombre} — ~${modelo.tamanoMB} MB, ${voces}, ${estado}\n`)
    io.stdout.write(`    Humanidad ${humanidad}/10 · Roboticidad ${roboticidadDe(modelo)}/10\n`)
    io.stdout.write(`    ${modelo.descripcion}\n`)
  }
  io.stdout.write('\n* = instalado. Directorio: ' + io.directorio + '\n')
  io.stdout.write(`${NOTA_HUMANIDAD}\n`)
  return 0
}

async function comandoVoces(opciones, io) {
  const salida = await listarVoces({
    directorioDatos: io.directorio,
    modelo: opciones.modelo,
    idioma: opciones.idioma,
  })
  if (opciones.json) {
    io.stdout.write(JSON.stringify(salida, null, 2) + '\n')
    return 0
  }
  if (!salida.length) {
    io.stdout.write('No hay voces para ese idioma.\n')
    return 0
  }
  for (const entrada of salida) {
    io.stdout.write(`\n${entrada.modelo} — humanidad ${entrada.humanidad}/10 · roboticidad ${entrada.roboticidad}/10${entrada.instalado ? '' : ' (sin instalar)'}\n`)
    for (const voz of entrada.voces) {
      const defecto = voz.id === entrada.vozPorDefecto ? ' (por defecto)' : ''
      const idioma = voz.idioma === 'multi'
        ? `multi (${voz.idiomas?.length ?? 31} idiomas)`
        : (voz.idiomas?.length > 1 ? voz.idiomas.join(', ') : voz.idioma)
      io.stdout.write(`  ${voz.id.padEnd(18)} ${voz.nombre.padEnd(12)} ${voz.genero.padEnd(10)} ${idioma}${defecto}\n`)
    }
  }
  return 0
}

async function comandoInstalar(opciones, argumentos, io) {
  const resultados = await instalarModelos(argumentos, {
    directorioDatos: io.directorio,
    forzar: Boolean(opciones.forzar),
    silencioso: Boolean(opciones['sin-progreso']),
  })
  for (const resultado of resultados) {
    io.stdout.write(resultado.yaInstalado
      ? `${resultado.id} ya estaba instalado en ${resultado.carpeta}\n`
      : `${resultado.id} instalado en ${resultado.carpeta}\n`)
  }
  return 0
}

async function comandoEliminar(argumentos, io) {
  const resultados = await eliminarModelos(argumentos, { directorioDatos: io.directorio })
  for (const resultado of resultados) {
    io.stdout.write(resultado.eliminado ? `${resultado.id} eliminado\n` : `${resultado.id} no estaba instalado\n`)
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

async function comandoGenerar(opciones, argumentos, io) {
  const texto = (await leerTexto(opciones, argumentos, io)).trim()
  if (!texto) throw new Error('El texto (prompt) está vacío')
  const idModelo = await elegirModelo({
    modelo: opciones.modelo,
    voz: opciones.voz,
    directorioDatos: io.directorio,
  })
  const modelo = modeloPorId(idModelo)
  const velocidad = opciones.velocidad !== undefined ? Number(opciones.velocidad) : 1
  const salida = opciones.salida ?? 'audio.wav'
  const barras = crearBarraProgreso({ salida: io.stderr, activa: !opciones['sin-progreso'] && salida !== '-' })
  io.stderr.write(`Generando con ${modelo.nombre} (humanidad ${modelo.humanidad}/10)…\n`)
  let resultado
  try {
    resultado = await generarWav({
      texto,
      modelo: idModelo,
      voz: opciones.voz,
      velocidad,
      idioma: opciones.idioma,
      salida,
      directorioDatos: io.directorio,
      cwd: io.cwd,
      alProgresar: (info) => {
        if (info.etapa === 'generando') {
          barras.actualizar(info.fraccion, info.voz ?? 'sintetizando')
        }
      },
    })
  } finally {
    barras.terminar()
  }
  if (salida === '-') {
    io.stdout.write(resultado.contenido)
    return 0
  }
  if (opciones.json) {
    io.stdout.write(JSON.stringify({
      archivo: resultado.archivo,
      bytes: resultado.bytes,
      duracion: resultado.duracion,
      modelo: resultado.modelo,
      voz: resultado.voz,
      frecuenciaMuestreo: resultado.frecuenciaMuestreo,
    }) + '\n')
  } else {
    io.stdout.write(`Audio exportado: ${resultado.archivo} (${resultado.duracion.toFixed(2)} s, ${formatearBytes(resultado.bytes)})\n`)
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
  if (argv.length === 0 && stdin.isTTY) {
    const directorio = resolverDirectorioDatos({ entorno, cwd })
    return modoInteractivo({ stdout, stderr, stdin, cwd, entorno, directorio })
  }
  const { comando, argumentos, opciones } = analizarArgumentos(argv)
  if (opciones.version) {
    stdout.write(`${VERSION}\n`)
    return 0
  }
  if (comando === 'ayuda' || comando === 'help' || opciones.ayuda) {
    stdout.write(textoAyuda())
    return 0
  }
  const io = { stdout, stderr, stdin, cwd, directorio: contextoDirectorio(opciones, entorno, cwd) }
  switch (comando) {
    case 'interactivo': return modoInteractivo(io)
    case 'modelos': return comandoModelos(opciones, io)
    case 'voces': return comandoVoces(opciones, io)
    case 'instalar': return comandoInstalar(opciones, argumentos, io)
    case 'eliminar': return comandoEliminar(argumentos, io)
    case 'generar': return comandoGenerar(opciones, argumentos, io)
    case 'estado': {
      const info = await estado({ directorioDatos: io.directorio })
      stdout.write(`greenborn-voces ${info.version}\nDirectorio de datos: ${info.directorioDatos}\n`)
      return 0
    }
    default:
      throw new Error(`Comando desconocido: ${comando}. Ver "greenborn-voces --ayuda"`)
  }
}
