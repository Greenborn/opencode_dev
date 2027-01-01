# Publicación automática: cobertura de GitHub Actions

<!-- Archivo generado: no editar a mano. Regenerar con `node scripts/publicaciones.mjs doc`. -->

Estado relevado el 2027-01-01 contra el registro de npm.

## Resumen

- Paquetes publicables: 77
- Con workflow de publicación: 33
- Sin workflow: 44
- Al día en npm: 58
- Pendientes con workflow: 8
- Pendientes sin workflow: 3
- Nunca publicados: 8

## Cómo publicar un paquete con workflow

1. Subir la versión en su `package.json`, commitear y tener el commit listo para subir.
2. Desde la carpeta del paquete: `./publicar.sh --dry-run` para ver las verificaciones y `./publicar.sh` para publicar.

El script crea el tag `<prefijo><versión>`, lo sube a `origin` (lo que dispara el workflow) y espera a que la versión aparezca en npm. Opciones: `--si` (no pedir confirmación) y `--no-esperar`.

## Página de publicaciones pendientes

`node scripts/publicaciones-cli.mjs` levanta un servidor local (solo `127.0.0.1`) y abre en el navegador una página con las publicaciones pendientes, desde la que se pueden verificar y publicar los paquetes con workflow (usa `scripts/publicar-paquete.sh`). Opciones: `--no-abrir`, `--port <n>` y `--help`. Se detiene con Ctrl+C. El enlace incluye un token que cambia en cada ejecución.

## Cómo sumar un paquete sin workflow

1. Si nunca se publicó, hacer la primera publicación manual (ver la excepción de tokens en `AGENTS.md`).
2. Crear `.github/workflows/publish-<nombre>.yml` tomando como base uno existente (el paquete necesita `repository`, `files` y `package-lock.json` versionado).
3. Configurar el trusted publisher en npmjs.com (owner `Greenborn`, repo `opencode_dev`, nombre del archivo del workflow).
4. Copiar en la carpeta del paquete el `publicar.sh` de otro paquete (es el mismo en todos).
5. Regenerar este documento.

## Cobertura

