// npm run bench [-- --json] [--primera: solo el tiempo hasta la primera fila]
// Compila bench/main.js (Vue en producción), lo sirve en un puerto libre, lo abre en Chromium headless,
// imprime las medianas y cierra servidor y navegador. CHROMIUM=<ruta> elige el ejecutable.
import { build } from 'vite'
import vue from '@vitejs/plugin-vue'
import { createServer } from 'node:http'
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { cpus, tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const chromium = process.env.CHROMIUM
  ?? ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome'].find((p) => existsSync(p))
if (!chromium) throw new Error('No se encontró Chromium: definir CHROMIUM=<ruta>')

const temp = await mkdtemp(join(tmpdir(), 'te-bench-'))
const salida = join(temp, 'dist')
await build({
  configFile: false,
  logLevel: 'warn',
  plugins: [vue()],
  define: { 'process.env.NODE_ENV': '"production"' },
  build: {
    outDir: salida,
    emptyOutDir: true,
    cssCodeSplit: false,
    lib: { entry: fileURLToPath(new URL('./main.js', import.meta.url)), formats: ['iife'], name: 'bench', fileName: () => 'bench.js', cssFileName: 'bench' },
  },
})
// Según la versión de Vite el archivo se llama bench.css o style.css. Sin él las medidas de layout no valen.
const hojaCss = (await readdir(salida)).find((f) => f.endsWith('.css'))
if (!hojaCss) throw new Error('El build no generó la hoja de estilos')
const css = await readFile(join(salida, hojaCss), 'utf8')
const js = await readFile(join(salida, 'bench.js'))

let terminar
const resultado = new Promise((ok, mal) => { terminar = { ok, mal } })
const server = createServer((req, res) => {
  // Aislamiento de origen: performance.now() con resolución de microsegundos.
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin')
  res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp')
  if (req.method === 'POST') {
    let cuerpo = ''
    req.on('data', (d) => { cuerpo += d })
    req.on('end', () => { res.end(); terminar.ok(JSON.parse(cuerpo)) })
    return
  }
  if (req.url === '/bench.js') { res.setHeader('Content-Type', 'text/javascript'); res.end(js); return }
  if (req.url.split('?')[0] !== '/') { res.statusCode = 404; res.end(); return }
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.end(`<!DOCTYPE html><meta charset="utf-8"><link rel="icon" href="data:,"><style>${css}</style><body><script src="/bench.js"></script>`)
})
await new Promise((ok) => server.listen(0, '127.0.0.1', ok))

const navegador = spawn(chromium, [
  '--headless=new', '--no-first-run', '--no-default-browser-check', '--disable-extensions',
  '--window-size=1366,768', `--user-data-dir=${join(temp, 'perfil')}`,
  `http://127.0.0.1:${server.address().port}/${process.argv.includes('--primera') ? '?primera' : ''}`,
], { stdio: 'ignore' })
navegador.on('error', (err) => terminar.mal(err))
navegador.on('exit', (code) => terminar.mal(new Error(`Chromium terminó antes de tiempo (código ${code})`)))
const limite = setTimeout(() => terminar.mal(new Error('El benchmark superó los 10 minutos')), 600000)

try {
  const r = await resultado
  if (r.error) throw new Error(r.error)
  if (process.argv.includes('--json')) console.log(JSON.stringify(r, null, 2))
  else {
    console.log(`${r.userAgent}\nNode ${process.version}, ${cpus().length} hilos, ${cpus()[0].model.trim()}; resolución ${r.resolucionMs.toFixed(3)} ms`)
    console.log('Medianas en ms: script / layout')
    for (const [grupo, acciones] of Object.entries(r.grupos)) {
      console.log(`\n${grupo}${acciones.elementos ? ` (${acciones.elementos} elementos)` : ''}`)
      for (const [nombre, v] of Object.entries(acciones)) {
        if (nombre === 'elementos') continue
        const valor = typeof v === 'number' ? v.toFixed(1).padStart(8) : `${v.script.toFixed(1).padStart(8)} / ${v.layout.toFixed(1)}`
        console.log(`  ${nombre.padEnd(36)} ${valor}`)
      }
    }
  }
} finally {
  clearTimeout(limite)
  server.close()
  // Solo el proceso lanzado por este script.
  if (navegador.exitCode === null) {
    const salio = new Promise((ok) => navegador.once('exit', ok))
    navegador.kill()
    await salio
  }
  await rm(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
}
