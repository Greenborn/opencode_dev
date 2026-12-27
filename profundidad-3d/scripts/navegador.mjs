// Prueba de la demo en Chrome real (PLAN_PROFUNDIDAD_3D.md, T19).
// Uso: npm run test:navegador [-- --capturas=carpeta] [-- --perfil=escritorio|movil]
// Fase 1: compila la demo en una carpeta temporal y la prueba con `vite preview` (worker real de producción).
// Fase 2: con el servidor de desarrollo, compara colores del visor y carga el GLB descargado con GLTFLoader.
// Usa el puerto 5175 y lo libera al terminar. Si está ocupado falla sin tocar a quien lo ocupa.
// CHROME_PATH permite elegir otro ejecutable. WebGL por SwiftShader si no hay GPU: los FPS no se miden.
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { createServer, build, preview } from 'vite';
import { crearPar } from '../src/sintetico/index.js';

const opcion = n => process.argv.find(a => a.startsWith(`--${n}=`))?.slice(n.length + 3);
const temporal = mkdtempSync(join(tmpdir(), 'profundidad-3d-'));
const capturas = opcion('capturas') === undefined ? join(temporal, 'capturas') : opcion('capturas');
const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const DEMO = join(RAIZ, 'demo');
const BASE = 'http://localhost:5175';
const TOPE_TAREA = 50;
const ESCENAS = ['escalones', 'esferas', 'sinTextura'];
const PERFILES = {
  escritorio: { viewport: { width: 1366, height: 768 } },
  movil: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
};
const perfiles = Object.entries(PERFILES).filter(([n]) => opcion('perfil') === undefined || n === opcion('perfil'));
let fallas = 0;

function informar(ok, nombre, detalle = '') {
  if (!ok) fallas++;
  console.log(`${ok ? 'ok   ' : 'FALLA'} ${nombre}${detalle === '' ? '' : ` — ${detalle}`}`);
}
const exigir = (condicion, mensaje) => { if (!condicion) throw new Error(mensaje); };

// ---------- archivos de entrada ----------
const TABLA_CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) c = TABLA_CRC[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function png({ ancho, alto, datos }) {
  const trozo = (tipo, cuerpo) => {
    const salida = Buffer.alloc(12 + cuerpo.length);
    salida.writeUInt32BE(cuerpo.length, 0);
    salida.write(tipo, 4, 'ascii');
    cuerpo.copy(salida, 8);
    salida.writeUInt32BE(crc32(salida.subarray(4, 8 + cuerpo.length)), 8 + cuerpo.length);
    return salida;
  };
  const cabecera = Buffer.alloc(13);
  cabecera.writeUInt32BE(ancho, 0);
  cabecera.writeUInt32BE(alto, 4);
  cabecera.set([8, 6, 0, 0, 0], 8);
  const filas = Buffer.alloc((4 * ancho + 1) * alto);
  for (let y = 0; y < alto; y++) filas.set(datos.subarray(4 * ancho * y, 4 * ancho * (y + 1)), (4 * ancho + 1) * y + 1);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), trozo('IHDR', cabecera),
    trozo('IDAT', deflateSync(filas)), trozo('IEND', Buffer.alloc(0))]);
}
function ruido(semilla, ancho = 320, alto = 240) {
  const datos = new Uint8ClampedArray(4 * ancho * alto);
  let a = semilla;
  for (let i = 0; i < datos.length; i += 4) {
    a = (Math.imul(a, 1664525) + 1013904223) >>> 0;
    datos[i] = datos[i + 1] = datos[i + 2] = a >>> 24;
    datos[i + 3] = 255;
  }
  return { ancho, alto, datos };
}
function guardar(nombre, bytes) {
  const ruta = join(temporal, nombre);
  writeFileSync(ruta, bytes);
  return ruta;
}
/** Inserta un APP1 EXIF con solo la etiqueta Orientation después del marcador SOI. */
function conOrientacion(jpeg, orientacion) {
  const tiff = Buffer.from([0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, orientacion, 0, 0, 0, 0, 0, 0]);
  const cuerpo = Buffer.concat([Buffer.from('Exif\0\0', 'binary'), tiff]);
  const cabecera = Buffer.from([0xff, 0xe1, 0, 0]);
  cabecera.writeUInt16BE(cuerpo.length + 2, 2);
  return Buffer.concat([jpeg.subarray(0, 2), cabecera, cuerpo, jpeg.subarray(2)]);
}

// ---------- página ----------
/** Registra las tareas largas y los mensajes del worker real. */
function instrumentar() {
  window.__largas = [];
  new PerformanceObserver(lista => {
    for (const e of lista.getEntries()) window.__largas.push({ inicio: e.startTime, ms: e.duration });
  }).observe({ type: 'longtask', buffered: true });
  window.__workers = [];
  window.__resultado = null;
  window.__clic = null;
  document.addEventListener('click', () => { window.__clic = performance.now(); }, true);
  const Original = window.Worker;
  window.Worker = class extends Original {
    constructor(url, opciones) {
      super(url, opciones);
      window.__workers.push(String(url));
      this.addEventListener('message', e => { if (e.data.tipo === 'resultado') window.__resultado = performance.now(); });
    }
  };
}

async function abrir(navegador, opciones) {
  const contexto = await navegador.newContext({ ...opciones, acceptDownloads: true });
  await contexto.addInitScript(instrumentar);
  const pagina = await contexto.newPage();
  const errores = [];
  pagina.on('pageerror', e => errores.push(e.message));
  pagina.on('console', m => { if (m.type() === 'error') errores.push(m.text()); });
  pagina.on('response', r => { if (r.status() >= 400) errores.push(`${r.status()} ${r.url()}`); });
  await pagina.goto(BASE);
  await pagina.locator('[data-accion="ejemplo"]').waitFor();
  return { contexto, pagina, errores };
}

