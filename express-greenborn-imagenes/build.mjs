import { build } from 'esbuild';
import { copyFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

const dist = resolve(import.meta.dirname, 'dist');

await mkdir(dist, { recursive: true });

const optimizar = resolve(import.meta.dirname, 'src/optimizar.js');

const shared = {
  entryPoints: [resolve(import.meta.dirname, 'src/index.js')],
  bundle: true,
  platform: 'node',
  target: 'node20',
  packages: 'external',
  sourcemap: true,
};

await Promise.all([
  build({ ...shared, format: 'esm', outfile: resolve(dist, 'index.js') }),
  build({ ...shared, format: 'cjs', outfile: resolve(dist, 'index.cjs') }),
  build({ ...shared, entryPoints: [optimizar], format: 'esm', outfile: resolve(dist, 'optimizar.js') }),
  build({ ...shared, entryPoints: [optimizar], format: 'cjs', outfile: resolve(dist, 'optimizar.cjs') }),
  copyFile(resolve(import.meta.dirname, 'src/optimizar.d.ts'), resolve(dist, 'optimizar.d.ts')),
  copyFile(resolve(import.meta.dirname, 'src/index.d.ts'), resolve(dist, 'index.d.ts')),
]);

console.log('[build] express-greenborn-imagenes dist generado (ESM + CJS + .d.ts)');
