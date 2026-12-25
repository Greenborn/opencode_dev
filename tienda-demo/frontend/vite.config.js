import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import { greenbornPwa } from '@greenborn/vue-greenborn-pwa/vite'
import { tiendaEstatico } from '@greenborn/express-greenborn-tienda/estatico/vite'
import { excluirPanelDelPrecache } from '@greenborn/vue-greenborn-tienda/vite'

const BACK = { target: 'http://127.0.0.1:4310' }

/** `version.json` para detectar versiones nuevas en apps abiertas. */
const version = String(Date.now())
const archivoVersion = {
  name: 'tienda-demo:version',
  apply: 'build',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version }) })
  },
}

export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, fileURLToPath(new URL('../backend', import.meta.url)), 'TIENDA_PERFIL')
  const perfil = env.TIENDA_PERFIL
  if (command === 'serve' && !perfil) throw new Error('Falta TIENDA_PERFIL (backend/.env o variable de entorno)')

  const panel = excluirPanelDelPrecache()

  return {
    define: { __VERSION__: JSON.stringify(version) },
    plugins: [
      vue(),
      ...(command === 'serve' ? [tiendaEstatico({ directorio: `../publico/${perfil}` })] : []),
      // El manifest y los íconos los sirve el back (`tienda.pwa()`).
      greenbornPwa({
        name: 'Tienda demo',
        includeAssets: [],
        pwa: {
          manifest: false,
          injectManifest: { globPatterns: ['**/*.{js,css,woff2}'], manifestTransforms: [panel.transformar] },
        },
      }),
      panel.plugin,
      archivoVersion,
    ],
    resolve: { dedupe: ['vue', 'vue-router', 'pinia'] },
    server: {
      port: 5175,
      strictPort: true,
      proxy: { '/api': BACK, '/manifest.webmanifest': BACK, '/offline.html': BACK, '/pwa/': BACK },
      fs: { allow: ['../..'] },
    },
  }
})
