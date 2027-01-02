import { copyFile, mkdir, readFile, rm } from 'node:fs/promises';
import { build } from 'esbuild';

// FBXLoader deduce el tipo de una imagen incrustada por la extensión y la descarta si no la
// conoce. Blender las nombra "<modelo>.fbm", y el modelo queda negro: Chromium reconoce el
// formato por el contenido, así que alcanza con no descartarla.
const imagenesFbx = {
  name: 'imagenes-fbx',
  setup(b) {
    b.onLoad({ filter: /[\\/]FBXLoader\.js$/ }, async ({ path }) => {
      const original = await readFile(path, 'utf8');
      const contents = original.replace(
        /console\.warn\( 'FBXLoader: Image type "' \+ extension \+ '" is not supported\.' \);\s*return;/,
        "type = 'image/png';",
      );
      if (contents === original) throw new Error('Cambió FBXLoader: revisar el parche de imágenes de build.mjs');
      return { contents, loader: 'js' };
    });
  },
};

// El código de la página (con three) va como texto dentro del módulo de Node:
// así el paquete no resuelve rutas en tiempo de ejecución ni pide three al consumidor.
const pagina = await build({
  entryPoints: ['src/pagina/escena.js'],
  bundle: true,
  minify: true,
  format: 'iife',
  platform: 'browser',
  legalComments: 'inline',
  write: false,
  plugins: [imagenesFbx],
});

const incluirPagina = {
  name: 'pagina',
  setup(b) {
    b.onResolve({ filter: /^paquete:pagina$/ }, ({ path }) => ({ path, namespace: 'pagina' }));
    b.onLoad({ filter: /.*/, namespace: 'pagina' }, () => ({ contents: pagina.outputFiles[0].text, loader: 'text' }));
  },
};

await rm('dist', { recursive: true, force: true });
await mkdir('dist');

for (const [format, archivo] of [['esm', 'index.js'], ['cjs', 'index.cjs']]) {
  await build({
    entryPoints: ['src/index.js'],
    bundle: true,
    format,
    platform: 'node',
    target: 'node20',
    outfile: `dist/${archivo}`,
    external: ['playwright-core'],
    plugins: [incluirPagina],
  });
}

await copyFile('src/index.d.ts', 'dist/index.d.ts');
await copyFile('src/index.d.ts', 'dist/index.d.cts');
