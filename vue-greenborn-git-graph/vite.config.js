import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'node:path'

// La demo sirve el historial de este mismo repositorio con el paquete back hermano.
// Requiere `npm install` en ../express-greenborn-git-graph.
const apiDemo = {
  name: 'api-demo',
  apply: 'serve',
  async configureServer(server) {
    const { default: express } = await import('express')
    const { createGitGraphRouter } = await import('../express-greenborn-git-graph/src/index.js')
    const app = express()
    app.use(express.json())
    app.use('/api/git-graph', createGitGraphRouter({ resolverDirectorio: async () => __dirname }))
    server.middlewares.use(app)
  },
}

export default defineConfig({
  plugins: [vue(), apiDemo],
  server: { port: 5175, strictPort: true },
  build: {
    lib: {
      entry: resolve(__dirname, 'src/index.js'),
      name: 'VueGreenbornGitGraph',
      fileName: (format) =>
        format === 'es' ? 'vue-greenborn-git-graph.js' : `vue-greenborn-git-graph.${format}.cjs`,
      formats: ['es', 'umd'],
      cssFileName: 'vue-greenborn-git-graph',
    },
    rollupOptions: {
      external: ['vue'],
      output: { exports: 'named', globals: { vue: 'Vue' },
        assetFileNames: (info) =>
          info.name && info.name.endsWith('.css') ? 'vue-greenborn-git-graph.css' : info.name,
      },
    },
    cssCodeSplit: false,
    sourcemap: true,
    minify: 'esbuild',
  },
})
