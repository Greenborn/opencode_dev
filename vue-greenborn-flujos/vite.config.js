import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'node:path'

export default defineConfig({
  plugins: [vue()],
  server: {
    port: 5175,
    strictPort: true,
  },
  test: {
    environment: 'jsdom',
    include: ['test/**/*.test.js'],
  },
  build: {
    lib: {
      entry: resolve(__dirname, 'src/index.js'),
      name: 'VueGreenbornFlujos',
      fileName: (format) =>
        format === 'es'
          ? 'vue-greenborn-flujos.js'
          : `vue-greenborn-flujos.${format}.cjs`,
      formats: ['es', 'umd'],
      cssFileName: 'vue-greenborn-flujos',
    },
    rollupOptions: {
      external: ['vue', '@greenborn/vue-table-editor', '@greenborn/vue-greenborn-modal-manager', '@greenborn/vue-greenborn-node-editor', '@greenborn/vue-greenborn-node-editor/vue', '@greenborn/vue-greenborn-node-editor/core'],
      output: {
        exports: 'named',
        globals: {
          vue: 'Vue',
          '@greenborn/vue-table-editor': 'VueTableEditor',
          '@greenborn/vue-greenborn-modal-manager': 'VueGreenbornModalManager',
          '@greenborn/vue-greenborn-node-editor': 'VueGreenbornNodeEditor',
          '@greenborn/vue-greenborn-node-editor/vue': 'VueGreenbornNodeEditor',
        },
        assetFileNames: (assetInfo) =>
          assetInfo.name && assetInfo.name.endsWith('.css')
            ? 'vue-greenborn-flujos.css'
            : assetInfo.name,
      },
    },
    cssCodeSplit: false,
    sourcemap: true,
    minify: 'esbuild',
  },
})
