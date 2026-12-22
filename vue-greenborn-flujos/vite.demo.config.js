import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// Demo en puerto 5175 (obligatorio según AGENTS.md del monorepo).
export default defineConfig({
  root: 'demo',
  plugins: [vue()],
  server: { port: 5175, strictPort: true },
})
