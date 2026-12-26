// Tests de componente montado. Los de funciones puras corren con node --test (npm test ejecuta ambos).
import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  test: {
    environment: 'jsdom',
    include: ['test/componente/**/*.test.js'],
  },
})
