#!/usr/bin/env node
// Página local para ver las publicaciones pendientes y publicarlas.
//   node scripts/publicaciones-cli.mjs [--no-abrir] [--port <n>]
import { spawn } from 'node:child_process'
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { paquetes, RAIZ, relevar } from './publicaciones.mjs'

const AYUDA = `Uso: node scripts/publicaciones-cli.mjs [opciones]

Levanta una página local (solo 127.0.0.1) con las publicaciones pendientes y permite
verificarlas y publicarlas con scripts/publicar-paquete.sh. Se detiene con Ctrl+C.

Opciones:
  --no-abrir    no abrir el navegador; solo imprimir el enlace
  --port <n>    puerto a usar (por defecto, uno libre)
  --help        mostrar esta ayuda`

function leerOpciones() {
  const { values } = parseArgs({
    options: { 'no-abrir': { type: 'boolean' }, port: { type: 'string' }, help: { type: 'boolean' } },
  })
  let puerto = 0 // 0: el sistema asigna un puerto libre
  if (values.port !== undefined) {
    puerto = Number(values.port)
    if (!/^\d+$/.test(values.port) || puerto < 1 || puerto > 65535) throw new Error(`Puerto inválido: ${values.port}`)
  }
  return { puerto, abrir: values['no-abrir'] !== true, ayuda: values.help === true }
}

let opciones
try {
  opciones = leerOpciones()
} catch (error) {
  console.error(`${error.message}\n\n${AYUDA}`)
  process.exit(2)
}
if (opciones.ayuda) {
  console.log(AYUDA)
  process.exit(0)
}

const TOKEN = randomBytes(24).toString('hex')
const PAGINA = readFileSync(join(RAIZ, 'scripts', 'publicaciones-cli.html'))
const SCRIPT = join(RAIZ, 'scripts', 'publicar-paquete.sh')

// Última verificación o publicación; solo puede haber una en curso.
let trabajo = null

class ErrorHttp extends Error {
  constructor(codigo, mensaje) {
    super(mensaje)
    this.codigo = codigo
  }
}

function iniciarTrabajo(tipo, dir) {
  const args = tipo === 'verificar' ? [dir, '--dry-run'] : [dir, '--si']
  const actual = { id: randomBytes(8).toString('hex'), tipo, dir, salida: '', terminado: false, codigo: null }
  trabajo = actual
  const agregar = (texto) => {
    actual.salida += texto
    process.stdout.write(texto)
  }
  const terminar = (codigo) => {
    actual.codigo = codigo
    actual.terminado = true
  }
  console.log(`\n$ publicar-paquete.sh ${args.join(' ')}`)
  // Sin terminal de entrada: si git pidiera credenciales debe fallar en vez de quedar esperando.
  const hijo = spawn(SCRIPT, args, { cwd: RAIZ, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } })
  for (const flujo of [hijo.stdout, hijo.stderr]) flujo.setEncoding('utf8').on('data', agregar)
  hijo.on('error', (error) => {
    console.error('No se pudo ejecutar el script de publicación:', error)
    agregar(`ERROR: no se pudo ejecutar el script: ${error.message}\n`)
    terminar(-1)
  })
  hijo.on('close', (codigo, senal) => {
    if (actual.terminado) return
    if (senal) agregar(`ERROR: el script terminó por la señal ${senal}\n`)
    console.log(`publicar-paquete.sh terminó con código ${codigo}`)
    terminar(codigo ?? -1)
  })
  return actual
}

async function leerJson(req) {
  if (req.headers['content-type'] !== 'application/json') throw new ErrorHttp(415, 'Se esperaba Content-Type application/json')
  let texto = ''
  for await (const parte of req.setEncoding('utf8')) {
    texto += parte
    if (texto.length > 2000) throw new ErrorHttp(413, 'Cuerpo demasiado grande')
  }
  let datos
  try {
    datos = JSON.parse(texto)
  } catch (error) {
    throw new ErrorHttp(400, `JSON inválido: ${error.message}`)
  }
  if (datos === null || typeof datos !== 'object') throw new ErrorHttp(400, 'Se esperaba un objeto JSON')
  return datos
}

