import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'node:path'

// Solo para la demo: monta el backend del monorepo en el mismo puerto de Vite.
const backendDemo = () => ({
  name: 'imagenes-backend-demo',
  apply: 'serve',
  async configureServer(servidor) {
    const { crearBackendDemo } = await import('./src/demo/backend.js')
    const { app, cerrar } = await crearBackendDemo()
    servidor.middlewares.use('/api', app)
    servidor.httpServer?.once('close', cerrar)
  },
})

export default defineConfig({
  plugins: [vue(), backendDemo()],
  server: {
    port: 5175,
    strictPort: true,
  },
  build: {
    lib: {
      entry: resolve(__dirname, 'src/index.js'),
      name: 'VueGreenbornImagenes',
      fileName: (format) =>
        format === 'es' ? 'vue-greenborn-imagenes.js' : `vue-greenborn-imagenes.${format}.cjs`,
      formats: ['es', 'umd'],
      cssFileName: 'vue-greenborn-imagenes',
    },
    rollupOptions: {
      external: ['vue'],
      output: {
        exports: 'named',
        globals: { vue: 'Vue' },
        assetFileNames: (assetInfo) =>
          assetInfo.name && assetInfo.name.endsWith('.css')
            ? 'vue-greenborn-imagenes.css'
            : assetInfo.name,
      },
    },
    cssCodeSplit: false,
    sourcemap: true,
    minify: 'esbuild',
  },
})
