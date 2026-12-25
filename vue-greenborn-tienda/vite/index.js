/**
 * Excluye el panel (JavaScript y CSS) del precache de la PWA. Se usa en `vite.config.js`
 * del proyecto; ver README.
 */

/** Módulo del build de este paquete (o su fuente) que declara las rutas del panel. */
const ENTRADA_PANEL = /\/vue-greenborn-tienda\/(dist\/admin\.js|src\/admin\/(menu|rutas)\.js)$/

const limpio = (id) => id.replaceAll('\\', '/').split('?')[0]

/**
 * `entradaPanel` reemplaza el patrón si el paquete se instaló en otra ruta.
 * Devuelve `{ plugin, transformar }`: el plugin va en `plugins` y `transformar` en
 * `injectManifest.manifestTransforms`.
 */
export function excluirPanelDelPrecache({ entradaPanel = ENTRADA_PANEL } = {}) {
  let excluidos = null

  const plugin = {
    name: 'tienda:excluir-panel-del-precache',
    apply: 'build',
    enforce: 'post',
    generateBundle(_opciones, bundle) {
      const chunks = Object.values(bundle).filter((s) => s.type === 'chunk')
      // Lo alcanzable desde la entrada sin pasar por los `import()` de las vistas del panel.
      const publicos = new Set()
      const pendientes = chunks.filter((c) => c.isEntry).flatMap((c) => [c.facadeModuleId, ...c.moduleIds]).filter(Boolean)
      let conPanel = false
      while (pendientes.length > 0) {
        const id = pendientes.pop()
        if (publicos.has(id)) continue
        publicos.add(id)
        const info = this.getModuleInfo(id)
        if (info === null) continue
        pendientes.push(...info.importedIds)
        if (entradaPanel.test(limpio(id))) conPanel = true
        else pendientes.push(...info.dynamicallyImportedIds)
      }
      if (!conPanel) this.warn('no se encontraron las rutas del panel: el precache no excluye nada')

      const esPublico = (chunk) => !conPanel || chunk.isEntry || chunk.moduleIds.some((id) => publicos.has(id))
      const recursos = (chunk) => [
        ...(chunk.viteMetadata?.importedCss ?? []),
        ...(chunk.viteMetadata?.importedAssets ?? []),
      ]
      const usados = new Set(chunks.filter(esPublico).flatMap((c) => [c.fileName, ...recursos(c)]))
      excluidos = new Set(chunks.filter((c) => !esPublico(c))
        .flatMap((c) => [c.fileName, ...recursos(c)])
        .filter((archivo) => !usados.has(archivo)))
    },
  }

  async function transformar(entradas) {
    if (excluidos === null) throw new Error('excluirPanelDelPrecache: falta agregar `plugin` a los plugins de Vite')
    return { manifest: entradas.filter((e) => !excluidos.has(e.url)), warnings: [] }
  }

  return { plugin, transformar, excluidos: () => [...(excluidos ?? [])] }
}
