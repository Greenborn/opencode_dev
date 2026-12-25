import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const { exports } = JSON.parse(readFileSync(raiz + 'package.json', 'utf8'));

export default defineConfig({
  server: { port: 5175, strictPort: true, fs: { allow: ['../..'] } },
  build: { target: 'es2022' },
  resolve: {
    // La demo usa los mismos imports que un proyecto consumidor, resueltos al código local.
    alias: Object.entries(exports).map(([subpath, archivo]) => ({
      find: new RegExp(`^@greenborn/mapa-tiles${subpath.slice(1)}$`), replacement: raiz + archivo.slice(2),
    })),
  },
});
