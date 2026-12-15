import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'node:path'

export default defineConfig({
  plugins: [vue()],
  server: {
    port: 5175,
    strictPort: true,
  },
  build: {
    lib: {
      entry: resolve(__dirname, 'src/index.js'),
      name: 'VueGreenbornTelegram',
      formats: ['es', 'cjs'],
      fileName: (format) => (format === 'es' ? 'vue-greenborn-telegram.js' : 'vue-greenborn-telegram.cjs'),
    },
    rollupOptions: {
      external: ['vue', '@greenborn/vue-greenborn-modal-manager'],
      output: {
        exports: 'named',
        globals: {
          vue: 'Vue',
          '@greenborn/vue-greenborn-modal-manager': 'GreenbornModalManager',
        },
      },
    },
    sourcemap: true,
    minify: 'esbuild',
  },
})
