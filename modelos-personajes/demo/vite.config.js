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
    alias: [
      // Subrutas explícitas del paquete (las comodines "./*" no se alias: van por node_modules).
      ...Object.entries(exports)
        .filter(([subpath]) => !subpath.includes('*'))
        .map(([subpath, archivo]) => ({
          find: new RegExp(`^@greenborn/modelos-personajes${subpath.slice(1)}$`),
          replacement: raiz + archivo.slice(2),
        })),
      // El paquete usa NodeMaterial: `three` debe ser la build WebGPU, igual que en el juego.
      { find: /^three$/, replacement: 'three/webgpu' },
    ],
  },
});
