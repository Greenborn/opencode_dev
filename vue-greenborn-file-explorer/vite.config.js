import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'node:path'

export default defineConfig({
  plugins: [vue()],
  // El árbol se usa por `file:`: sin esto, un enlace simbólico traería un segundo Vue.
  resolve: { dedupe: ['vue'] },
  server: {
    port: 5175,
    strictPort: true,
  },
  build: {
    lib: {
      entry: resolve(__dirname, 'src/index.js'),
      name: 'VueGreenbornFileExplorer',
      fileName: (format) =>
        format === 'es'
          ? 'vue-greenborn-file-explorer.js'
          : `vue-greenborn-file-explorer.${format}.cjs`,
      formats: ['es', 'umd'],
      cssFileName: 'vue-greenborn-file-explorer',
    },
    rollupOptions: {
      external: ['vue', '@greenborn/vue-greenborn-tree-view'],
      output: {
        exports: 'named',
        globals: { vue: 'Vue', '@greenborn/vue-greenborn-tree-view': 'VueGreenbornTreeView' },
        assetFileNames: (assetInfo) =>
          assetInfo.name && assetInfo.name.endsWith('.css')
            ? 'vue-greenborn-file-explorer.css'
            : assetInfo.name,
      },
    },
    cssCodeSplit: false,
    sourcemap: true,
    minify: 'esbuild',
  },
})
