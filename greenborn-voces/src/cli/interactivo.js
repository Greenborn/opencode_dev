import { createInterface } from 'node:readline/promises'
import { NOTA_HUMANIDAD, ordenarPorHumanidad, roboticidadDe } from '../catalogo.js'
import { listarInstalados, listarModelos } from '../instalar.js'
import { ejecutar } from './ejecutar.js'

function linea(io, texto = '') {
  io.stdout.write(`${texto}\n`)
}

function listarNumerado(io, modelos) {
  modelos.forEach((modelo, indice) => {
    const marca = modelo.instalado ? '*' : ' '
    const humanidad = modelo.humanidad ?? 0
    linea(io, `  ${indice + 1}) ${marca} ${modelo.id} — ${modelo.nombre} (~${modelo.tamanoMB} MB) · humanidad ${humanidad}/10 (roboticidad ${roboticidadDe(modelo)}/10)`)
  })
}

function elegirDeLista(entrada, modelos) {
  if (!entrada) return null
  if (/^\d+$/.test(entrada)) {
    const indice = Number(entrada) - 1
    return modelos[indice] ?? null
  }
  return modelos.find((modelo) => modelo.id === entrada) ?? null
}

async function instalar(io, preguntar) {
  const modelos = ordenarPorHumanidad(await listarModelos({ directorioDatos: io.directorio }))
  linea(io, '\nModelos disponibles (ordenados del menos robótico al más robótico):')
  listarNumerado(io, modelos)
  linea(io, NOTA_HUMANIDAD)
  const entrada = await preguntar('\nNúmero o id del modelo a instalar (Enter para cancelar): ')
  if (entrada === null) return
  if (!entrada) return
  const modelo = elegirDeLista(entrada, modelos)
  if (!modelo) {
    linea(io, `Modelo desconocido: ${entrada}`)
    return
  }
  await ejecutar(['instalar', modelo.id, '--directorio', io.directorio], io)
}

async function voces(io, preguntar) {
  const modelos = ordenarPorHumanidad(await listarModelos({ directorioDatos: io.directorio }))
  linea(io, '\nModelos (el primero es el menos robótico):')
  listarNumerado(io, modelos)
  const entrada = await preguntar('\nNúmero o id del modelo (Enter para ver todas las voces): ')
  if (entrada === null) return
  const argumentos = ['voces', '--directorio', io.directorio]
  if (entrada) {
    const modelo = elegirDeLista(entrada, modelos)
    if (!modelo) {
      linea(io, `Modelo desconocido: ${entrada}`)
      return
    }
    argumentos.push('--modelo', modelo.id)
  }
  await ejecutar(argumentos, io)
}

async function generar(io, preguntar) {
  const instalados = ordenarPorHumanidad(await listarInstalados({ directorioDatos: io.directorio }))
  if (!instalados.length) {
    linea(io, '\nNo hay modelos instalados. Elegí la opción 1 para instalar uno.')
    return
  }
  let modelo = instalados[0]
  linea(io, '\nModelos instalados (del menos robótico al más robótico):')
  listarNumerado(io, instalados)
  const entrada = await preguntar(`\nModelo para generar (Enter = ${modelo.id}): `)
  if (entrada === null) return
  if (entrada) {
    const elegido = elegirDeLista(entrada, instalados)
    if (!elegido) {
      linea(io, `Modelo desconocido: ${entrada}`)
      return
    }
    modelo = elegido
  }
  linea(io, `\nModelo: ${modelo.id} — humanidad ${modelo.humanidad}/10 · roboticidad ${roboticidadDe(modelo)}/10`)
  linea(io, `Voces: ${modelo.voces.map((voz) => `${voz.id} (${voz.idioma === 'multi' ? 'multi' : (voz.idiomas?.length > 1 ? voz.idiomas.join('/') : voz.idioma)}, ${voz.genero})`).join(', ')}`)
  const vozEntrada = await preguntar(`Voz (Enter = ${modelo.vozPorDefecto}): `)
  if (vozEntrada === null) return
  const voz = vozEntrada || modelo.vozPorDefecto
  const vozElegida = modelo.voces.find((v) => v.id.toLowerCase() === voz.toLowerCase())
  if (!vozElegida) {
    linea(io, `Voz desconocida: ${voz}`)
    return
  }
  let texto = ''
  while (!texto) {
    const entrada = await preguntar('\nTexto a sintetizar: ')
    if (entrada === null) return
    texto = entrada.trim()
    if (!texto) linea(io, 'El texto no puede estar vacío.')
  }
  let idioma = ''
  if (modelo.voces.some((v) => v.idioma === 'multi')) {
    const idiomaEntrada = await preguntar('Idioma (Enter = es): ')
    if (idiomaEntrada === null) return
    idioma = idiomaEntrada || 'es'
  } else if (modelo.tipo === 'pocket' && vozElegida.idiomas?.length > 1) {
    const idiomaEntrada = await preguntar(`Idioma (${vozElegida.idiomas.join('/')}, Enter = ${vozElegida.idiomas[0]}): `)
    if (idiomaEntrada === null) return
    idioma = idiomaEntrada || vozElegida.idiomas[0]
  }
  const velocidadEntrada = await preguntar('Velocidad (Enter = 1): ')
  if (velocidadEntrada === null) return
  const velocidad = velocidadEntrada ? Number(velocidadEntrada) : 1
  if (!Number.isFinite(velocidad) || velocidad <= 0) {
    linea(io, `Velocidad inválida: ${velocidadEntrada}`)
    return
  }
  const salidaEntrada = await preguntar('Archivo de salida (Enter = audio.wav): ')
  if (salidaEntrada === null) return
  const salida = salidaEntrada || 'audio.wav'
  const argumentos = [
    'generar', '--texto', texto,
    '--modelo', modelo.id,
    '--voz', voz,
    '--velocidad', String(velocidad),
    ...(idioma ? ['--idioma', idioma] : []),
    '--salida', salida,
    '--directorio', io.directorio,
  ]
  await ejecutar(argumentos, io)
}