| Paquete | Local | npm | Workflow | Tag de la versión local | Estado |
|---|---|---|---|---|---|
| `accesorios-personaje` | 0.3.0 | 0.3.0 | — | — | Al día |
| `angular-greenborn-image-detail` | 1.0.1 | 1.0.1 | — | — | Al día |
| `angular-greenborn-sso-front` | 1.1.1 | 1.1.0 | `publish-angular-sso-front.yml` | `angular-sso-front-v1.1.1` | **Pendiente** (`publicar.sh`) |
| `common-css` | 0.1.1 | 0.1.1 | `publish-common-css.yml` | `common-css-v0.1.1` | Al día |
| `constructor-personaje` | 0.4.0 | 0.4.0 | — | — | Al día |
| `controles-juego` | 0.1.0 | 0.1.0 | — | — | Al día |
| `express-greenborn-canvas-recorder` | 0.3.0 | 0.2.0 | `publish-express-greenborn-canvas-recorder.yml` | `express-greenborn-canvas-recorder-v0.3.0` | **Pendiente** (`publicar.sh`) |
| `express-greenborn-crud` | 0.4.0 | 0.4.0 | — | — | Al día |
| `express-greenborn-flujos` | 0.3.0 | 0.3.0 | `publish-flujos-express.yml` | `flujos-express-v0.3.0` | Al día |
| `express-greenborn-fuentes` | 0.1.0 | — | — | — | **Sin publicar** (primera publicación manual) |
| `express-greenborn-galeria-image` | 1.0.1 | 1.0.1 | — | — | Al día |
| `express-greenborn-git-graph` | 0.1.0 | — | `publish-express-greenborn-git-graph.yml` | `express-greenborn-git-graph-v0.1.0` | **Sin publicar** (primera publicación manual) |
| `express-greenborn-google` | 0.3.0 | 0.3.0 | — | — | Al día |
| `express-greenborn-imagenes` | 0.3.0 | 0.3.0 | `publish-express-greenborn-imagenes.yml` | `express-greenborn-imagenes-v0.3.0` | Al día |
| `express-greenborn-locales` | 0.1.0 | 0.1.0 | — | — | Al día |
| `express-greenborn-mercado-pago` | 1.1.0 | 1.1.0 | — | — | Al día |
| `express-greenborn-notificaciones` | 0.1.1 | 0.1.1 | — | — | Al día |
| `express-greenborn-ocr` | 0.2.0 | 0.1.0 | — | — | **Pendiente, falta workflow** |
| `express-greenborn-perfil` | 0.1.0 | 0.1.0 | — | — | Al día |
| `express-greenborn-recursos` | 0.8.1 | 0.8.1 | `publish-recursos.yml` | `recursos-v0.8.1` | Al día |
| `express-greenborn-sgi-eventos` | 0.1.0 | 0.1.0 | — | — | Al día |
| `express-greenborn-sso-back` | 1.18.0 | 1.18.0 | `publish-sso-back.yml` | `sso-back-v1.18.0` | Al día |
| `express-greenborn-telegram` | 0.1.0 | 0.1.0 | — | — | Al día |
| `express-greenborn-tienda` | 0.2.0 | 0.2.0 | `publish-express-greenborn-tienda.yml` | `express-greenborn-tienda-v0.2.0` | Al día |
| `express-greenborn-transcripcion` | 0.1.0 | 0.1.0 | `publish-express-greenborn-transcripcion.yml` | `express-greenborn-transcripcion-v0.1.0` | Al día |
| `greenborn-busqueda-memoria` | 0.1.0 | 0.1.0 | — | — | Al día |
| `greenborn-facebook-publisher` | 0.1.0 | 0.1.0 | — | — | Al día |
| `greenborn-memory-cache` | 1.0.1 | 1.0.1 | — | — | Al día |
| `greenborn-voces` | 0.3.0 | 0.3.0 | `publish-greenborn-voces.yml` | `greenborn-voces-v0.3.0` | Al día |
| `mapa-tiles` | 0.0.1 | — | `publish-mapa-tiles.yml` | `mapa-tiles-v0.0.1` | **Sin publicar** (primera publicación manual) |
| `mapa-voxel` | 0.6.0 | 0.6.0 | — | — | Al día |
| `mapa-voxel-back` | 0.1.1 | 0.1.0 | — | — | **Pendiente, falta workflow** |
| `modelos-arboles` | 0.2.0 | 0.2.0 | — | — | Al día |
| `modelos-personajes` | 0.9.0 | 0.8.0 | — | — | **Pendiente, falta workflow** |
| `modelos-vehiculos` | 0.2.0 | 0.2.0 | — | — | Al día |
| `motor-multijugador` | 0.1.0 | 0.1.0 | — | — | Al día |
| `profundidad-3d` | 0.0.1 | — | `publish-profundidad-3d.yml` | `profundidad-3d-v0.0.1` | **Sin publicar** (primera publicación manual) |
| `sombras-horneadas` | 0.1.0 | 0.1.0 | — | — | Al día |
| `transito` | 0.1.0 | 0.1.0 | — | — | Al día |
| `vue-greenborn-bar-chart` | 0.1.0 | — | — | — | **Sin publicar** (primera publicación manual) |
| `vue-greenborn-canvas-recorder` | 0.2.0 | 0.1.0 | `publish-vue-greenborn-canvas-recorder.yml` | `vue-greenborn-canvas-recorder-v0.2.0` | **Pendiente** (`publicar.sh`) |
| `vue-greenborn-crud` | 0.5.0 | 0.5.0 | `publish-vue-greenborn-crud.yml` | `crud-vue-v0.5.0` | Al día |
| `vue-greenborn-cuit-input` | 1.0.0 | 1.0.0 | — | — | Al día |
| `vue-greenborn-dashboard-cards` | 1.5.1 | 1.5.1 | — | — | Al día |
| `vue-greenborn-directory-picker` | 1.1.0 | 1.0.1 | `publish-vue-greenborn-directory-picker.yml` | `vue-greenborn-directory-picker-v1.1.0` | **Pendiente** (`publicar.sh`) |
| `vue-greenborn-file-explorer` | 0.8.0 | 0.7.0 | `publish-vue-greenborn-file-explorer.yml` | `file-explorer-v0.8.0` | **Pendiente** (`publicar.sh`) |
| `vue-greenborn-flujos` | 0.6.0 | 0.6.0 | `publish-flujos-vue.yml` | `flujos-vue-v0.6.0` | Al día |
| `vue-greenborn-fuentes` | 0.1.0 | — | — | — | **Sin publicar** (primera publicación manual) |
| `vue-greenborn-galeria-image` | 1.1.1 | 1.1.1 | — | — | Al día |
| `vue-greenborn-git-graph` | 0.1.0 | — | `publish-vue-greenborn-git-graph.yml` | `vue-greenborn-git-graph-v0.1.0` | **Sin publicar** (primera publicación manual) |
| `vue-greenborn-image-editor` | 0.2.0 | 0.2.0 | `publish-vue-greenborn-image-editor.yml` | `vue-greenborn-image-editor-v0.2.0` | Al día |
| `vue-greenborn-image-viewer` | 1.0.4 | 1.0.4 | — | — | Al día |
| `vue-greenborn-imagenes` | 0.1.0 | 0.1.0 | `publish-vue-greenborn-imagenes.yml` | `vue-greenborn-imagenes-v0.1.0` | Al día |
| `vue-greenborn-line-chart` | 1.1.0 | 1.1.0 | — | — | Al día |
| `vue-greenborn-locales-mapa` | 0.1.0 | 0.1.0 | — | — | Al día |
| `vue-greenborn-map-selector` | 1.1.1 | 1.1.1 | — | — | Al día |
| `vue-greenborn-map-viewer` | 1.3.1 | 1.3.1 | — | — | Al día |
| `vue-greenborn-markdown-viewer` | 1.0.1 | 1.0.1 | — | — | Al día |
| `vue-greenborn-modal-manager` | 2.0.0 | 2.0.0 | `publish-vue-greenborn-modal-manager.yml` | `vue-greenborn-modal-manager-v2.0.0` | Al día |
| `vue-greenborn-money-input` | 1.2.0 | 1.2.0 | `publish-vue-greenborn-money-input.yml` | `vue-greenborn-money-input-v1.2.0` | Al día |
| `vue-greenborn-node-editor` | 0.2.1 | 0.2.1 | `publish-vue-greenborn-node-editor.yml` | `vue-greenborn-node-editor-v0.2.1` | Al día |
| `vue-greenborn-notificaciones` | 0.1.0 | 0.1.0 | — | — | Al día |
| `vue-greenborn-ocr` | 0.2.0 | 0.2.0 | — | — | Al día |
| `vue-greenborn-panels` | 1.0.3 | 1.0.3 | — | — | Al día |
| `vue-greenborn-perfil` | 0.1.0 | 0.1.0 | — | — | Al día |
| `vue-greenborn-pwa` | 0.3.0 | 0.3.0 | `publish-vue-greenborn-pwa.yml` | `vue-greenborn-pwa-v0.3.0` | Al día |
| `vue-greenborn-remote-terminal` | 1.1.0 | 1.0.5 | `publish-remote-terminal.yml` | `vue-greenborn-remote-terminal-v1.1.0` | **Pendiente** (`publicar.sh`) |
| `vue-greenborn-reporte-contextual` | 0.4.0 | 0.4.0 | `publish-reporte-contextual.yml` | `reporte-contextual-v0.4.0` | Al día |
| `vue-greenborn-sso-front` | 1.10.1 | 1.10.1 | `publish-vue-sso-front.yml` | `vue-sso-front-v1.10.1` | Al día |
| `vue-greenborn-telegram` | 0.3.0 | 0.3.0 | `publish-vue-greenborn-telegram.yml` | `telegram-vue-v0.3.0` | Al día |
| `vue-greenborn-tienda` | 0.2.3 | 0.2.1 | `publish-vue-greenborn-tienda.yml` | `vue-greenborn-tienda-v0.2.3` | **Pendiente** (`publicar.sh`) |
| `vue-greenborn-transcripcion` | 0.1.0 | 0.1.0 | `publish-vue-greenborn-transcripcion.yml` | `vue-greenborn-transcripcion-v0.1.0` | Al día |
| `vue-greenborn-tree-view` | 1.1.0 | 1.0.1 | `publish-vue-greenborn-tree-view.yml` | `vue-greenborn-tree-view-v1.1.0` | **Pendiente** (`publicar.sh`) |
| `vue-greenborn-webcam-viewer` | 1.0.3 | 1.0.3 | — | — | Al día |
| `vue-side-menu` | 1.1.3 | 1.1.3 | — | — | Al día |
| `vue-table-editor` | 2.1.0 | 2.1.0 | `publish-vue-table-editor.yml` | `vue-table-editor-v2.1.0` | Al día |
| `web-desktop-session` | 0.1.0 | — | — | — | **Sin publicar** (primera publicación manual) |