const esperarEstado = (pagina, valor) => pagina.waitForFunction(v => document.documentElement.dataset.estado === v, valor, { timeout: 90000 });
const estadoDe = pagina => pagina.evaluate(() => document.documentElement.dataset.estado);
const cuadros = pagina => pagina.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 100)))));
const desborde = pagina => pagina.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const chicos = pagina => pagina.evaluate(() => [...document.querySelectorAll('button, select, summary, input[type="number"]')]
  .filter(e => e.offsetParent !== null && e.getBoundingClientRect().height > 0 && e.getBoundingClientRect().height < 39.5)
  .map(e => `${e.tagName.toLowerCase()} "${e.textContent.trim().slice(0, 20)}" ${Math.round(e.getBoundingClientRect().height)} px`));

async function ejemplo(pagina, escena, variante) {
  await pagina.selectOption('[data-campo="escena"]', escena);
  await pagina.selectOption('[data-campo="variante"]', variante);
  await pagina.click('[data-accion="ejemplo"]');
  await esperarEstado(pagina, 'procesando');
  await pagina.waitForFunction(() => ['terminado', 'error'].includes(document.documentElement.dataset.estado), null, { timeout: 90000 });
  await cuadros(pagina);
}
async function subir(pagina, lado, ruta) {
  await pagina.setInputFiles(`input[data-lado="${lado}"]`, ruta);
  await pagina.waitForFunction(([l, nombre]) => document.querySelector(`input[data-lado="${l}"]`).parentElement.textContent.includes(nombre),
    [lado, ruta.split('/').pop()], { timeout: 30000 });
}