async function eliminar(io, preguntar) {
  const instalados = ordenarPorHumanidad(await listarInstalados({ directorioDatos: io.directorio }))
  if (!instalados.length) {
    linea(io, '\nNo hay modelos instalados.')
    return
  }
  linea(io, '\nModelos instalados:')
  listarNumerado(io, instalados)
  const entrada = await preguntar('\nNúmero o id del modelo a eliminar (Enter para cancelar): ')
  if (entrada === null || !entrada) return
  const modelo = elegirDeLista(entrada, instalados)
  if (!modelo) {
    linea(io, `Modelo desconocido: ${entrada}`)
    return
  }
  const confirmacion = await preguntar(`¿Eliminar ${modelo.id}? [s/N]: `)
  if (confirmacion === null) return
  if (!/^s[ií]?$/i.test(confirmacion)) {
    linea(io, 'Cancelado.')
    return
  }
  await ejecutar(['eliminar', modelo.id, '--directorio', io.directorio], io)
}

export async function modoInteractivo(io) {
  const rl = createInterface({ input: io.stdin, output: io.stdout, terminal: Boolean(io.stdin.isTTY) })
  const lineas = rl[Symbol.asyncIterator]()
  let fin = false
  const preguntar = async (texto) => {
    if (fin) return null
    io.stdout.write(texto)
    const { value, done } = await lineas.next()
    if (done) {
      fin = true
      io.stdout.write('\n')
      return null
    }
    if (!io.stdin.isTTY) io.stdout.write('\n')
    return String(value).trim()
  }
  try {
    linea(io, '')
    linea(io, 'greenborn-voces — modo interactivo')
    linea(io, `Directorio de datos: ${io.directorio}`)
    for (;;) {
      linea(io, '')
      linea(io, '1) Instalar un modelo')
      linea(io, '2) Ver voces')
      linea(io, '3) Generar audio (WAV) — por defecto usa el modelo instalado menos robótico')
      linea(io, '4) Ver modelos instalados')
      linea(io, '5) Eliminar un modelo')
      linea(io, '6) Ayuda')
      linea(io, '0) Salir')
      const opcion = await preguntar('Opción: ')
      if (opcion === null) break
      if (opcion === '0' || opcion.toLowerCase() === 'salir' || opcion.toLowerCase() === 'q') break
      try {
        if (opcion === '1') await instalar(io, preguntar)
        else if (opcion === '2') await voces(io, preguntar)
        else if (opcion === '3') await generar(io, preguntar)
        else if (opcion === '4') await ejecutar(['modelos', '--instalados', '--directorio', io.directorio], io)
        else if (opcion === '5') await eliminar(io, preguntar)
        else if (opcion === '6') await ejecutar(['ayuda'], io)
        else if (opcion === '') {
          // Enter vacío: vuelve a mostrar el menú.
        } else linea(io, `Opción inválida: ${opcion}`)
      } catch (error) {
        linea(io, `\nError: ${error?.message ?? error}`)
      }
    }
    linea(io, '\nHasta luego.')
  } finally {
    rl.close()
  }
  return 0
}
