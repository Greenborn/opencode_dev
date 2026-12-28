import { spawn } from 'node:child_process';
import { promises as fs } from 'node:fs';
import os from 'node:os';

const MEMINFO_PATH = '/proc/meminfo';
const NET_DEV_PATH = '/proc/net/dev';
const INTERVALO_MS = 2000;
const TOP = 15;
const CLK_TCK = 100;
const MUESTREO_MS = 500;
// El kernel recorta `comm` (el nombre que dan `ps` y /proc/<pid>/stat) a 15 caracteres.
const LARGO_COMM = 15;
const LARGO_NOMBRE = 80;

// Snapshot previo de os.cpus() para calcular el uso por diferencia de tiempo
// de inactividad (idle) entre ticks, igual que herramientas tipo top.
let prevCpus = null;

function calcularUsoCpu() {
  const cpus = os.cpus();
  if (!prevCpus || prevCpus.length !== cpus.length) {
    prevCpus = cpus;
    return { general: 0, nucleos: cpus.map(() => 0), loadavg: os.loadavg() };
  }

  let totalIdleDelta = 0;
  let totalTickDelta = 0;
  const nucleos = cpus.map((cpu, i) => {
    const prev = prevCpus[i].times;
    const idleDelta = cpu.times.idle - prev.idle;
    const tickDelta =
      (cpu.times.user - prev.user) +
      (cpu.times.nice - prev.nice) +
      (cpu.times.sys - prev.sys) +
      (cpu.times.irq - prev.irq) +
      (cpu.times.idle - prev.idle);
    totalIdleDelta += idleDelta;
    totalTickDelta += tickDelta;
    const uso = tickDelta > 0 ? Math.max(0, 100 - (idleDelta / tickDelta) * 100) : 0;
    return Math.min(100, Math.round(uso * 10) / 10);
  });

  prevCpus = cpus;
  const general = totalTickDelta > 0
    ? Math.max(0, 100 - (totalIdleDelta / totalTickDelta) * 100)
    : 0;

  return {
    general: Math.min(100, Math.round(general * 10) / 10),
    nucleos,
    loadavg: os.loadavg(),
  };
}

// Node no expone swap vía `os`; se lee /proc/meminfo (Linux).
async function leerMeminfo() {
  const valores = {};
  try {
    const contenido = await fs.readFile(MEMINFO_PATH, 'utf8');
    for (const linea of contenido.split('\n')) {
      const match = linea.match(/^(\w+):\s+(\d+)\s*kB/);
      if (match) valores[match[1]] = Number(match[2]) * 1024;
    }
  } catch {
    // Sin /proc/meminfo (no Linux): calcularUsoRam cae a los valores de `os`
  }
  return valores;
}

async function calcularUsoRam() {
  const valores = await leerMeminfo();
  const total = valores.MemTotal || os.totalmem();
  const libre = valores.MemFree != null ? valores.MemFree : os.freemem();
  const buffers = valores.Buffers || 0;
  const cache = (valores.Cached || 0) + (valores.SReclaimable || 0);
  const shmem = valores.Shmem || 0;
  const kernel = Math.max(0, (valores.Slab || 0) - (valores.SReclaimable || 0));
  const disponible = valores.MemAvailable != null ? valores.MemAvailable : libre;
  const usada = Math.max(0, total - libre - buffers - cache);
  return {
    total,
    usada,
    libre,
    disponible,
    buffers,
    cache,
    shmem,
    kernel,
    uso_pct: total > 0 ? Math.round((usada / total) * 1000) / 10 : 0,
  };
}

async function calcularSwap() {
  const vacio = { disponible: false, total: 0, usada: 0, libre: 0, uso_pct: 0 };
  const valores = await leerMeminfo();
  const total = valores.SwapTotal || 0;
  if (total <= 0) return vacio;
  const libre = Math.min(valores.SwapFree || 0, total);
  const usada = Math.max(0, total - libre);
  return {
    disponible: true,
    total,
    usada,
    libre,
    uso_pct: Math.round((usada / total) * 1000) / 10,
  };
}

// Contadores acumulados de bytes recibidos/enviados por todas las interfaces, excepto loopback.
// Formato de /proc/net/dev: "iface: rx_bytes rx_packets ... (8 campos rx) tx_bytes ...".
async function leerContadoresRed() {
  try {
    const contenido = await fs.readFile(NET_DEV_PATH, 'utf8');
    let rx = 0;
    let tx = 0;
    for (const linea of contenido.split('\n')) {
      const idx = linea.indexOf(':');
      if (idx < 0) continue;
      const iface = linea.slice(0, idx).trim();
      if (!iface || iface === 'lo') continue;
      const campos = linea.slice(idx + 1).trim().split(/\s+/).map(Number);
      if (campos.length < 9) continue;
      rx += campos[0];
      tx += campos[8];
    }
    return { rx, tx };
  } catch {
    return null; // Sin /proc/net/dev (no Linux)
  }
}

// Tasa en vivo (bytes/s) entre dos lecturas consecutivas del snapshot.
let prevRedLive = null;

