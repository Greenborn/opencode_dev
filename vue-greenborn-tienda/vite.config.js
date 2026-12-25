import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath } from 'node:url'

const ruta = (p) => fileURLToPath(new URL(p, import.meta.url))
const EXTERNOS = /^(vue|vue-router|pinia|bootstrap|@greenborn\/[^/]+)(\/.*)?$/

export default defineConfig({
  plugins: [vue()],
  resolve: { dedupe: ['vue', 'vue-router', 'pinia'] },
  build: {
    lib: {
      entry: {
        index: ruta('./src/index.js'),
        tienda: ruta('./src/tienda/index.js'),
        admin: ruta('./src/admin/index.js'),
      },
      formats: ['es'],
      fileName: (_formato, nombre) => `${nombre}.js`,
    },
    cssCodeSplit: false,
    sourcemap: true,
    rollupOptions: {
      external: (id) => EXTERNOS.test(id),
      output: { chunkFileNames: 'chunks/[name]-[hash].js' },
    },
  },
  test: {
    environment: 'jsdom',
    // Módulo que genera vite-plugin-pwa en el proyecto anfitrión.
    alias: { 'virtual:pwa-register': ruta('./test/stubs/pwa-register.js') },
    // Los paquetes file: se procesan con Vite para que no dupliquen Vue ni fallen por sus CSS.
    server: { deps: { inline: [/@greenborn/] } },
  },
})
