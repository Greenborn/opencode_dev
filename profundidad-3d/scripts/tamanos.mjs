// Empaqueta con Vite en memoria y mide el tamaño minificado y gzip. Tarea T16 de PLAN_PROFUNDIDAD_3D.md.
// Sale con código 1 si el núcleo más procesarPar excede el presupuesto.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { build } from 'vite';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const presupuestos = JSON.parse(readFileSync(raiz + 'bench/presupuestos.json', 'utf8'));

async function medir(entrada) {
  const salida = await build({
    configFile: false, root: raiz, logLevel: 'error',
    build: {
      write: false, minify: true, target: 'es2022', modulePreload: false,
      rollupOptions: {
        input: raiz + entrada, preserveEntrySignatures: 'strict',
        external: ['three', /^@greenborn\/controles-juego/],
        output: { format: 'es' },
      },
    },
  });
  const trozos = [salida].flat().flatMap(s => s.output).filter(t => t.type === 'chunk');
  const codigo = trozos.map(t => t.code).join('\n');
  if (!codigo.includes('export')) throw new Error(`${entrada}: el empaquetado quedó sin exportaciones`);
  return { bytes: Buffer.byteLength(codigo), gzip: gzipSync(codigo, { level: 9 }).length };
}

const ENTRADAS = [
  'src/index.js', 'src/bordes/index.js', 'src/registro/index.js', 'src/estereo/index.js', 'src/malla/index.js',
  'src/exportar/index.js', 'src/navegador/index.js', 'src/three/index.js', 'src/visor/index.js',
];

for (const entrada of ENTRADAS) {
  const { bytes, gzip } = await medir(entrada);
  console.log(`${entrada.padEnd(26)}${String(bytes).padStart(8)} bytes  ${String(gzip).padStart(7)} gzip`);
  if (entrada === 'src/index.js') {
    const tope = presupuestos.bytes.nucleoGzip;
    console.log(`  núcleo más procesarPar: ${gzip} de ${tope} bytes gzip${gzip > tope ? '  EXCEDE' : ''}`);
    if (gzip > tope) process.exitCode = 1;
  }
}
