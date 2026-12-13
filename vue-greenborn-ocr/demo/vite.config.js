import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

const raiz = import.meta.dirname
const back = resolve(raiz, '../../express-greenborn-ocr/demo/app.js')

// Monta el backend (express-greenborn-ocr) en el mismo servidor de Vite.
const backendOcr = carpetaModelos => ({
  name: 'backend-ocr',
  async configureServer(server) {
    if (!carpetaModelos || !existsSync(carpetaModelos)) {
      throw new Error(`OCR_MODELOS debe ser una carpeta existente (valor: "${carpetaModelos ?? ''}"). Copiar demo/.env.example a demo/.env y completarla.`)
    }
    const { crearAppDemo } = await import(back)
    server.middlewares.use(crearAppDemo({ carpetaModelos }))
  },
})

export default defineConfig(({ mode }) => ({
  root: raiz,
  plugins: [vue(), backendOcr(loadEnv(mode, raiz, 'OCR_').OCR_MODELOS)],
  server: { port: 5175, strictPort: true, fs: { allow: ['..'] } },
  resolve: {
    dedupe: ['vue'],
    // Mismos imports que un proyecto consumidor, resueltos al código local.
    alias: [{ find: /^@greenborn\/vue-greenborn-ocr\/vue$/, replacement: resolve(raiz, '../src/vue.js') }],
  },
}))
