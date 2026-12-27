import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const { exports } = JSON.parse(readFileSync(raiz + 'package.json', 'utf8'));

export default defineConfig({
  plugins: [vue()],
  server: { port: 5175, strictPort: true, fs: { allow: ['../..'] } },
  build: { target: 'es2022' },
  worker: { format: 'es' },
  resolve: {
    // La demo usa los mismos imports que un proyecto consumidor, resueltos al código local.
    alias: Object.entries(exports).map(([subpath, archivo]) => ({
      find: new RegExp(`^@greenborn/profundidad-3d${subpath.slice(1)}$`), replacement: raiz + archivo.slice(2),
    })),
    // Los paquetes enlazados con file: traen su propio node_modules.
    dedupe: ['vue', 'three'],
  },
});
