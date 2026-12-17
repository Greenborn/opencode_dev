import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { createInterface } from 'node:readline';

const execFileAsync = promisify(execFile);

export function validarRuta(ruta) {
  if (ruta === undefined || ruta === null || ruta === '') return '/';
  if (typeof ruta !== 'string' || !ruta.startsWith('/') || ruta.includes('..')) return null;
  return /^[A-Za-z0-9/._ -]+$/.test(ruta) ? ruta : null;
}

export function formatearLegible(kb) {
  const unidades = ['KB', 'MB', 'GB', 'TB', 'PB'];
  let valor = Number(kb);
  if (!Number.isFinite(valor) || valor < 0) return '0 KB';
  let i = 0;
  while (valor >= 1024 && i < unidades.length - 1) {
    valor /= 1024;
    i += 1;
  }
  return `${valor.toFixed(i === 0 ? 0 : 1)} ${unidades[i]}`;
}

export async function espacioDisco() {
  const { stdout } = await execFileAsync('df', ['-kP']).catch((err) => {
    // df sale con error si algún montaje es inaccesible, pero lista el resto.
    if (err.stdout) return err;
    throw err;
  });
  return stdout.split('\n')
    .filter((l) => /^\S+\s+\d+/.test(l.trim()))
    .map((l) => {
      const [fs, total, usado, disponible, uso, ...montado] = l.trim().split(/\s+/);
      return {
        fs,
        montado: montado.join(' ') || '/',
        total_kb: parseInt(total, 10) || 0,
        usado_kb: parseInt(usado, 10) || 0,
        disponible_kb: parseInt(disponible, 10) || 0,
        uso_pct: parseInt(uso, 10) || 0,
        total: formatearLegible(total),
        usado: formatearLegible(usado),
        disponible: formatearLegible(disponible),
      };
    })
    .filter((f) => f.fs.startsWith('/') && !f.fs.startsWith('/dev/loop'));
}

function lineas(comando, args, alLeer, signal) {
  return new Promise((resolve, reject) => {
    const child = spawn(comando, args, { stdio: ['ignore', 'pipe', 'ignore'], signal, killSignal: 'SIGKILL' });
    const rl = createInterface({ input: child.stdout });
    rl.on('line', alLeer);
    child.on('error', (err) => (err.name === 'AbortError' ? resolve() : reject(err)));
    child.on('close', () => resolve());
  });
}

export async function escanearDirectorio(ruta, alNodo, signal) {
  const dirs = new Set();
  await lineas('find', [ruta, '-mindepth', '1', '-maxdepth', '1', '-type', 'd'], (l) => dirs.add(l), signal);
  await lineas('du', ['-a', '-k', '--max-depth=1', ruta], (linea) => {
    const [kb, ...resto] = linea.split('\t');
    const hijo = resto.join('\t');
    if (!hijo.trim() || hijo === ruta) return;
    alNodo({
      nombre: hijo.split('/').filter(Boolean).pop() || hijo,
      ruta: hijo,
      tamano_kb: parseInt(kb, 10) || 0,
      tamano: formatearLegible(kb),
      esDirectorio: dirs.has(hijo),
    });
  }, signal);
}