// Totales acumulados desde el último arranque del sistema (contadores del kernel).
async function calcularRed() {
  const ahora = Date.now();
  const actual = await leerContadoresRed();
  if (!actual) return { disponible: false, rx_bps: 0, tx_bps: 0, rx_total: 0, tx_total: 0 };
  const previo = prevRedLive;
  prevRedLive = { ...actual, t: ahora };
  const base = { disponible: true, rx_total: actual.rx, tx_total: actual.tx };
  if (!previo || actual.rx < previo.rx || actual.tx < previo.tx) {
    // Primera lectura o contador reiniciado (reinicio del sistema / desborde): sin tasa válida aún
    return { ...base, rx_bps: 0, tx_bps: 0 };
  }
  const segundos = (ahora - previo.t) / 1000;
  if (segundos <= 0) return { ...base, rx_bps: 0, tx_bps: 0 };
  return {
    ...base,
    rx_bps: Math.round((actual.rx - previo.rx) / segundos),
    tx_bps: Math.round((actual.tx - previo.tx) / segundos),
  };
}

function formatearKb(valorKb) {
  return `${Math.round((valorKb / 1024) * 10) / 10} MB`;
}

// Recupera de la línea de comandos el nombre que el kernel recortó. Devuelve solo el nombre
// (no los argumentos, que pueden traer secretos) y, si nada coincide, el `comm` original.
export function nombreCompleto(comm, cmdline) {
  if (Buffer.byteLength(comm) < LARGO_COMM) return comm;
  const [programa = '', script = ''] = String(cmdline).split('\0');
  const base = (ruta) => ruta.slice(ruta.lastIndexOf('/') + 1);
  const ejecutable = programa.split(' ')[0];
  // `programa` entero cubre los títulos puestos con process.title; `script`, los intérpretes.
  const nombre = [base(ejecutable), base(programa), programa, base(script)].find((c) => c.startsWith(comm));
  return nombre ? nombre.slice(0, LARGO_NOMBRE) : comm;
}

async function resolverNombre(pid, comm) {
  if (Buffer.byteLength(comm) < LARGO_COMM) return comm;
  try {
    return nombreCompleto(comm, await fs.readFile(`/proc/${pid}/cmdline`, 'utf8'));
  } catch {
    return comm; // el proceso terminó o no hay /proc
  }
}

function leerProcesos() {
  return new Promise((resolve) => {
    const vacio = { procesos: [], agregado: [], cantidad: 0, rss_total_kb: 0 };
    const child = spawn('ps', ['-e', '-o', 'pid=,rss=,%mem=,comm='], { stdio: ['ignore', 'pipe', 'ignore'] });
    let buffer = '';
    child.stdout.on('data', (chunk) => {
      buffer += chunk.toString();
    });
    child.on('error', () => resolve(vacio));
    child.on('close', async () => {
      const procesos = [];
      const porNombre = new Map();
      let rssTotalKb = 0;
      const lineas = buffer.split('\n')
        .map((linea) => linea.trim().match(/^(\d+)\s+(\d+)\s+(\d+(?:\.\d+)?)\s+(.*)$/))
        .filter(Boolean);
      const nombres = await Promise.all(lineas.map((m) => resolverNombre(m[1], m[4].trim() || '-')));
      for (const [i, match] of lineas.entries()) {
        const pid = Number(match[1]);
        const rssKb = Number(match[2]);
        const memPct = Number(match[3]);
        const comm = nombres[i];
        if (rssKb <= 0) continue;
        rssTotalKb += rssKb;
        procesos.push({
          pid,
          memoria: formatearKb(rssKb),
          memoria_kb: rssKb,
          pct: memPct,
          proceso: comm,
        });
        const agg = porNombre.get(comm) || { proceso: comm, cantidad: 0, memoria_kb: 0 };
        agg.cantidad += 1;
        agg.memoria_kb += rssKb;
        porNombre.set(comm, agg);
      }
      procesos.sort((a, b) => b.memoria_kb - a.memoria_kb);
      const agregado = [...porNombre.values()].sort((a, b) => b.memoria_kb - a.memoria_kb);
      resolve({ procesos, agregado, cantidad: procesos.length, rss_total_kb: rssTotalKb });
    });
  });
}

// Uso por nombre de proceso entre dos lecturas de ticks, como porcentaje de la capacidad total
// del host (todos los núcleos = 100 %), comparable con `cpu.general`.
export function agregarCpu(antes, despues, segundos, nucleos, top = TOP) {
  if (!antes?.size || segundos <= 0 || nucleos <= 0) return [];
  const porNombre = new Map();
  for (const [pid, d] of despues) {
    const a = antes.get(pid);
    // PID nuevo o reutilizado: sin base para medirlo en esta ventana.
    if (!a || a.proceso !== d.proceso || d.ticks < a.ticks) continue;
    const agg = porNombre.get(d.proceso) || { proceso: d.proceso, cantidad: 0, ticks: 0 };
    agg.cantidad += 1;
    agg.ticks += d.ticks - a.ticks;
    porNombre.set(d.proceso, agg);
  }
  return [...porNombre.values()]
    .map(({ proceso, cantidad, ticks }) => ({
      proceso,
      cantidad,
      pct: Math.round((ticks / CLK_TCK / segundos / nucleos) * 1000) / 10,
    }))
    .filter((p) => p.pct > 0)
    .sort((x, y) => y.pct - x.pct)
    .slice(0, top);
}

