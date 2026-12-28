import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'node:path'

// Build del componente Vue. La entrada principal (src/index.js) no se compila.
export default defineConfig({
  plugins: [vue()],
  build: {
    lib: {
      entry: resolve(import.meta.dirname, 'src/vue.js'),
      formats: ['es'],
      fileName: () => 'vue-greenborn-transcripcion.js',
    },
    rollupOptions: {
      external: ['vue', '@greenborn/vue-greenborn-modal-manager'],
      output: { assetFileNames: 'vue-greenborn-transcripcion[extname]' },
    },
    cssCodeSplit: false,
    sourcemap: true,
  },
})
