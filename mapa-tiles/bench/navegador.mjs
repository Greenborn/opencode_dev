// Benchmark en Chrome. Uso: npm run bench:navegador [-- --escena=id]
// Por escena, 300 cuadros con recorrido fijo: CPU p95 sin y con freno 6x, draw calls, memoria de GPU, asignaciones
// del código de src/ y tiempo de GPU si hay extensión. Escribe bench/resultados/navegador.json y sale con código 1
// si se excede bench/presupuestos.json. CHROME_PATH permite elegir otro ejecutable.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus, platform, release, totalmem } from 'node:os';
import { abrirChrome, servir, vigilar } from './pagina/servidor.mjs';

const CUADROS = 300, CALENTAMIENTO = 30000, FRENO = 6;
const opcion = n => process.argv.find(a => a.startsWith(`--${n}=`))?.slice(n.length + 3);
const solo = opcion('escena');
const presupuestos = JSON.parse(readFileSync(new URL('./presupuestos.json', import.meta.url), 'utf8')).navegador;
// La GPU del equipo, también en modo sin ventana. El informe dice cuál usó Chrome.
const ARGS_GPU = ['--use-angle=gl-egl', '--ignore-gpu-blocklist'];

const percentil = (datos, p) => [...datos].sort((a, b) => a - b)[Math.min(datos.length - 1, Math.floor(datos.length * p))];

/** Bytes muestreados cuya pila pasa por src/: cada nodo sin url (nativo) hereda la de quien lo llamó. */
function bytesDelPaquete(nodo, propio = false) {
  const { url } = nodo.callFrame;
  const esPropio = url === '' ? propio : url.includes('/src/') && !url.includes('node_modules');
  let total = esPropio ? nodo.selfSize : 0;
  for (const hijo of nodo.children) total += bytesDelPaquete(hijo, esPropio);
  return total;
}

/** Funciones del paquete que más asignan, para el informe. */
function mayores(nodo, propio = null, salida = new Map()) {
  const { url, functionName, lineNumber } = nodo.callFrame;
  let dueno = propio;
  if (url !== '') dueno = url.includes('/src/') ? `${url.slice(url.indexOf('/src/') + 1).split('?')[0]}:${lineNumber + 1} ${functionName}` : null;
  if (dueno !== null && nodo.selfSize > 0) salida.set(dueno, (salida.has(dueno) ? salida.get(dueno) : 0) + nodo.selfSize);
  for (const hijo of nodo.children) mayores(hijo, dueno, salida);
  return salida;
}

async function medirEscena(navegador, url, id) {
  const contexto = await navegador.newContext({ viewport: { width: 1366, height: 768 } });
  try {
    const pagina = await contexto.newPage();
    const errores = vigilar(pagina);
    await pagina.goto(`${url}/bench/pagina/index.html`);
    await pagina.waitForFunction(() => window.bench !== undefined, null, { timeout: 30000 });
    const datos = await pagina.evaluate(i => window.bench.preparar(i), id);
    await pagina.evaluate(n => window.bench.calentar(n), CALENTAMIENTO);
    const normal = await pagina.evaluate(n => window.bench.medir(n), CUADROS);

    const cdp = await contexto.newCDPSession(pagina);
    await cdp.send('HeapProfiler.enable');
    await cdp.send('HeapProfiler.startSampling', {
      samplingInterval: 64, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true,
    });
    await pagina.evaluate(n => window.bench.medir(n), CUADROS);
    const { profile } = await cdp.send('HeapProfiler.stopSampling');

    await cdp.send('Emulation.setCPUThrottlingRate', { rate: FRENO });
    const frenado = await pagina.evaluate(n => window.bench.medir(n), CUADROS);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });

    const asignaciones = [...mayores(profile.head)].sort((a, b) => b[1] - a[1]).slice(0, 5)
      .map(([donde, bytes]) => ({ donde, bytesPorCuadro: bytes / CUADROS }));
    return {
      id, gpu: datos.gpu, dibujosTope: datos.dibujosTope,
      cpuP95Ms: percentil(normal.cpu, 0.95), cpuMedianaMs: percentil(normal.cpu, 0.5),
      cpuP95MsFreno6x: percentil(frenado.cpu, 0.95),
      gpuP95Ms: normal.gpu.length > 0 ? percentil(normal.gpu, 0.95) : null,
      dibujos: normal.dibujos, subidas: normal.subidas, instancias: normal.instancias, sprites: datos.sprites,
      bytesGpuMetricas: normal.bytesGpuMetricas, bytesGpuMedidos: normal.bytesGpuMedidos,
      bytesPorCuadro: bytesDelPaquete(profile.head) / CUADROS, asignaciones,
      errores: normal.errorGl === 0 ? errores : [...errores, `glError ${normal.errorGl}`],
    };
  } finally {
    await contexto.close();
  }
}