async function construirSnapshot() {
  const [ram, swap, lista, red] = await Promise.all([calcularUsoRam(), calcularSwap(), leerProcesos(), calcularRed()]);
  const agregado = lista.agregado.map((item) => ({
    ...item,
    memoria: formatearKb(item.memoria_kb),
    pct: ram.total > 0 ? Math.round(((item.memoria_kb * 1024) / ram.total) * 1000) / 10 : 0,
  }));
  return {
    timestamp: new Date().toISOString(),
    uptime_seg: os.uptime(),
    cpu: calcularUsoCpu(),
    ram: {
      ...ram,
      procesos: lista.procesos,
      procesos_agregado: agregado,
      procesos_cantidad: lista.cantidad,
      rss_total_kb: lista.rss_total_kb,
    },
    swap,
    red,
  };
}

async function leerTicksCpu() {
  const mapa = new Map();
  let pids;
  try {
    pids = (await fs.readdir('/proc')).filter((n) => /^\d+$/.test(n));
  } catch {
    return mapa;
  }
  await Promise.all(pids.map(async (pid) => {
    try {
      const stat = await fs.readFile(`/proc/${pid}/stat`, 'utf8');
      const comm = stat.slice(stat.indexOf('(') + 1, stat.lastIndexOf(')'));
      const campos = stat.slice(stat.lastIndexOf(')') + 2).split(' ');
      mapa.set(Number(pid), { proceso: await resolverNombre(pid, comm), ticks: Number(campos[11]) + Number(campos[12]) });
    } catch {
      // el proceso terminó entre readdir y readFile
    }
  }));
  return mapa;
}

// Uso de CPU por proceso medido sobre una ventana corta (no el promedio de vida de `ps`).
export async function procesosPorCpu() {
  const t0 = Date.now();
  const antes = await leerTicksCpu();
  await new Promise((r) => setTimeout(r, MUESTREO_MS));
  const despues = await leerTicksCpu();
  const segundos = (Date.now() - t0) / 1000;
  const lista = [];
  for (const [pid, d] of despues) {
    const a = antes.get(pid);
    if (!a) continue;
    const pct = ((d.ticks - a.ticks) / CLK_TCK / segundos) * 100;
    lista.push({ pid, proceso: d.proceso, cpu_pct: Math.round(pct * 10) / 10 });
  }
  lista.sort((x, y) => y.cpu_pct - x.cpu_pct);
  const porNombre = new Map();
  for (const p of lista) {
    const agg = porNombre.get(p.proceso) || { proceso: p.proceso, cantidad: 0, cpu_pct: 0 };
    agg.cantidad += 1;
    agg.cpu_pct = Math.round((agg.cpu_pct + p.cpu_pct) * 10) / 10;
    porNombre.set(p.proceso, agg);
  }
  const agregado = [...porNombre.values()].sort((x, y) => y.cpu_pct - x.cpu_pct);
  return { procesos: lista.slice(0, TOP), agregado: agregado.slice(0, TOP) };
}

export function procesosPorRam(snapshot) {
  return {
    procesos: (snapshot.ram.procesos || []).slice(0, TOP),
    agregado: (snapshot.ram.procesos_agregado || []).slice(0, TOP),
  };
}

// Muestrea cada 2 s para que CPU y tasas de red no dependan de la frecuencia con que
// se consulta. Los contadores crudos de red permiten al cliente acumular tráfico.
export function crearMuestreador({ intervaloMs = INTERVALO_MS } = {}) {
  let ultimo = null;
  let enCurso = null;
  let timer = null;
  let ticksPrevios = null;

  async function procesosCpu() {
    const actual = { ticks: await leerTicksCpu(), t: Date.now() };
    const previo = ticksPrevios;
    ticksPrevios = actual;
    if (!previo) return [];
    return agregarCpu(previo.ticks, actual.ticks, (actual.t - previo.t) / 1000, os.cpus().length);
  }

  function muestrear() {
    enCurso ??= construirSnapshot()
      .then(async (snapshot) => {
        snapshot.red.contadores = await leerContadoresRed();
        snapshot.cpu.procesos_agregado = await procesosCpu();
        ultimo = snapshot;
        return snapshot;
      })
      .finally(() => { enCurso = null; });
    return enCurso;
  }

  return {
    async obtener() {
      if (!timer) {
        timer = setInterval(() => muestrear().catch((err) => console.error('[recursos] Error al muestrear:', err.message)), intervaloMs);
        timer.unref();
      }
      return ultimo ?? muestrear();
    },
    detener() {
      clearInterval(timer);
      timer = null;
    },
  };
}
