import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'node:path'

const raiz = import.meta.dirname
const back = resolve(raiz, '../../express-greenborn-transcripcion/demo/app.js')
const datosDemo = resolve(raiz, '../../express-greenborn-transcripcion/demo/datos')

// Monta el backend (express-greenborn-transcripcion) en el mismo servidor de Vite.
const backendTranscripcion = (directorioDatos) => ({
  name: 'backend-transcripcion',
  async configureServer(server) {
    const { crearAppDemo } = await import(back)
    server.middlewares.use(crearAppDemo({ directorioDatos }))
  },
})

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, raiz, 'TRANSCRIPCION_')
  return {
    root: raiz,
    plugins: [vue(), backendTranscripcion(env.TRANSCRIPCION_DATOS || datosDemo)],
    server: { port: 5175, strictPort: true, fs: { allow: ['..'] } },
    resolve: {
      dedupe: ['vue'],
      // Mismos imports que un proyecto consumidor, resueltos al código local.
      alias: [{ find: /^@greenborn\/vue-greenborn-transcripcion\/vue$/, replacement: resolve(raiz, '../src/vue.js') }],
    },
  }
})
