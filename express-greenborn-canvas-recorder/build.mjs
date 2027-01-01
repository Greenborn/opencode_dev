import { build } from 'esbuild';
import { copyFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

const dist = resolve(import.meta.dirname, 'dist');

await mkdir(dist, { recursive: true });

// Sin minificar: reloj.js se serializa con toString() y se ejecuta en la página.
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
  copyFile(resolve(import.meta.dirname, 'src/index.d.ts'), resolve(dist, 'index.d.ts')),
  // Con "type": "module", TypeScript necesita un .d.cts para quien usa require.
  copyFile(resolve(import.meta.dirname, 'src/index.d.ts'), resolve(dist, 'index.d.cts')),
]);

console.log('[build] express-greenborn-canvas-recorder dist generado (ESM + CJS + .d.ts)');