function responder(res, codigo, tipo, cuerpo) {
  res.writeHead(codigo, {
    'Content-Type': `${tipo}; charset=utf-8`,
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'",
  })
  res.end(cuerpo)
}
const json = (res, codigo, datos) => responder(res, codigo, 'application/json', JSON.stringify(datos))

function tokenValido(recibido) {
  if (typeof recibido !== 'string') return false
  const a = Buffer.from(recibido)
  const b = Buffer.from(TOKEN)
  return a.length === b.length && timingSafeEqual(a, b)
}

async function atender(req, res) {
  const { port } = servidor.address()
  // Rechazar otros Host evita el acceso desde otra web mediante DNS rebinding.
  if (![`127.0.0.1:${port}`, `localhost:${port}`].includes(req.headers.host)) throw new ErrorHttp(403, 'Host no permitido')
  const { pathname } = new URL(req.url, `http://127.0.0.1:${port}`)
  const ruta = `${req.method} ${pathname}`

  if (ruta === 'GET /') return responder(res, 200, 'text/html', PAGINA)
  if (!pathname.startsWith('/api/')) throw new ErrorHttp(404, 'No encontrado')
  if (!tokenValido(req.headers['x-token'])) throw new ErrorHttp(401, 'Token inválido: usar el enlace que imprimió el CLI')

  if (ruta === 'GET /api/estado') return json(res, 200, { paquetes: await relevar() })
  if (ruta === 'GET /api/trabajo') return json(res, 200, { trabajo })
  if (ruta === 'POST /api/verificar' || ruta === 'POST /api/publicar') {
    const tipo = pathname.slice('/api/'.length)
    const { dir, version } = await leerJson(req)
    if (typeof dir !== 'string') throw new ErrorHttp(400, 'Falta la carpeta (dir)')
    const paquete = paquetes().find((p) => p.workflow && p.dir === dir)
    if (!paquete) throw new ErrorHttp(400, 'La carpeta no es un paquete con workflow de publicación')
    if (tipo === 'publicar') {
      if (typeof version !== 'string') throw new ErrorHttp(400, 'Falta la versión confirmada (version)')
      if (version !== paquete.version) throw new ErrorHttp(409, `La versión local ahora es ${paquete.version}: volver a consultar antes de publicar`)
    }
    // Sin await entre la comprobación y el inicio: no pueden arrancar dos a la vez.
    if (trabajo && !trabajo.terminado) throw new ErrorHttp(409, `Ya hay una operación en curso (${trabajo.tipo} ${trabajo.dir})`)
    return json(res, 202, { trabajo: iniciarTrabajo(tipo, dir) })
  }
  throw new ErrorHttp(404, 'No encontrado')
}

const servidor = createServer((req, res) => {
  atender(req, res).catch((error) => {
    // Sin la URL completa en el registro: el enlace lleva el token.
    console.error(`[http] ${req.method} ${req.url.split('?')[0]}:`, error instanceof ErrorHttp ? error.message : error)
    json(res, error instanceof ErrorHttp ? error.codigo : 500, { error: error.message })
  })
})

function abrirNavegador(enlace) {
  const comando = { linux: 'xdg-open', darwin: 'open' }[process.platform]
  if (!comando) {
    console.error(`No se sabe abrir el navegador en ${process.platform}: abrir el enlace a mano`)
    return
  }
  const hijo = spawn(comando, [enlace], { stdio: 'ignore', detached: true })
  hijo.on('error', (error) => console.error(`No se pudo abrir el navegador (${error.message}): abrir el enlace a mano`))
  hijo.on('exit', (codigo) => {
    if (codigo !== 0) console.error(`${comando} terminó con código ${codigo}: abrir el enlace a mano`)
  })
  hijo.unref()
}

servidor.on('error', (error) => {
  console.error(`No se pudo levantar el servidor: ${error.message}`)
  process.exit(1)
})
servidor.listen(opciones.puerto, '127.0.0.1', () => {
  const enlace = `http://127.0.0.1:${servidor.address().port}/?token=${TOKEN}`
  console.log(`Publicaciones pendientes: ${enlace}\nCtrl+C para detener.`)
  if (opciones.abrir) abrirNavegador(enlace)
})
