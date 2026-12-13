import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'node:path'

const paquete = 'vue-greenborn-fuentes'
const modales = '@greenborn/vue-greenborn-modal-manager'

// Solo para la demo: monta el backend del monorepo en el mismo puerto de Vite.
const backendDemo = () => ({
  name: 'fuentes-backend-demo',
  apply: 'serve',
  async configureServer(servidor) {
    const { crearDemo } = await import(resolve(__dirname, '../express-greenborn-fuentes/demo/app.js'))
    servidor.middlewares.use(await crearDemo())
  },
})

export default defineConfig({
  plugins: [vue(), backendDemo()],
  server: { port: 5175, strictPort: true },
  build: {
    lib: {
      entry: resolve(__dirname, 'src/index.js'),
      name: 'VueGreenbornFuentes',
      fileName: (format) => (format === 'es' ? `${paquete}.js` : `${paquete}.${format}.cjs`),
      formats: ['es', 'umd'],
    },
    rollupOptions: {
      external: ['vue', modales],
      output: {
        exports: 'named',
        globals: { vue: 'Vue', [modales]: 'VueGreenbornModalManager' },
        assetFileNames: (a) => (a.name?.endsWith('.css') ? `${paquete}.css` : a.name),
      },
    },
    cssCodeSplit: false,
    sourcemap: true,
    minify: 'esbuild',
  },
})
