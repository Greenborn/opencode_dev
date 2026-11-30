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
      name: 'VueGreenbornCuitInput',
      fileName: (format) =>
        format === 'es'
          ? 'vue-greenborn-cuit-input.js'
          : `vue-greenborn-cuit-input.${format}.cjs`,
      formats: ['es', 'umd'],
    },
    rollupOptions: {
      external: ['vue'],
      output: {
        exports: 'named',
        globals: { vue: 'Vue' },
      },
    },
    sourcemap: true,
    minify: 'esbuild',
  },
})
