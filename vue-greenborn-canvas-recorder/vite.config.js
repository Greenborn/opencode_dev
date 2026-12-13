import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'

// Solo para la demo: monta el backend del monorepo en el mismo puerto de Vite.
const backendDemo = () => ({
  name: 'canvas-recorder-backend-demo',
  apply: 'serve',
  async configureServer(servidor) {
    const back = resolve(__dirname, '../express-greenborn-canvas-recorder')
    const { createCanvasRecorder } = await import(`${back}/src/index.js`)
    const grabador = createCanvasRecorder({
      directorio: `${back}/demo/animaciones`,
      navegador: process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
    })
    const express = createRequire(`${back}/package.json`)('express')
    servidor.middlewares.use('/api/canvas-recorder', express().use(grabador.router))
    servidor.httpServer?.once('close', () => grabador.cerrar())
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
      name: 'VueGreenbornCanvasRecorder',
      fileName: (format) =>
        format === 'es'
          ? 'vue-greenborn-canvas-recorder.js'
          : `vue-greenborn-canvas-recorder.${format}.cjs`,
      formats: ['es', 'umd'],
      cssFileName: 'vue-greenborn-canvas-recorder',
    },
    rollupOptions: {
      external: ['vue'],
      output: {
        exports: 'named',
        globals: { vue: 'Vue' },
        assetFileNames: (assetInfo) =>
          assetInfo.name && assetInfo.name.endsWith('.css')
            ? 'vue-greenborn-canvas-recorder.css'
            : assetInfo.name,
      },
    },
    cssCodeSplit: false,
    sourcemap: true,
    minify: 'esbuild',
  },
})
