// Memoria, archivos, señales, red, ffmpeg y modo captura.
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { createSocket } from 'node:dgram';
import { once } from 'node:events';
import { readFile, readdir, rm, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { chromium } from 'playwright-core';
import { createCanvasRecorder } from '../src/index.js';
import { resolverArchivo } from '../src/archivos.js';
import { convertirCaptura } from '../src/ffmpeg.js';
import { directorio, escribirEjecutable, lienzo, logger, navegador, usarTemporal } from './ayuda.js';

const tmp = usarTemporal();
const raizPaquete = join(import.meta.dirname, '..');

/** Crea una carpeta con las animaciones dadas y un grabador sobre ella. */
async function preparar(nombre, archivos, config = {}) {
  const carpeta = join(tmp.ruta, nombre);
  const salida = join(carpeta, 'salida');
  await mkdir(salida, { recursive: true });
  for (const [archivo, contenido] of Object.entries(archivos)) await writeFile(join(carpeta, archivo), contenido);
  return { carpeta, salida, grabador: createCanvasRecorder({ directorio: carpeta, navegador, logger, ...config }) };
}

const quieta = lienzo(`<script>
  const g = document.querySelector('canvas').getContext('2d'); g.fillStyle = '#0f0'; g.fillRect(0, 0, 64, 64)
</script>`);

/** Ejecuta un script en un proceso aparte. */
function hijo(codigo, argumentos = []) {
  const proceso = spawn(process.execPath, [...argumentos, '--input-type=module', '-e', codigo], {
    cwd: raizPaquete, stdio: ['ignore', 'pipe', 'pipe'],
  });
  const salida = { texto: '', errores: '' };
  proceso.stdout.on('data', (d) => { salida.texto += d; });
  proceso.stderr.on('data', (d) => { salida.errores += d; });
  return { proceso, salida, fin: once(proceso, 'close') };
}

const cabecera = (carpeta) => `
  import { createCanvasRecorder } from './src/index.js';
  const grabador = createCanvasRecorder({
    directorio: ${JSON.stringify(carpeta)}, navegador: ${JSON.stringify(navegador)}, logger: { warn() {}, error() {} },
  });`;

test('el archivo previo se conserva al cancelar o fallar y no quedan parciales', async () => {
  const { grabador, salida } = await preparar('previo', { 'a.html': quieta });
  const archivo = join(salida, 'v.mp4');
  await writeFile(archivo, 'video anterior');
  const control = new AbortController();
  await assert.rejects(
    grabador.grabar({ path: 'a.html', duracion: 30 }, { archivo, signal: control.signal, alProgresar: () => control.abort() }),
    { codigo: 'CANCELADA' });
  const roto = await escribirEjecutable(join(tmp.ruta, 'ffmpeg-roto'), '#!/bin/sh\necho "sin espacio simulado" >&2\nexit 1\n');
  const { grabador: fallido } = await preparar('previo2', { 'a.html': quieta }, { ffmpegPath: roto });
  await assert.rejects(fallido.grabar({ path: 'a.html', duracion: 1 }, { archivo }), { codigo: 'FFMPEG_ERROR' });
  assert.equal(await readFile(archivo, 'utf8'), 'video anterior');
  assert.deepEqual(await readdir(salida), ['v.mp4']);
});

test('si ffmpeg muere mientras se escribe, informa FFMPEG_ERROR con el detalle', async () => {
  // Lee un poco y se va, con la tubería llena.
  const muere = await escribirEjecutable(join(tmp.ruta, 'ffmpeg-muere'),
    '#!/bin/sh\nsleep 1\nhead -c 100 >/dev/null\nexec 0<&-\nsleep 0.3\necho "detalle del fallo" >&2\nexit 1\n');
  const ruido = `<!doctype html><body><canvas width="640" height="640"></canvas><script>
    const g = document.querySelector('canvas').getContext('2d'); const d = g.createImageData(640, 640)
    for (let i = 0; i < d.data.length; i++) d.data[i] = Math.random() * 256
    g.putImageData(d, 0, 0)</script>`;
  const { grabador, salida } = await preparar('epipe', { 'a.html': ruido }, { ffmpegPath: muere });
  await assert.rejects(grabador.grabar({ path: 'a.html', duracion: 2 }, { archivo: join(salida, 'v.mp4') }),
    (e) => e.codigo === 'FFMPEG_ERROR' && e.message.includes('detalle del fallo'));
});

test('una URL mal codificada no cuelga la carga', async () => {
  const { grabador, salida } = await preparar('url', { 'a.html': `${quieta}<img src="%E0%A4%A.png">` },
    { limites: { tiempoCargaMs: 5000 } });
  const r = await grabador.grabar({ path: 'a.html', duracion: 0.1 }, { archivo: join(salida, 'v.mp4') });
  assert.ok(r.avisos.some((a) => a.includes('mal codificada')), JSON.stringify(r.avisos));
});

test('"./archivo.html" es válido sin abrir archivos ocultos ni salir de la raíz', async () => {
  const { carpeta, grabador, salida } = await preparar('punto', { 'a.html': quieta, '.oculto.html': quieta });
  await grabador.grabar({ path: './a.html', duracion: 0.1 }, { archivo: join(salida, 'v.mp4') });
  assert.ok(await resolverArchivo(carpeta, './a.html'));
  for (const ruta of ['./.oculto.html', './../a.html', '.', './']) assert.equal(await resolverArchivo(carpeta, ruta), null, ruta);
});

test('WebRTC no envía UDP', async () => {
  let paquetes = 0;
  const udp = createSocket('udp4');
  udp.on('message', () => { paquetes += 1; });
  await new Promise((ok) => udp.bind(0, '127.0.0.1', ok));
  const html = lienzo(`<script>
    const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:127.0.0.1:${udp.address().port}' }] })
    pc.createDataChannel('x'); pc.createOffer().then((o) => pc.setLocalDescription(o))</script>`);
  try {
    const { grabador, salida } = await preparar('udp', { 'a.html': html });
    await grabador.grabar({ path: 'a.html', duracion: 1 }, { archivo: join(salida, 'v.mp4') });
    assert.equal(paquetes, 0);
  } finally {
    udp.close();
  }
});

test('SIGINT queda en manos de la aplicación anfitriona', async () => {
  const { carpeta, salida } = await preparar('sigint', { 'a.html': quieta });
  const { proceso, salida: s, fin } = hijo(`${cabecera(carpeta)}
    const control = new AbortController();
    let avisado = false;
    process.on('SIGINT', () => control.abort());
    try {
      await grabador.grabar({ path: 'a.html', duracion: 60 }, {
        archivo: ${JSON.stringify(join(salida, 'v.mp4'))}, signal: control.signal,
        alProgresar: () => { if (!avisado) console.log('grabando'); avisado = true; },
      });
    } catch (error) {
      await new Promise((ok) => setTimeout(ok, 500));
      console.log('limpio ' + error.codigo);
    }`);
  await new Promise((ok, mal) => {
    proceso.stdout.on('data', () => { if (s.texto.includes('grabando')) ok(); });
    proceso.once('close', () => mal(new Error(s.errores)));
  });
  proceso.kill('SIGINT'); // solo el proceso lanzado por este test
  const [codigo] = await fin;
  assert.equal(codigo, 0, s.errores);
  assert.match(s.texto, /limpio CANCELADA/);
  assert.deepEqual(await readdir(salida), []);
});

test('la memoria no crece con cada cuadro', async () => {
  const ruido = `<!doctype html><body><canvas width="1920" height="1080"></canvas><script>
    const g = document.querySelector('canvas').getContext('2d'); const d = g.createImageData(1920, 1080)
    const v = new Uint32Array(d.data.buffer)
    for (let i = 0; i < v.length; i++) v[i] = (Math.random() * 0xffffff) | 0xff000000
    g.putImageData(d, 0, 0)</script>`;
  const { carpeta, salida } = await preparar('memoria', { 'a.html': ruido });
  const { salida: s, fin } = hijo(`${cabecera(carpeta)}
    let cuadro = 0, base = 0, ultimo = 0;
    await grabador.grabar({ path: 'a.html', duracion: 2, ancho: 1920, alto: 1080 }, {
      archivo: ${JSON.stringify(join(salida, 'v.mp4'))},
      alProgresar: () => {
        cuadro += 1;
        if (cuadro !== 15 && cuadro !== 60) return;
        gc();
        const uso = process.memoryUsage().heapUsed;
        if (cuadro === 15) base = uso; else ultimo = uso;
      },
    });
    console.log(JSON.stringify({ crecimiento: (ultimo - base) / 1e6 }));`, ['--expose-gc']);
  const [codigo] = await fin;
  assert.equal(codigo, 0, s.errores);
  const { crecimiento } = JSON.parse(s.texto);
  assert.ok(crecimiento < 50, `creció ${crecimiento} MB`);
});

test('la conversión de la captura no interpreta la entrada como lista de reproducción', async () => {
  const entrada = join(tmp.ruta, 'lista.webm');
  await writeFile(entrada, '#EXTM3U\n#EXTINF:1,\n/etc/hostname\n');
  await assert.rejects(
    convertirCaptura({ ffmpegPath: 'ffmpeg', formato: 'mp4', entrada, archivo: join(tmp.ruta, 'l.mp4'), duracion: 1, ancho: 64, alto: 64 }),
    (e) => e.codigo === 'FFMPEG_ERROR' && !/hls|applehttp/i.test(e.message));
});

const captura = (opciones) => ({ modo: 'captura', ancho: 320, alto: 180, duracion: 2, ...opciones });
const probar = (archivo) => JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', archivo])).streams;
const maximo = (archivo) => Number(spawnSync('ffmpeg', [
  '-hide_banner', '-i', archivo, '-vn', '-af', 'volumedetect', '-f', 'null', '-',
]).stderr.toString().match(/max_volume: (-?[\d.]+) dB/)[1]);
const pixel = (archivo, segundo, x, y) => [...execFileSync('ffmpeg', [
  '-v', 'error', '-ss', String(segundo), '-i', archivo, '-vf', `crop=2:2:${x}:${y}`,
  '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-',
]).subarray(0, 3)];

test('captura: con la imagen quieta el video dura lo mismo que el audio, y ffmpeg sin -fps_mode sirve', async () => {
  const viejo = await escribirEjecutable(join(tmp.ruta, 'ffmpeg-viejo'), `#!/bin/bash
args=()
for a in "$@"; do
  if [ "$a" = "-fps_mode" ]; then echo "Unrecognized option 'fps_mode'." >&2; exit 1; fi
  args+=("$a")
done
exec ffmpeg "\${args[@]}"
`);
  const { grabador, salida } = await preparar('quieta', { 'a.html': quieta }, { ffmpegPath: viejo });
  const archivo = join(salida, 'v.mp4');
  await grabador.grabar(captura({ path: 'a.html' }), { archivo });
  const video = probar(archivo).find((p) => p.codec_type === 'video');
  assert.ok(Number(video.duration) > 1.7, `video de ${video.duration} s`);
  assert.deepEqual(await readdir(salida), ['v.mp4']);
});

test('captura: terminar() durante la carga graba igual', async () => {
  const { grabador, salida } = await preparar('terminar', { 'a.html': `${quieta}<script>window.__grabadorCanvas.terminar()</script>` });
  const r = await grabador.grabar(captura({ path: 'a.html' }), { archivo: join(salida, 'v.mp4') });
  assert.ok(r.cuadros >= 1 && r.duracion < 1, JSON.stringify(r));
});

test('captura: el audio pausado antes de empezar no suena', async () => {
  const html = `${quieta}<script>
    const a = new AudioContext(); const o = a.createOscillator(); const d = a.createMediaStreamDestination()
    o.connect(d); o.start()
    const elemento = new Audio(); elemento.srcObject = d.stream; elemento.play(); elemento.pause()</script>`;
  const { grabador, salida } = await preparar('pausado', { 'a.html': html });
  const archivo = join(salida, 'v.mp4');
  await grabador.grabar(captura({ path: 'a.html', duracion: 1 }), { archivo });
  assert.ok(maximo(archivo) < -60, `suena a ${maximo(archivo)} dB`);
});

test('captura: animaciones CSS y <audio autoplay> corto arrancan junto con la captura', async () => {
  const carpeta = join(tmp.ruta, 'css');
  await mkdir(carpeta, { recursive: true });
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=0.4', join(carpeta, 'tono.wav')]);
  // La señal llega tras 300 cuadros virtuales, o sea más de 1 s de reloj real: sin retención, las animaciones ya habrían terminado.
  const html = `<!doctype html><body style="margin:0;background:#000">
    <style>div{position:absolute;left:0;top:0;width:320px;height:180px;background:#f00;animation:fin 1s steps(1,end) forwards}
    @keyframes fin{to{background:#00f}}</style><canvas width="320" height="180"></canvas><div></div>
    <audio autoplay src="tono.wav"></audio>
    <script>let n = 0
    requestAnimationFrame(function f() { if (++n === 300) window.__grabadorCanvas.listo(); else requestAnimationFrame(f) })</script>`;
  const { grabador, salida } = await preparar('css', { 'a.html': html });
  const archivo = join(salida, 'v.mp4');
  await grabador.grabar(captura({ path: 'a.html', esperarSenal: true }), { archivo });
  assert.ok(pixel(archivo, 0.3, 100, 100)[0] > 150, 'la animación CSS no arrancó en cero');
  assert.ok(pixel(archivo, 1.5, 100, 100)[2] > 150, 'la animación CSS no avanzó');
  assert.ok(maximo(archivo) > -30, 'falta el audio con autoplay');
});

// Usa el Chromium de Playwright: se omite si la versión exacta no está instalada.
const instalado = await readFile(chromium.executablePath()).then(() => true, (error) => {
  console.log(`Sin el Chromium de Playwright: ${error.message}`);
  return false;
});
test('captura: sin executablePath usa un Chromium completo', { skip: !instalado && 'Chromium de Playwright no instalado' }, async () => {
  const { salida, carpeta } = await preparar('canal', { 'a.html': quieta });
  const g = createCanvasRecorder({ directorio: carpeta, logger });
  await g.grabar(captura({ path: 'a.html', duracion: 1 }), { archivo: join(salida, 'v.mp4') });
  await rm(join(salida, 'v.mp4'));
});
