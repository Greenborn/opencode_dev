import { VitePWA } from 'vite-plugin-pwa'

const ICONOS_DEFAULT = [
  { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
  { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
  { src: '/pwa-192x192-maskable.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
  { src: '/pwa-512x512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
]

/**
 * Plugin de Vite: envuelve vite-plugin-pwa (injectManifest) con los defaults correctos.
 * Opciones: name, shortName, description, themeColor, backgroundColor, lang, id, scope, startUrl,
 * icons (reemplaza los default), extraIcons (se suman), shareTarget ({ action, accept, fileField,
 * method }), swSrcDir/swFilename (default src/sw.js), includeAssets, globPatterns, manifest (merge),
 * pwa (opciones extra para VitePWA).
 */
export function greenbornPwa(o = {}) {
  const manifest = {
    name: o.name,
    short_name: o.shortName || o.name,
    description: o.description || o.name,
    theme_color: o.themeColor || '#ffffff',
    background_color: o.backgroundColor || '#ffffff',
    display: 'standalone',
    id: o.id || '/',
    lang: o.lang || 'es',
    scope: o.scope || '/',
    start_url: o.startUrl || '/',
    icons: [...(o.icons || ICONOS_DEFAULT), ...(o.extraIcons || [])],
    ...(o.manifest || {}),
  }
  if (o.shareTarget) {
    const st = o.shareTarget
    manifest.share_target = {
      action: st.action || '/share-target',
      method: 'POST',
      enctype: 'multipart/form-data',
      params: {
        title: 'title',
        text: 'text',
        url: 'url',
        files: [{ name: st.fileField || 'archivos', accept: st.accept || ['image/*'] }],
      },
    }
  }
  const pwa = VitePWA({
    registerType: 'prompt',
    injectRegister: false,
    includeAssets: o.includeAssets || ['favicon.svg'],
    strategies: 'injectManifest',
    srcDir: o.swSrcDir || 'src',
    filename: o.swFilename || 'sw.js',
    manifest,
    injectManifest: { globPatterns: o.globPatterns || ['**/*.{js,css,html,svg,png,jpg,jpeg,gif,ico}'] },
    ...(o.pwa || {}),
  })
  // El paquete importa 'virtual:pwa-register': no debe pre-optimizarse en dev.
  const excluir = {
    name: 'greenborn-pwa:optimize',
    config: () => ({ optimizeDeps: { exclude: ['@greenborn/vue-greenborn-pwa'] } }),
  }
  return [excluir, ...(Array.isArray(pwa) ? pwa : [pwa])]
}

export default greenbornPwa
