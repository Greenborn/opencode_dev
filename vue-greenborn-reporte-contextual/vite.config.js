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
      name: 'VueGreenbornReporteContextual',
      fileName: (format) =>
        format === 'es'
          ? 'vue-greenborn-reporte-contextual.js'
          : `vue-greenborn-reporte-contextual.${format}.cjs`,
      formats: ['es', 'umd'],
      cssFileName: 'vue-greenborn-reporte-contextual',
    },
    rollupOptions: {
      external: ['vue', '@greenborn/vue-greenborn-modal-manager', '@greenborn/vue-greenborn-image-editor'],
      output: {
        exports: 'named',
        globals: {
          vue: 'Vue',
          '@greenborn/vue-greenborn-modal-manager': 'VueGreenbornModalManager',
          '@greenborn/vue-greenborn-image-editor': 'VueGreenbornImageEditor',
        },
        assetFileNames: (assetInfo) =>
          assetInfo.name && assetInfo.name.endsWith('.css')
            ? 'vue-greenborn-reporte-contextual.css'
            : assetInfo.name,
      },
    },
    cssCodeSplit: false,
    sourcemap: true,
    minify: 'esbuild',
  },
})
