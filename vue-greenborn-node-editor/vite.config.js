import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'node:path'

// Build en modo librería: entrada src/vue/index.js, Vue como externo.
export default defineConfig({
  plugins: [vue()],
  build: {
    outDir: 'dist',
    lib: {
      entry: resolve(__dirname, 'src/vue/index.js'),
      name: 'VueGreenbornNodeEditor',
      fileName: (format) =>
        format === 'es'
          ? 'vue-greenborn-node-editor.js'
          : `vue-greenborn-node-editor.${format}.cjs`,
      formats: ['es', 'umd'],
      cssFileName: 'vue-greenborn-node-editor',
    },
    rollupOptions: {
      external: ['vue'],
      output: {
        exports: 'named',
        globals: { vue: 'Vue' },
        assetFileNames: (a) => (a.name && a.name.endsWith('.css') ? 'vue-greenborn-node-editor.css' : a.name),
      },
    },
    cssCodeSplit: false,
    sourcemap: true,
  },
})