let servidor = null, navegador = null, gpu = '';
const resultados = [];
let excedidos = 0;
try {
  servidor = await servir('');
  navegador = await abrirChrome(ARGS_GPU);
  const pagina = await navegador.newPage();
  await pagina.goto(`${servidor.url}/bench/pagina/index.html`);
  await pagina.waitForFunction(() => window.bench !== undefined, null, { timeout: 30000 });
  const todas = await pagina.evaluate(() => window.bench.ids);
  await pagina.close();
  const ids = solo === undefined ? todas : todas.filter(i => i === solo);
  if (ids.length === 0) throw new Error(`No existe la escena "${solo}". Hay: ${todas.join(', ')}`);

  const equipo = {
    cpu: cpus()[0].model, nucleos: cpus().length, memoriaGiB: Math.round(totalmem() / 2 ** 30),
    sistema: `${platform()} ${release()}`, node: process.version, chrome: navegador.version(),
  };
  console.log(`${equipo.cpu} (${equipo.nucleos} hilos) · Chrome ${equipo.chrome} · 1366x768 · ${CUADROS} cuadros`);

  for (const id of ids) {
    const r = await medirEscena(navegador, servidor.url, id);
    if (resultados.length === 0) console.log(`GPU: ${r.gpu}\n`);
    gpu = r.gpu;
    const memoria = Math.max(r.bytesGpuMetricas, r.bytesGpuMedidos) / 2 ** 20;
    const medidas = [
      ['CPU p95 (ms)', r.cpuP95Ms, presupuestos.cpuCuadroP95Ms],
      [`CPU p95 freno ${FRENO}x (ms)`, r.cpuP95MsFreno6x, presupuestos.cpuCuadroP95MsFreno6x],
      ['draw calls', r.dibujos, presupuestos[r.dibujosTope]],
      ['memoria GPU (MiB)', memoria, presupuestos.memoriaGpuMiB],
      ['asignado por cuadro (B)', r.bytesPorCuadro, presupuestos.bytesPorCuadro],
    ];
    console.log(`${id}`);
    for (const [nombre, valor, tope] of medidas) {
      if (tope === undefined) throw new Error(`Falta el presupuesto de "${nombre}" en bench/presupuestos.json`);
      const bien = valor <= tope;
      if (!bien) excedidos++;
      console.log(`  ${bien ? 'ok      ' : 'EXCEDIDO'} ${nombre.padEnd(28)} ${Number(valor.toFixed(3)).toString().padStart(9)} / ${tope}`);
    }
    console.log(`           subidas máximas por cuadro ${r.subidas} · instancias ${r.instancias} (${r.sprites} sprites) · mediana CPU ${r.cpuMedianaMs.toFixed(3)} ms · `
      + `GPU p95 ${r.gpuP95Ms === null ? 'no disponible' : `${r.gpuP95Ms.toFixed(3)} ms`} · `
      + `bytesGpu metricas ${(r.bytesGpuMetricas / 2 ** 20).toFixed(2)} / medidos ${(r.bytesGpuMedidos / 2 ** 20).toFixed(2)} MiB`);
    if (r.bytesPorCuadro > presupuestos.bytesPorCuadro) {
      for (const a of r.asignaciones) console.log(`           ${a.bytesPorCuadro.toFixed(1).padStart(8)} B  ${a.donde}`);
    }
    if (r.instancias < r.sprites) r.errores.push(`no se dibujaron los ${r.sprites} sprites (${r.instancias} instancias)`);
    for (const e of r.errores) console.log(`  ERROR ${e}`);
    if (r.errores.length > 0) excedidos++;
    resultados.push(r);
  }

  const carpeta = new URL('./resultados/', import.meta.url);
  mkdirSync(carpeta, { recursive: true });
  writeFileSync(new URL('navegador.json', carpeta),
    `${JSON.stringify({ fecha: new Date().toISOString(), equipo, gpu, presupuestos, resultados }, null, 2)}\n`);
  console.log(`\nExcedidos: ${excedidos}. Sin medir: cuadroP95MsMovil (${presupuestos.cuadroP95MsMovil} ms), necesita un celular real (T29).`);
  if (excedidos > 0) process.exitCode = 1;
} finally {
  await navegador?.close();
  await servidor?.cerrar();
}