/** Varianza de luminancia y bytes de la captura del lienzo 3D. */
async function lienzo(pagina, ruta = null) {
  const visor = pagina.locator('[data-visor] canvas');
  await visor.scrollIntoViewIfNeeded();
  await cuadros(pagina);
  const bytes = await visor.screenshot(ruta === null ? {} : { path: ruta });
  const varianza = await pagina.evaluate(async datos => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${datos}`)).blob());
    const c = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d');
    c.drawImage(bitmap, 0, 0);
    const p = c.getImageData(0, 0, bitmap.width, bitmap.height).data;
    let s = 0, s2 = 0;
    for (let i = 0; i < p.length; i += 4) { const y = (p[i] + p[i + 1] + p[i + 2]) / 3; s += y; s2 += y * y; }
    const n = p.length / 4;
    return s2 / n - (s / n) ** 2;
  }, bytes.toString('base64'));
  return { bytes, varianza };
}

async function arrastrar(pagina, contexto, tactil) {
  const caja = await pagina.locator('[data-visor] canvas').boundingBox();
  const x = caja.x + caja.width / 2, y = caja.y + caja.height / 2;
  if (!tactil) {
    await pagina.mouse.move(x, y);
    await pagina.mouse.down();
    await pagina.mouse.move(x + 120, y + 40, { steps: 8 });
    await pagina.mouse.up();
    return;
  }
  const cdp = await contexto.newCDPSession(pagina);
  const tocar = (type, puntos) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: puntos });
  await tocar('touchStart', [{ x, y }]);
  for (let i = 1; i <= 8; i++) {
    await tocar('touchMove', [{ x: x + i * 10, y: y + i * 3 }]);
    await cuadros(pagina);
  }
  await tocar('touchEnd', []);
  await cdp.detach();
}

async function medirProceso(pagina) {
  return pagina.evaluate(() => {
    const desde = window.__clic, hasta = window.__resultado;
    const fin = performance.now();
    const maximo = (a, b) => Math.max(0, ...window.__largas.filter(t => t.inicio + t.ms > a && t.inicio < b).map(t => t.ms));
    return { duracion: hasta - desde, durante: maximo(desde, hasta), despues: maximo(hasta, fin) };
  });
}

// ---------- descargas ----------
async function descargas(pagina, formato, cantidad) {
  const recibidas = [];
  const alDescargar = d => recibidas.push(d);
  pagina.on('download', alDescargar);
  await pagina.click(`[data-descarga="${formato}"]`);
  const limite = Date.now() + 30000;
  while (recibidas.length < cantidad && Date.now() < limite) await pagina.waitForTimeout(100);
  pagina.off('download', alDescargar);
  exigir(recibidas.length === cantidad, `${formato}: ${recibidas.length} archivos, se esperaban ${cantidad}`);
  const archivos = {};
  for (const d of recibidas) {
    const ruta = join(temporal, d.suggestedFilename());
    await d.saveAs(ruta);
    archivos[d.suggestedFilename()] = readFileSync(ruta);
  }
  return archivos;
}

function revisarPLY(bytes, vertices, triangulos) {
  const fin = bytes.indexOf('end_header\n') + 'end_header\n'.length;
  const cabecera = bytes.subarray(0, fin).toString('ascii');
  exigir(cabecera.startsWith('ply\nformat binary_little_endian 1.0\n'), 'PLY: firma');
  const nv = Number(/element vertex (\d+)/.exec(cabecera)[1]), nf = Number(/element face (\d+)/.exec(cabecera)[1]);
  exigir(nv === vertices && nf === triangulos, `PLY: ${nv} vértices y ${nf} caras, la demo muestra ${vertices} y ${triangulos}`);
  const paso = 6 * 4 + 3, esperado = fin + nv * paso + nf * 13;
  exigir(bytes.length === esperado, `PLY: ${bytes.length} bytes, se esperaban ${esperado}`);
  for (let i = 0; i < nv; i++) {
    const o = fin + i * paso;
    exigir(Number.isFinite(bytes.readFloatLE(o)) && bytes.readFloatLE(o + 8) < 0, 'PLY: vértice no finito o delante de la cámara');
  }
  for (let i = 0, o = fin + nv * paso; i < nf; i++, o += 13) {
    exigir(bytes[o] === 3 && [1, 5, 9].every(k => bytes.readUInt32LE(o + k) < nv), 'PLY: cara inválida');
  }
  return `${bytes.length} bytes, ${nv} v, ${nf} f`;
}
function medidasJPEG(b) {
  exigir(b[0] === 0xff && b[1] === 0xd8 && b[b.length - 2] === 0xff && b[b.length - 1] === 0xd9, 'JPEG: firma');
  for (let o = 2; o < b.length;) {
    const marca = b[o + 1];
    if (marca >= 0xc0 && marca <= 0xc2) return [b.readUInt16BE(o + 7), b.readUInt16BE(o + 5)];
    o += 2 + b.readUInt16BE(o + 2);
  }
  throw new Error('JPEG sin medidas');
}
function revisarOBJ(archivos, vertices, triangulos) {
  const obj = archivos['modelo.obj'].toString('utf8'), mtl = archivos['modelo.mtl'].toString('utf8');
  const lineas = obj.split('\n');
  const de = p => lineas.filter(l => l.startsWith(p));
  const v = de('v '), vt = de('vt '), vn = de('vn '), f = de('f ');
  exigir(v.length === vertices && vt.length === vertices && vn.length === vertices && f.length === triangulos,
    `OBJ: v ${v.length}, vt ${vt.length}, vn ${vn.length}, f ${f.length}`);
  exigir(f.every(l => l.slice(2).split(' ').every(t => t.split('/').every(i => Number(i) >= 1 && Number(i) <= vertices))), 'OBJ: índice fuera de rango');
  exigir(de('mtllib modelo.mtl').length === 1 && de('usemtl ').length === 1, 'OBJ: no referencia el MTL');
  exigir(/^map_Kd modelo\.jpg$/m.test(mtl), 'MTL: no referencia modelo.jpg');
  exigir(!/NaN|Infinity/.test(obj), 'OBJ: valores no finitos');
  const [w, h] = medidasJPEG(archivos['modelo.jpg']);
  return `obj ${obj.length}, mtl ${mtl.length}, jpg ${archivos['modelo.jpg'].length} bytes (${w}×${h})`;
}
function revisarGLB(b, vertices, triangulos) {
  exigir(b.toString('ascii', 0, 4) === 'glTF' && b.readUInt32LE(4) === 2 && b.readUInt32LE(8) === b.length, 'GLB: encabezado');
  const largo = b.readUInt32LE(12);
  const json = JSON.parse(b.toString('utf8', 20, 20 + largo));
  const primitiva = json.meshes[0].primitives[0];
  exigir(json.accessors[primitiva.attributes.POSITION].count === vertices, 'GLB: cantidad de vértices');
  exigir(json.accessors[primitiva.indices].count === 3 * triangulos, 'GLB: cantidad de índices');
  exigir(json.images.length === 1 && json.images[0].mimeType === 'image/jpeg', 'GLB: textura');
  return `${b.length} bytes, ${vertices} v, ${triangulos} t`;
}

const cantidades = async pagina => {
  const texto = await pagina.locator('.metricas', { hasText: 'vértices' }).innerText();
  return [Number(/(\d+) vértices/.exec(texto)[1]), Number(/(\d+) triángulos/.exec(texto)[1])];
};

// ---------- escenarios ----------
let glbGuardado = null;

async function escenarios(navegador, perfil, opciones) {
  const { contexto, pagina, errores } = await abrir(navegador, opciones);
  const tactil = opciones.hasTouch === true;
  const captura = nombre => pagina.screenshot({ path: join(capturas, `${perfil}-${nombre}.png`), fullPage: true });

  async function caso(nombre, cuerpo, esperados = []) {
    errores.length = 0;
    try {
      const detalle = await cuerpo();
      const ancho = await desborde(pagina);
      exigir(ancho <= 0, `desborde horizontal de ${ancho} px`);
      const inesperados = errores.filter(e => !esperados.some(x => e.includes(x)));
      exigir(inesperados.length === 0, `consola: ${inesperados.join(' | ')}`);
      informar(true, `${perfil} ${nombre}`, detalle);
    } catch (error) {
      informar(false, `${perfil} ${nombre}`, `${error.message.split('\n')[0]}${errores.length ? ` | consola: ${errores.join(' | ')}` : ''}`);
      await captura(`falla-${nombre.replace(/[^\w-]+/g, '_')}`);
    }
  }
  const recargar = async () => {
    await pagina.goto(BASE);
    await pagina.locator('[data-accion="ejemplo"]').waitFor();
  };

  for (const escena of ESCENAS) {
    for (const variante of ['alineado', 'mano']) {
      await caso(`ejemplo ${escena}/${variante}`, async () => {
        await ejemplo(pagina, escena, variante);
        const estado = await estadoDe(pagina);
        exigir(estado === 'terminado', `estado ${estado}: ${await pagina.locator('.mensaje.error').allInnerTexts()}`);
        const [v, t] = await cantidades(pagina);
        const { varianza } = await lienzo(pagina, join(capturas, `${perfil}-3d-${escena}-${variante}.png`));
        exigir(t > 0 && varianza > 50, `lienzo vacío (varianza ${varianza.toFixed(1)})`);
        await captura(`${escena}-${variante}`);
        const worker = await pagina.evaluate(() => window.__workers);
        exigir(worker.length === 1 && /\/assets\/profundidad\.worker-.*\.js$/.test(worker[0]), `worker: ${worker.join(', ')}`);
        const m = await medirProceso(pagina);
        return `${v} v, ${t} t, varianza ${varianza.toFixed(0)}; tarea más larga al mostrar ${m.despues.toFixed(0)} ms`;
      });
    }
  }

  await recargar();
  await caso('pestañas de mapas', async () => {
    await ejemplo(pagina, 'escalones', 'mano');
    const nombres = [];
    for (const id of ['originales', 'bordes', 'rectificadas', 'disparidad', 'profundidad', 'error']) {
      await pagina.click(`[data-pestania="${id}"]`);
      await pagina.locator('.visores img').first().waitFor();
      await cuadros(pagina);
      await pagina.locator('.visores').screenshot({ path: join(capturas, `${perfil}-mapa-${id}.png`) });
      nombres.push(id);
    }
    const metricas = await pagina.locator('.metricas', { hasText: 'Densidad' }).innerText();
    const bajos = await chicos(pagina);
    exigir(bajos.length === 0, `controles de menos de 40 px: ${bajos.join(', ')}`);
    return `${nombres.join(', ')}; ${metricas.replace(/\s+/g, ' ')}`;
  });

  await caso('arrastrar, reiniciar y modos', async () => {
    const antes = await lienzo(pagina);
    await arrastrar(pagina, contexto, tactil);
    const despues = await lienzo(pagina, join(capturas, `${perfil}-3d-girado.png`));
    exigir(!antes.bytes.equals(despues.bytes), 'el lienzo no cambió al arrastrar');
    await pagina.click('[data-accion="reiniciar"]');
    const reiniciado = await lienzo(pagina);
    exigir(antes.bytes.equals(reiniciado.bytes), 'reiniciar no volvió a la vista inicial');
    for (const modo of ['alambre', 'puntos', 'malla']) {
      await pagina.click(`[data-modo="${modo}"]`);
      const l = await lienzo(pagina, join(capturas, `${perfil}-3d-modo-${modo}.png`));
      exigir(l.varianza > 20, `modo ${modo}: lienzo vacío`);
    }
    return 'cambia al arrastrar; reiniciar restaura; tres modos dibujan';
  });

  await caso('exageración (menos de 300 ms)', async () => {
    // El ejemplo trae línea base (profundidad métrica): se vacía para habilitar el control.
    await pagina.fill('[data-campo="lineaBase"]', '');
    await pagina.locator('[data-campo="lineaBase"]').dispatchEvent('change');
    await cuadros(pagina);
    const ms = await pagina.evaluate(() => new Promise(resolver => {
      const control = document.querySelector('[data-campo="relacion"]');
      const t = performance.now();
      control.value = '9';
      control.dispatchEvent(new Event('input', { bubbles: true }));
      requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(() => resolver(performance.now() - t), 0)));
    }));
    exigir(ms < 300, `${ms.toFixed(0)} ms (incluye dos cuadros con SwiftShader)`);
    return `${ms.toFixed(0)} ms hasta el segundo cuadro`;
  });

  await caso('descargas PLY, OBJ y GLB', async () => {
    await ejemplo(pagina, 'escalones', 'alineado');
    const [v, t] = await cantidades(pagina);
    const ply = revisarPLY((await descargas(pagina, 'ply', 1))['modelo.ply'], v, t);
    const obj = revisarOBJ(await descargas(pagina, 'obj', 3), v, t);
    const glbBytes = (await descargas(pagina, 'glb', 1))['modelo.glb'];
    const glb = revisarGLB(glbBytes, v, t);
    if (glbGuardado === null) glbGuardado = { bytes: glbBytes, vertices: v, triangulos: t };
    return `PLY ${ply}; OBJ ${obj}; GLB ${glb}`;
  });

  await recargar();
  await caso('dos PNG como archivos y tarea larga', async () => {
    const par = crearPar({ escena: 'esferas', variante: 'mano' });
    await subir(pagina, 'izquierda', guardar('izquierda.png', png(par.izquierda)));
    await subir(pagina, 'derecha', guardar('derecha.png', png(par.derecha)));
    await cuadros(pagina);
    const medidas = [];
    for (let i = 0; i < 3; i++) {
      await pagina.evaluate(() => { window.__resultado = null; });
      await pagina.click('[data-accion="procesar"]');
      await pagina.waitForFunction(() => window.__resultado !== null && document.documentElement.dataset.estado === 'terminado', null, { timeout: 90000 });
      await cuadros(pagina);
      medidas.push(await medirProceso(pagina));
    }
    await captura('png-archivos');
    const texto = medidas.map(m => `${m.durante.toFixed(0)}/${m.despues.toFixed(0)}`).join(', ');
    const mediana = medidas.map(m => m.durante).sort((a, b) => a - b)[1];
    exigir(mediana <= TOPE_TAREA, `tarea más larga durante procesar ${mediana.toFixed(0)} ms > ${TOPE_TAREA} ms (durante/después: ${texto})`);
    return `proceso ${medidas.map(m => (m.duracion / 1000).toFixed(2)).join(', ')} s; tarea larga durante/después del resultado (ms; 0 = ninguna de más de 50): ${texto}`;
  });

  await recargar();
  await caso('bordes con una sola imagen', async () => {
    await subir(pagina, 'izquierda', guardar('sola.png', png(crearPar({ escena: 'escalones' }).izquierda)));
    await pagina.click('[data-pestania="bordes"]');
    await pagina.locator('.visores img').waitFor();
    await cuadros(pagina);
    await captura('una-imagen-bordes');
    exigir(await pagina.locator('[data-accion="procesar"]').isDisabled(), 'Procesar habilitado con una sola foto');
    exigir(await pagina.locator('[data-visor]').isHidden(), 'visor visible sin resultado');
    return 'mapa de bordes visible, Procesar deshabilitado';
  });

  await recargar();
  await caso('JPEG con orientación EXIF 6', async () => {
    // Cuadrantes: rojo arriba a la izquierda, verde arriba a la derecha, azul abajo a la izquierda, blanco.
    const base64 = await pagina.evaluate(() => {
      const l = document.createElement('canvas');
      l.width = 320; l.height = 200;
      const c = l.getContext('2d');
      ['#f00', '#0f0', '#00f', '#fff'].forEach((color, i) => { c.fillStyle = color; c.fillRect((i % 2) * 160, Math.floor(i / 2) * 100, 160, 100); });
      return l.toDataURL('image/jpeg', 0.95).split(',')[1];
    });
    await subir(pagina, 'izquierda', guardar('girada.jpg', conOrientacion(Buffer.from(base64, 'base64'), 6)));
    const zona = pagina.locator('input[data-lado="izquierda"]').locator('..');
    exigir((await zona.innerText()).includes('200 × 320'), `medidas: ${await zona.innerText()}`);
    const esquinas = await zona.locator('img').evaluate(async img => {
      await img.decode();
      const c = new OffscreenCanvas(img.naturalWidth, img.naturalHeight).getContext('2d');
      c.drawImage(img, 0, 0);
      return [[20, 20], [180, 20], [20, 300], [180, 300]].map(([x, y]) => [...c.getImageData(x, y, 1, 1).data.slice(0, 3)]
        .map(v => (v > 128 ? 1 : 0)).join(''));
    });
    // Giro de 90° horario: azul, rojo, blanco, verde.
    exigir(esquinas.join() === '001,100,111,010', `esquinas ${esquinas.join()}`);
    await captura('exif');
    return '320×200 se carga como 200×320 girada 90° horario';
  });

  await recargar();
  await caso('cancelar y volver a procesar', async () => {
    await ejemplo(pagina, 'escalones', 'alineado');
    await pagina.click('[data-grupo="estereo"] summary');
    await pagina.selectOption('[data-campo="ladoMaximo"]', '960');
    await pagina.click('[data-accion="aplicar-estereo"]');
    await pagina.locator('[data-accion="cancelar"]').click();
    await esperarEstado(pagina, 'listo');
    await pagina.waitForTimeout(500);
    exigir(await estadoDe(pagina) === 'listo' && await pagina.locator('[data-visor]').isHidden(), 'quedó resultado o error tras cancelar');
    await captura('cancelado');
    await pagina.click('[data-accion="procesar"]');
    await esperarEstado(pagina, 'terminado');
    const workers = await pagina.evaluate(() => window.__workers.length);
    exigir(workers === 2, `${workers} workers, se esperaban 2 (uno nuevo tras cancelar)`);
    return 'vuelve a "listo" y el siguiente proceso termina con un worker nuevo';
  });

  for (const [nombre, izquierda, derecha] of [
    ['ruido', ruido(11), ruido(977)],
    ['escenas distintas', crearPar({ escena: 'escalones', semilla: 1 }).izquierda, crearPar({ escena: 'esferas', semilla: 9 }).derecha],
  ]) {
    await recargar();
    await caso(`sin correspondencia (${nombre})`, async () => {
      await subir(pagina, 'izquierda', guardar('a.png', png(izquierda)));
      await subir(pagina, 'derecha', guardar('b.png', png(derecha)));
      await pagina.click('[data-accion="procesar"]');
      await pagina.waitForFunction(() => ['terminado', 'error'].includes(document.documentElement.dataset.estado), null, { timeout: 90000 });
      const estado = await estadoDe(pagina);
      await captura(`sin-correspondencia-${nombre.replace(' ', '-')}`);
      exigir(estado === 'error', `estado ${estado}; avisos: ${await pagina.locator('.mensaje.aviso').allInnerTexts()}`);
      return await pagina.locator('.mensaje.error').innerText();
    }, ['error en el worker']);
  }

  await recargar();
  await caso('parámetro inválido y medidas distintas', async () => {
    await ejemplo(pagina, 'escalones', 'alineado');
    await pagina.fill('[data-campo="paso"]', '0');
    await pagina.locator('[data-campo="paso"]').dispatchEvent('change');
    const invalido = await pagina.locator('.parametros .mensaje.error').innerText();
    await captura('parametro-invalido');
    await subir(pagina, 'izquierda', guardar('grande.png', png(ruido(1, 320, 240))));
    await subir(pagina, 'derecha', guardar('chica.png', png(ruido(2, 200, 200))));
    const medidas = await pagina.locator('main > .mensaje.error').innerText();
    await captura('medidas-distintas');
    return `"${invalido}" / "${medidas}"`;
  }, ['[demo] parámetros']);

  // Demora la decodificación de los archivos cuyo nombre empieza con "lenta".
  const demorarCargas = () => pagina.evaluate(() => {
    const original = window.createImageBitmap.bind(window);
    window.__lentas = 0;
    window.createImageBitmap = async (origen, ...resto) => {
      const bitmap = await original(origen, ...resto);
      if (origen.name?.startsWith('lenta')) {
        await new Promise(r => setTimeout(r, 1500));
        window.__lentas++;
      }
      return bitmap;
    };
  });
  const textoZona = lado => pagina.locator(`input[data-lado="${lado}"]`).locator('..').innerText();
  const esperarLentas = async n => {
    await pagina.waitForFunction(x => window.__lentas === x, n);
    await cuadros(pagina);
  };
  const cambiar = async (campo, valor) => {
    await pagina.fill(`[data-campo="${campo}"]`, valor);
    await pagina.locator(`[data-campo="${campo}"]`).dispatchEvent('change');
    await cuadros(pagina);
  };
  const abrirEstereo = () => pagina.click('[data-grupo="estereo"] summary');
  const terminarProceso = async boton => {
    await pagina.click(boton);
    await pagina.waitForFunction(() => ['terminado', 'error'].includes(document.documentElement.dataset.estado), null, { timeout: 90000 });
    await cuadros(pagina);
  };
  const aplicarEstereo = async () => {
    await terminarProceso('[data-accion="aplicar-estereo"]');
    exigir(await estadoDe(pagina) === 'terminado', `estado ${await estadoDe(pagina)}`);
  };

  await recargar();
  await caso('malla vacía oculta el modelo anterior', async () => {
    await ejemplo(pagina, 'escalones', 'alineado');
    await abrirEstereo();
    await pagina.selectOption('[data-campo="orden"]', 'invertido');
    await aplicarEstereo();
    const [, t] = await cantidades(pagina);
    exigir(t === 0, `${t} triángulos, se esperaba la malla vacía`);
    exigir(await pagina.locator('[data-visor]').isHidden(), 'sigue visible el modelo anterior');
    const avisos = await pagina.locator('ul.mensaje.aviso').innerText();
    exigir(avisos.includes('No se pudo calcular ninguna profundidad'), `avisos: ${avisos}`);
    await captura('malla-vacia');
    // Sin línea base la profundidad es relativa: el aviso se vuelve a evaluar sin repetir el proceso.
    await cambiar('lineaBase', '');
    const relativa = await pagina.locator('ul.mensaje.aviso').allInnerTexts();
    const [, tr] = await cantidades(pagina);
    exigir(relativa.join().includes('ninguna profundidad') === false || tr === 0, `aviso viejo con ${tr} triángulos`);
    exigir(await pagina.locator('[data-visor]').isHidden() === (tr === 0), `visor y malla no coinciden (${tr} triángulos)`);
    console.log(`     sin línea base: ${tr} triángulos; avisos: ${relativa.join().replace(/\s+/g, ' ')}`);
    await pagina.selectOption('[data-campo="orden"]', 'auto');
    await aplicarEstereo();
    const { varianza } = await lienzo(pagina);
    exigir(varianza > 50, `lienzo vacío al volver (varianza ${varianza.toFixed(1)})`);
    return `0 triángulos con el visor oculto; vuelve con varianza ${varianza.toFixed(0)}`;
  });

  await recargar();
  await caso('cargas de archivos viejas descartadas', async () => {
    const lenta = guardar('lenta.png', png(ruido(3)));
    await demorarCargas();
    await pagina.setInputFiles('input[data-lado="izquierda"]', lenta);
    await ejemplo(pagina, 'escalones', 'alineado');
    await esperarLentas(1);
    const zona = await textoZona('izquierda');
    exigir(zona.includes('escalones') && !zona.includes('lenta'), `izquierda: ${zona}`);
    exigir(await estadoDe(pagina) === 'terminado', `estado ${await estadoDe(pagina)}`);
    await pagina.setInputFiles('input[data-lado="izquierda"]', lenta);
    await subir(pagina, 'izquierda', guardar('nueva.png', png(ruido(4))));
    await esperarLentas(2);
    exigir((await textoZona('izquierda')).includes('nueva.png'), `ganó la primera: ${await textoZona('izquierda')}`);
    // Los dos lados a la vez: ninguno se descarta.
    await pagina.setInputFiles('input[data-lado="izquierda"]', lenta);
    await subir(pagina, 'derecha', guardar('otra.png', png(ruido(5))));
    await esperarLentas(3);
    exigir((await textoZona('izquierda')).includes('lenta.png') && (await textoZona('derecha')).includes('otra.png'),
      'cargar los dos lados a la vez descartó uno');
    return 'ejemplo y archivo posterior ganan a la carga lenta; dos lados a la vez se conservan';
  });

  await recargar();
  await caso('archivo inválido conserva los bordes', async () => {
    await subir(pagina, 'izquierda', guardar('sola.png', png(crearPar({ escena: 'escalones' }).izquierda)));
    await pagina.click('[data-pestania="bordes"]');
    await pagina.locator('.visores img').waitFor();
    await pagina.setInputFiles('input[data-lado="derecha"]', guardar('rota.png', Buffer.from('no es una imagen')));
    await pagina.locator('main > .mensaje.error').waitFor();
    await cuadros(pagina);
    exigir(await pagina.locator('.visores img').count() === 1, 'se perdieron los bordes de la foto izquierda');
    return 'error informado y bordes visibles';
  }, ['[demo]', 'CARGA_FALLIDA']);

  await recargar();
  await caso('rango manual y campo corte', async () => {
    await ejemplo(pagina, 'escalones', 'alineado');
    await abrirEstereo();
    await pagina.check('[data-campo="rangoManual"]');
    exigir(await pagina.locator('[data-campo="numDisp"]').count() === 1, 'no aparecieron los campos del rango');
    await ejemplo(pagina, 'esferas', 'mano');
    exigir(!await pagina.isChecked('[data-campo="rangoManual"]'), 'el rango manual quedó puesto');
    const minimos = await pagina.evaluate(() => ['corte', 'lineaBase'].map(c => Number(document.querySelector(`[data-campo="${c}"]`).min)));
    exigir(minimos.every(m => m > 0), `min de corte y línea base: ${minimos}`);
    await cambiar('corte', '0');
    const error = await pagina.locator('.parametros .mensaje.error').innerText();
    exigir(error.includes('corte'), `error del panel: ${error}`);
    return `rango automático en el par nuevo; min ${minimos.join(' y ')}; "${error}"`;
  }, ['[demo] parámetros']);

  await recargar();
  await caso('borrar la focal vuelve a la del proceso', async () => {
    const par = crearPar({ escena: 'escalones', variante: 'alineado' });
    await subir(pagina, 'izquierda', guardar('izquierda.png', png(par.izquierda)));
    await subir(pagina, 'derecha', guardar('derecha.png', png(par.derecha)));
    await terminarProceso('[data-accion="procesar"]');
    const ancho = async () => {
      const ply = (await descargas(pagina, 'ply', 1))['modelo.ply'];
      const fin = ply.indexOf('end_header\n') + 'end_header\n'.length;
      const n = Number(/element vertex (\d+)/.exec(ply.subarray(0, fin).toString('ascii'))[1]);
      let minimo = Infinity, maximo = -Infinity;
      for (let i = 0; i < n; i++) {
        const x = ply.readFloatLE(fin + i * 27);
        minimo = Math.min(minimo, x);
        maximo = Math.max(maximo, x);
      }
      return maximo - minimo;
    };
    const inicial = await ancho();
    const medidas = [];
    for (const accion of ['vaciar', 'restablecer']) {
      await cambiar('focal', '200');
      const conFocal = await ancho();
      exigir(conFocal < inicial / 2, `la focal no cambió el modelo (${conFocal} contra ${inicial})`);
      if (accion === 'vaciar') await cambiar('focal', '');
      else await pagina.click('[data-accion="restablecer"]');
      await cuadros(pagina);
      const despues = await ancho();
      exigir(Math.abs(despues - inicial) < 1e-3 * inicial, `${accion}: ancho ${despues}, inicial ${inicial}`);
      medidas.push(`${accion}: ${conFocal.toFixed(3)} -> ${despues.toFixed(3)}`);
    }
    return `ancho inicial ${inicial.toFixed(3)}; ${medidas.join('; ')}`;
  });

  await recargar();
  await caso('sin rectificar: error solo si es comparable', async () => {
    await ejemplo(pagina, 'escalones', 'alineado');
    await abrirEstereo();
    await pagina.uncheck('[data-campo="rectificar"]');
    const hay = [];
    for (const [eje, orden, esperado] of [['auto', 'auto', 1], ['auto', 'invertido', 0], ['vertical', 'auto', 0], ['horizontal', 'directo', 1]]) {
      await pagina.selectOption('[data-campo="eje"]', eje);
      await pagina.selectOption('[data-campo="orden"]', orden);
      await terminarProceso('[data-accion="aplicar-estereo"]');
      const n = await pagina.locator('[data-pestania="error"]').count();
      exigir(n === esperado, `eje ${eje}, orden ${orden}: ${n} pestañas de error, se esperaban ${esperado} (estado ${await estadoDe(pagina)})`);
      hay.push(`${eje}/${orden}: ${n ? 'sí' : 'no'} (${await estadoDe(pagina)})`);
    }
    return hay.join(', ');
  }, ['error en el worker', '[demo]']);

  await recargar();
  await caso('aviso de poco desfase', async () => {
    // Plano frontal con 40 px de desfase uniforme.
    const base = ruido(21, 360, 240);
    const recorte = desde => {
      const datos = new Uint8ClampedArray(4 * 320 * 240);
      for (let y = 0; y < 240; y++) datos.set(base.datos.subarray(4 * (360 * y + desde), 4 * (360 * y + desde + 320)), 4 * 320 * y);
      return { ancho: 320, alto: 240, datos };
    };
    await subir(pagina, 'izquierda', guardar('plano-i.png', png(recorte(0))));
    await subir(pagina, 'derecha', guardar('plano-d.png', png(recorte(40))));
    await terminarProceso('[data-accion="procesar"]');
    const avisos = await pagina.locator('ul.mensaje.aviso').innerText();
    exigir(avisos.includes('poca diferencia de profundidad o poco desfase'), avisos);
    return avisos.replace(/\s+/g, ' ');
  });

  await recargar();
  await caso('recuperación de WebGL', async () => {
    await ejemplo(pagina, 'escalones', 'alineado');
    await pagina.evaluate(() => {
      const canvas = document.querySelector('[data-visor] canvas');
      window.__perdida = (canvas.getContext('webgl2') ?? canvas.getContext('webgl')).getExtension('WEBGL_lose_context');
      window.__perdida.loseContext();
    });
    await pagina.locator('[data-modo="malla"]:disabled').waitFor();
    await pagina.evaluate(() => window.__perdida.restoreContext());
    await pagina.locator('[data-modo="malla"]:enabled').waitFor();
    exigir(await pagina.locator('[data-accion="reiniciar"]').isEnabled(), 'Reiniciar sigue deshabilitado');
    exigir(await pagina.locator('.panel [role="alert"]').count() === 0, 'quedó el mensaje de error');
    const { varianza } = await lienzo(pagina, join(capturas, `${perfil}-3d-restaurado.png`));
    exigir(varianza > 50, `lienzo vacío (varianza ${varianza.toFixed(1)})`);
    return `error y botones se recuperan; varianza ${varianza.toFixed(0)}`;
  }, ['WebGL', 'CONTEXT_LOST', 'Context Lost']);

  await contexto.close();
}

// ---------- fase de desarrollo: color y GLB ----------
async function colores(pagina) {
  return pagina.evaluate(async modulo => {
    const THREE = await import('/@id/three');
    const { crearObjeto3D, liberarObjeto3D } = await import(modulo);
    const renderer = new THREE.WebGLRenderer({ antialias: false });
    renderer.setSize(64, 64, false);
    const camara = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
    const gl = renderer.getContext();
    const valores = [0, 8, 32, 64, 128, 188, 220, 255];
    const muestras = [...valores.map(v => [v, v, v]), [200, 60, 30], [30, 200, 90]];
    const dibujar = (color, modo, conTextura, sinCorreccion) => {
      const malla = {
        posiciones: Float32Array.of(-1, -1, -1, 1, -1, -1, 1, 1, -1, -1, 1, -1),
        normales: Float32Array.of(0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1),
        uvs: Float32Array.of(0, 1, 1, 1, 1, 0, 0, 0),
        colores: Uint8Array.from([0, 1, 2, 3].flatMap(() => color)),
        indices: Uint32Array.of(0, 1, 2, 0, 2, 3),
      };
      const textura = conTextura ? { ancho: 2, alto: 2, datos: Uint8ClampedArray.from([0, 1, 2, 3].flatMap(() => [...color, 255])) } : null;
      if (modo === 'puntos') malla.posiciones = Float32Array.of(0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1);
      const objeto = crearObjeto3D(THREE, malla, { modo, textura, tamanoPunto: 40 });
      if (sinCorreccion) objeto.material.onBeforeCompile = () => {};
      if (sinCorreccion) objeto.material.customProgramCacheKey = () => 'sin';
      const escena = new THREE.Scene();
      escena.add(objeto);
      renderer.render(escena, camara);
      const p = new Uint8Array(4);
      gl.readPixels(32, 32, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, p);
      liberarObjeto3D(objeto);
      return [p[0], p[1], p[2]];
    };
    const diferencia = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
    const peor = { textura: 0, vertice: 0, puntos: 0 };
    for (const color of muestras) {
      peor.textura = Math.max(peor.textura, diferencia(color, dibujar(color, 'malla', true)));
      peor.vertice = Math.max(peor.vertice, diferencia(color, dibujar(color, 'malla', false)));
      peor.puntos = Math.max(peor.puntos, diferencia(color, dibujar(color, 'puntos', false)));
    }
    const control = dibujar([128, 128, 128], 'malla', false, true)[0];
    renderer.dispose();
    renderer.forceContextLoss();
    return { peor, control };
  }, `/@fs${RAIZ}src/three/objeto.js`);
}

/** Carga el GLB con GLTFLoader y lo dibuja desde la cámara de referencia: tiene que verse como la foto izquierda. */
async function cargarGLB(pagina, glb) {
  return pagina.evaluate(async ([datos, sintetico]) => {
    const THREE = await import('/@id/three');
    const { GLTFLoader } = await import('/@id/three/examples/jsm/loaders/GLTFLoader.js');
    const { crearPar } = await import(sintetico);
    const bytes = await (await fetch(`data:application/octet-stream;base64,${datos}`)).arrayBuffer();
    const gltf = await new GLTFLoader().parseAsync(bytes, '');
    let malla = null;
    gltf.scene.traverse(o => { if (o.isMesh) malla = o; });
    const par = crearPar({ escena: 'escalones', variante: 'alineado' });
    const { ancho, alto, datos: foto } = par.izquierda;
    const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
    renderer.setSize(ancho, alto);
    renderer.setClearColor(0xff00ff);
    const camara = new THREE.PerspectiveCamera(2 * Math.atan(alto / 2 / par.focalPx) * 180 / Math.PI, ancho / alto, 0.01, 1000);
    renderer.render(gltf.scene, camara);
    const copia = new OffscreenCanvas(ancho, alto).getContext('2d');
    copia.drawImage(renderer.domElement, 0, 0);
    const p = copia.getImageData(0, 0, ancho, alto).data;
    let cubiertos = 0, suma = 0, vertical = 0, espejo = 0;
    for (let y = 0; y < alto; y++) {
      for (let x = 0; x < ancho; x++) {
        const i = 4 * (y * ancho + x);
        if (p[i] === 255 && p[i + 1] === 0 && p[i + 2] === 255) continue;
        cubiertos++;
        const dif = j => (Math.abs(p[i] - foto[j]) + Math.abs(p[i + 1] - foto[j + 1]) + Math.abs(p[i + 2] - foto[j + 2])) / 3;
        suma += dif(i);
        vertical += dif(4 * ((alto - 1 - y) * ancho + x));
        espejo += dif(4 * (y * ancho + ancho - 1 - x));
      }
    }
    const imagen = renderer.domElement.toDataURL('image/png').split(',')[1];
    const caja = new THREE.Box3().setFromObject(gltf.scene);
    const salida = {
      vertices: malla.geometry.attributes.position.count, triangulos: malla.geometry.index.count / 3,
      textura: `${malla.material.map.image.width}×${malla.material.map.image.height}`,
      material: malla.material.type, min: caja.min.toArray(), max: caja.max.toArray(),
      cobertura: cubiertos / (ancho * alto), diferencia: suma / cubiertos, volteada: vertical / cubiertos, espejada: espejo / cubiertos, imagen,
    };
    renderer.dispose();
    renderer.forceContextLoss();
    return salida;
  }, [glb.toString('base64'), `/@fs${RAIZ}src/sintetico/index.js`]);
}

let servidor = null, navegador = null;
try {
  mkdirSync(capturas, { recursive: true });
  const outDir = join(temporal, 'dist');
  await build({ root: DEMO, logLevel: 'warn', build: { outDir, emptyOutDir: true } });
  console.log(`build de producción: ${readdirSync(join(outDir, 'assets')).join(', ')}`);
  servidor = await preview({ root: DEMO, logLevel: 'warn', build: { outDir }, preview: { port: 5175, strictPort: true } });
  navegador = await chromium.launch({
    args: ['--enable-unsafe-swiftshader'],
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
  });
  for (const [perfil, opciones] of perfiles) await escenarios(navegador, perfil, opciones);
  await servidor.close();
  servidor = null;

  // Sin preoptimizarlos, Vite recarga la página al descubrir GLTFLoader en medio de la prueba.
  servidor = await createServer({
    root: DEMO, logLevel: 'warn', optimizeDeps: { include: ['three', 'three/examples/jsm/loaders/GLTFLoader.js'] },
  });
  await servidor.listen();
  const { contexto, pagina, errores } = await abrir(navegador, PERFILES.escritorio);
  await ejemplo(pagina, 'escalones', 'alineado');
  informar(await estadoDe(pagina) === 'terminado' && errores.length === 0, 'desarrollo: ejemplo escalones', errores.join(' | '));

  const c = await colores(pagina);
  informar(Math.max(...Object.values(c.peor)) <= 2 && c.control > 170, 'color sRGB del visor',
    `peor diferencia por canal: textura ${c.peor.textura}, color por vértice ${c.peor.vertice}, puntos ${c.peor.puntos}; `
    + `control sin corrección: 128 se ve ${c.control}`);

  if (glbGuardado === null) informar(false, 'GLB con GLTFLoader', 'no se descargó ningún GLB');
  else {
    const g = await cargarGLB(pagina, glbGuardado.bytes);
    writeFileSync(join(capturas, 'glb-gltfloader.png'), Buffer.from(g.imagen, 'base64'));
    const ok = g.vertices === glbGuardado.vertices && g.triangulos === glbGuardado.triangulos && g.max[2] < 0
      && g.cobertura > 0.6 && g.diferencia < 12 && g.diferencia * 2 < Math.min(g.volteada, g.espejada);
    informar(ok, 'GLB con GLTFLoader', `${g.vertices} v, ${g.triangulos} t, textura ${g.textura}, ${g.material}, `
      + `caja [${g.min.map(x => x.toFixed(2))}] a [${g.max.map(x => x.toFixed(2))}], cobertura ${(100 * g.cobertura).toFixed(1)} %, `
      + `diferencia media con la foto ${g.diferencia.toFixed(1)} (volteada ${g.volteada.toFixed(1)}, espejada ${g.espejada.toFixed(1)})`);
  }
  informar(errores.length === 0, 'desarrollo: consola sin errores', errores.join(' | '));
  await contexto.close();
} finally {
  if (navegador !== null) await navegador.close();
  if (servidor !== null) await servidor.close();
  rmSync(join(temporal, 'dist'), { recursive: true, force: true });
}
console.log(`\nCapturas: ${capturas}\nDescargas y entradas: ${temporal}`);
console.log(fallas ? `${fallas} fallas` : 'Sin fallas');
process.exitCode = fallas ? 1 : 0;
