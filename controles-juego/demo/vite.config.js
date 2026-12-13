import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

const src = r => fileURLToPath(new URL('../src/' + r, import.meta.url));

export default defineConfig({
  server: { port: 5175, strictPort: true, fs: { allow: ['..'] } },
  resolve: {
    // La demo usa los mismos imports que un proyecto consumidor, resueltos al código local.
    alias: [
      { find: '@greenborn/controles-juego/three', replacement: src('three/index.js') },
      { find: '@greenborn/controles-juego/phaser', replacement: src('phaser/index.js') },
      { find: '@greenborn/controles-juego', replacement: src('index.js') },
    ],
  },
});
