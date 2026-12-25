import { defineConfig } from 'vite'
import { resolve } from 'node:path'

export default defineConfig({
  build: {
    lib: {
      entry: {
        index: resolve(__dirname, 'src/index.js'),
        vite: resolve(__dirname, 'src/vite.js'),
        sw: resolve(__dirname, 'src/sw.js'),
        iconos: resolve(__dirname, 'src/iconos.js'),
        'sw-baja': resolve(__dirname, 'src/sw-baja.js'),
      },
      formats: ['es'],
      fileName: (_f, name) => `${name}.js`,
    },
    rollupOptions: {
      external: [/^vue$/, /^vite-plugin-pwa/, /^workbox-/, /^virtual:/, /^node:/, /^sharp$/],
    },
    sourcemap: true,
    minify: false,
  },
})
