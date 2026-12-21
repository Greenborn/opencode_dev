import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath } from 'node:url'

// Configuración del demo (puerto 5175 obligatorio).
export default defineConfig({
  root: 'demo',
  plugins: [vue()],
  resolve: {
    alias: [
      { find: '@greenborn/vue-greenborn-node-editor/core', replacement: fileURLToPath(new URL('./src/core/index.js', import.meta.url)) },
      { find: /^@greenborn\/vue-greenborn-node-editor$/, replacement: fileURLToPath(new URL('./src/vue/index.js', import.meta.url)) },
    ],
  },
  server: { port: 5175, strictPort: true },
})
