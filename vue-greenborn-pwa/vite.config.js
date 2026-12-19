import { defineConfig } from 'vite'
import { resolve } from 'node:path'

export default defineConfig({
  build: {
    lib: {
      entry: {
        index: resolve(__dirname, 'src/index.js'),
        vite: resolve(__dirname, 'src/vite.js'),
        sw: resolve(__dirname, 'src/sw.js'),
      },
      formats: ['es'],
      fileName: (_f, name) => `${name}.js`,
    },
    rollupOptions: {
      external: [/^vue$/, /^vite-plugin-pwa/, /^workbox-/, /^virtual:/, /^node:/],
    },
    sourcemap: true,
    minify: false,
  },
})
