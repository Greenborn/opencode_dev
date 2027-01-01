# AGENTS.md

- Todas las demos deben usar el puerto 5175.

## Priorizar los paquetes propios

Regla para todo desarrollo (en este monorepo y en los proyectos consumidores): antes de sumar una librería de terceros o escribir una implementación ad hoc, usar el paquete `@greenborn/*` que cubra la necesidad. Antes de integrarlo, leer su fila en `PAQUETES.md` (alcance y limitaciones) y su README.

### Necesidad -> paquete

Nombres sin el prefijo `@greenborn/`. "back" es Node/Express.

| Necesidad | Back | Front |
|---|---|---|
| Login SSO, sesión, roles y permisos (Vue) | `express-greenborn-sso-back` | `vue-greenborn-sso-front` |
| Login SSO (Angular) | `express-greenborn-sso-back` | `angular-greenborn-sso-front` |
| Preferencias por usuario | `express-greenborn-sso-back` | `vue-greenborn-sso-front` |
| Actualización de una PWA | - | `vue-greenborn-sso-front` (`useAutoUpdatePwa`) |
| ABM/CRUD de una tabla con permisos | `express-greenborn-crud` | `vue-greenborn-crud` |
| Listado tabular | - | `vue-table-editor` |
| Modales, alertas, confirmaciones | - | `vue-greenborn-modal-manager` |
| Menú lateral | - | `vue-side-menu` |
| Paneles y tabs | - | `vue-greenborn-panels` |
| Dashboard de cards | - | `vue-greenborn-dashboard-cards` |
| Gráfico de líneas | - | `vue-greenborn-line-chart` |
| Gráfico de barras | - | `vue-greenborn-bar-chart` |
| Árbol / selector de carpetas | - | `vue-greenborn-tree-view` / `vue-greenborn-directory-picker` |
| Lienzo de grafos o flujos (nodos, puertos y conexiones, estilo n8n) | - | `vue-greenborn-node-editor` (núcleo `crearGrafo`/`crearHistorial` y lienzo `GrafoLienzo` en `/vue`) |
| Motor de flujos ejecutables (grafo de comandos y esperas, historial, activar/desactivar, progreso en vivo) | `express-greenborn-flujos` | `vue-greenborn-flujos` (`FlujosAdmin`, con node-editor) |
| Explorador de archivos con miniaturas | - | `vue-greenborn-file-explorer` |
| Campo de moneda / de CUIT | - | `vue-greenborn-money-input` / `vue-greenborn-cuit-input` |
| Mostrar Markdown | - | `vue-greenborn-markdown-viewer` |
| Biblioteca de fuentes tipográficas / selector de fuente para editores | `express-greenborn-fuentes` | `vue-greenborn-fuentes` |
| Galería de imágenes | `express-greenborn-galeria-image` | `vue-greenborn-galeria-image` |
| Guardar imágenes en una medida definida y mostrarlas según el ancho de pantalla, públicas o con permisos | `express-greenborn-imagenes` | `vue-greenborn-imagenes` |
| Ver una imagen (zoom, overlays) | - | Vue: `vue-greenborn-image-viewer`; Angular: `angular-greenborn-image-detail` |
| Webcam y captura | - | `vue-greenborn-webcam-viewer` |
| Grabar en video una animación canvas | `express-greenborn-canvas-recorder` | `vue-greenborn-canvas-recorder` |
| Generación de voz local (TTS) con instalación de modelos, CLI y exportación WAV | `greenborn-voces` | - |
| Transcripción de audio local (voz a texto) con instalación de modelos | `express-greenborn-transcripcion` | `vue-greenborn-transcripcion` |
| Detectar bordes, profundidad con dos fotos y modelo 3D | - | `profundidad-3d` |
| OCR experimental (caracteres, sílabas u objetos) | `express-greenborn-ocr` | `vue-greenborn-ocr` |
| Mapa con puntos / elegir ubicación | - | `vue-greenborn-map-viewer` / `vue-greenborn-map-selector` |
| Locales con ubicación | `express-greenborn-locales` | `vue-greenborn-locales-mapa` |
| Perfil de usuario propio y público | `express-greenborn-perfil` | `vue-greenborn-perfil` |
| Notificaciones push (VAPID) | `express-greenborn-notificaciones` | `vue-greenborn-notificaciones` |
| Configuración de bots de Telegram (token, chats, envío, permisos SSO) | `express-greenborn-telegram` | `vue-greenborn-telegram` |
| Gmail, Drive y Sheets con sesión de Google | `express-greenborn-google` | - |
| Pagos con Mercado Pago | `express-greenborn-mercado-pago` | - |
| Tienda online completa (catálogo, carrito, checkout, pedidos, pagos y panel) | `express-greenborn-tienda` | `vue-greenborn-tienda` |
| Terminal remota | - | `vue-greenborn-remote-terminal` |
| Grafo de commits de un repositorio Git | `express-greenborn-git-graph` | `vue-greenborn-git-graph` |
| Reportar elementos de la interfaz al SGI | (endpoints del SGI) | `vue-greenborn-reporte-contextual` |
| Avisar errores del back y eventos de negocio al SGI (middleware de Express, errores no controlados) | `express-greenborn-sgi-eventos` | - |
| Editar una imagen (anotar con pincel, elipse, cuadrado, texto y colores) | - | `vue-greenborn-image-editor` |
| Recortar una imagen (opcional, táctil y teclado) | `express-greenborn-imagenes` (`recorte`) | `vue-greenborn-image-editor` (`GbImageCropper`) |
| Redimensionar y optimizar imágenes (sin Express ni base) | `express-greenborn-imagenes/optimizar` | - |
| Caché en memoria | `greenborn-memory-cache` | - |
| Framework CSS liviano compatible con Bootstrap (grilla, utilidades, componentes sin JS) | - | `common-css` (CSS puro, sin dependencias) |
| Búsqueda por palabras en un índice en memoria (ranking, sugerencias, normalización sin tildes) | `greenborn-busqueda-memoria` | - |
| Publicar en páginas de Facebook (Graph API oficial) | `greenborn-facebook-publisher` | - |
| Controles de juego (teclado, mouse, táctil, gamepad) y pantalla móvil/escritorio, con three.js o Phaser | - | `controles-juego` |
| Salas multijugador | `motor-multijugador` | - |
| Mapas tileados 2D (ortogonal, plataformas, isométrico, hexagonal, infinitos) | - | `mapa-tiles` (implementado; medición en celulares y publicación pendientes, ver `PLAN_MAPA_TILES.md`) |
| Mapas voxel: generar / visualizar | `mapa-voxel-back` | `mapa-voxel` |
| Sombra del sol horneada (voxel) | - | `sombras-horneadas` |
| Personaje voxel: modelo / accesorios / editor | - | `modelos-personajes` / `accesorios-personaje` / `constructor-personaje` |
| Árboles / vehículos 3D (three.js) | - | `modelos-arboles` / `modelos-vehiculos` |
| Simulación de tránsito en grilla | `transito` (módulo puro) | `transito` |

Los componentes `vue-*` de UI requieren Vue 3. Para Angular solo existen los dos paquetes `angular-*`.

### Si ningún paquete cubre el caso o le falta algo

1. Si un paquete lo cubre en parte, extenderlo en este monorepo de forma genérica y retrocompatible. No copiar ni vendorizar su código en el proyecto consumidor, ni parchear `node_modules`.
2. Si no existe y la necesidad es reutilizable, crear un paquete nuevo `@greenborn/<nombre>`, con README, y agregarlo a `PAQUETES.md` y a la guía de arriba.
3. En el paquete va la infraestructura genérica; el contenido y las reglas propias de un proyecto quedan en el proyecto (inyectados por props, parámetros o plugins).
4. Usar terceros o código ad hoc solo si lo anterior no corresponde, e informarlo al usuario con el motivo.
5. Al tocar un paquete aplican las reglas obligatorias de abajo (consultar por los consumidores, subir versión y publicar).

## Paquetes internos y proyectos consumidores

- Este monorepo es la fuente de los paquetes internos npm (@greenborn/express-greenborn-sso-back, vue-greenborn-sso-front, @greenborn/angular-greenborn-sso-front, @greenborn/vue-greenborn-modal-manager, @greenborn/vue-table-editor, @greenborn/vue-side-menu, @greenborn/vue-greenborn-panels, @greenborn/vue-greenborn-remote-terminal, @greenborn/greenborn-memory-cache, @greenborn/angular-greenborn-image-detail, @greenborn/express-greenborn-mercado-pago, @greenborn/vue-greenborn-webcam-viewer, @greenborn/vue-greenborn-money-input, @greenborn/vue-greenborn-cuit-input, @greenborn/express-greenborn-notificaciones, @greenborn/vue-greenborn-notificaciones, @greenborn/sombras-horneadas, entre otros; lista completa en `PAQUETES.md`).
- `@greenborn/express-greenborn-canvas-recorder` (back) + `@greenborn/vue-greenborn-canvas-recorder` (front): graban en video (MP4, WebM o GIF) animaciones HTML en canvas, cuadro a cuadro (`modo: 'cuadros'`) o en tiempo real con sonido (`modo: 'captura'`). Back 0.3.0 y front 0.2.0 (2027-01-01), **sin publicar** (en npm: back 0.2.0, front 0.1.0); se publican con `publicar.sh` (OIDC; falta configurar el trusted publisher). Plan en `docs/PLAN_CANVAS_RECORDER.md`. Consumidor del back: `sistema-gestion-interno/sgi-backend` (`^0.2.0`, modo captura); el front no tiene.
- `@greenborn/greenborn-voces` (`greenborn-voces/`): generación de voz local (TTS) en Node con catálogo de modelos Supertonic 3 (10 voces, 31 idiomas; el menos robótico, humanidad 9/10), Kokoro (54 voces, 8 idiomas), Pocket TTS de Kyutai (6 voces nativas, 7 idiomas; español incluido; humanidad 8/10; binario oficial descargado por plataforma y pesos en caché dentro del modelo, CC-BY-4.0), Kitten TTS 2 Mini (13 voces en español, humanidad 8/10; ONNX int4 + entorno Python aislado con onnxruntime/espeak sin PyTorch, requiere Python 3.10+ al instalar, Apache-2.0) y Piper (para español), cada uno con nivel de humanidad/roboticidad; CLI `greenborn-voces` (modo interactivo sin parámetros) para instalar modelos con progreso, generar desde un prompt y exportar WAV, y API para backend (administración de modelos y paridad con todas las opciones del CLI: `listarModelos`, `listarVoces`, `instalarModelos`, `eliminarModelos`, `elegirModelo`, `generarAudio`, `generarWav`, `estado`, `analizarArgumentos`, `ejecutar`, `textoAyuda`, más `crearMotor`). Usa `sherpa-onnx-node` 1.13.8 para Supertonic/Kokoro/Piper; instalar un modelo solo lo agrega al catálogo y no reemplaza otros. Versión 0.3.0 (2026-12-28), publicada en npm. Los modelos se instalan fuera de `node_modules` (por defecto `.greenborn-voces/` o `GREENBORN_VOCES_DIR`); demo en `demo/` con `demo/datos` y `demo/audios` gitignorados. Sin consumidores.
- `@greenborn/express-greenborn-transcripcion` (back) + `@greenborn/vue-greenborn-transcripcion` (front): transcripción de audio local con `sherpa-onnx-node` 1.13.8, catálogo de modelos orientados a español, instalación con progreso, router Express (sin autenticación propia: la pone el proyecto) y componente `GbTranscripcion`. Modelos fuera de `node_modules` (`.greenborn-transcripcion/` o `GREENBORN_TRANSCRIPCION_DIR`). Versión 0.1.0 (2026-12-28). Publicados en npm (2026-12-28, primera publicación con token; falta configurar el trusted publisher). Probado de punta a punta solo con Moonshine Base ES. Demo de ambos: `npm run dev` en `vue-greenborn-transcripcion/`. Sin consumidores.
- `@greenborn/profundidad-3d` (`profundidad-3d/`): bordes, profundidad a partir de dos fotos desfasadas y modelo 3D en el navegador (núcleo sin dependencias, subpaths, `three` por parámetro). Versión 0.0.1 (2026-12-26). Publicado en npm (2027-01-01, primera publicación con token; falta configurar el trusted publisher); probado solo con pares sintéticos (T21 pendiente). Plan en `PLAN_PROFUNDIDAD_3D.md`. Workflow `publish-profundidad-3d.yml` (tag `profundidad-3d-v<versión>`). Demo: `npm run dev` en `profundidad-3d/`. Sin consumidores.
- `@greenborn/controles-juego` (`controles-juego/`): controles unificados y marco de pantalla para juegos web (núcleo sin dependencias, adaptadores `/three` y `/phaser`). Versión 0.1.0 (2026-12-12), extraída de los controles de `Lab/ideas_juegos_virales/vendedores_capital` y `Lab/test_3d_html5_multiplayer`. **Sin publicar en npm**: pendiente de revisión del usuario. Sin consumidores.
- `@greenborn/express-greenborn-fuentes` (back) + `@greenborn/vue-greenborn-fuentes` (front): biblioteca interna de fuentes con permisos `<recurso>.<accion>` del SSO, importación del exportable `dafont-export` y selector para editores. `biblioteca.resolver()` devuelve la forma de la prop `fuentes` de `vue-greenborn-svg-editor`. Versión 0.1.0 (2026-12-13). **Sin publicar en npm**: pendiente de revisión del usuario. Sin consumidores.
- `@greenborn/constructor-personaje` (`constructor-personaje/`): constructor del personaje voxel (config cuerpo + accesorios, panel DOM y vista 3D). Usa `@greenborn/modelos-personajes` y `@greenborn/accesorios-personaje`. Versión 0.4.0 (2026-11-20): requiere `@greenborn/modelos-personajes` >=0.8.0 (muñeco con greedy meshing); sin cambios de API. Publicada en npm (2026-11-20). Consumidor: `Lab/ideas_juegos_virales/vendedores_capital`.
- `@greenborn/modelos-personajes` (`modelos-personajes/`): muñeco articulado y personaje voxel (rig, caminata, pool instanciado). Versión 0.8.0 (2026-11-20): greedy meshing del personaje voxel en `piezasVoxelRigidas`/`crearPersonajeVoxel` (sólo caras expuestas, caras del mismo color fundidas, indexado; ~55x menos vértices, mismo aspecto), nuevas `geometriaVoxel` (`/three`) y `mallaVoxelGreedy` (`/geometria`). Publicada en npm (2026-11-20). Consumidores: `Lab/ideas_juegos_virales/vendedores_capital` (^0.8.0) y `Lab/test_3d_html5_multiplayer` (^0.5.0); `accesorios-personaje` y `constructor-personaje` lo usan como peer.
- `@greenborn/accesorios-personaje` (`accesorios-personaje/`): accesorios del personaje voxel (gorra, sombrero, lentes, canasta). Versión 0.3.0 (2026-11-20): geometría con `geometriaVoxel` (greedy meshing, mismo aspecto; canasta 5.760 → 495 vértices), requiere `@greenborn/modelos-personajes` >=0.8.0. Publicada en npm (2026-11-20). Consumidores: `Lab/ideas_juegos_virales/vendedores_capital` (^0.3.0) y `constructor-personaje` (peer >=0.2.0).
- `@greenborn/mapa-voxel` (`mapa-voxel/`): visualización cliente de mapas voxel (greedy meshing con códigos de máscara, culling entre chunks sin T-junctions, fusión por región, pool de Web Workers con caché de chunks crudos, modo dinámico y modo estático para mapas no destructibles). Núcleo sin dependencias; adaptador a three.js en `@greenborn/mapa-voxel/three` (three como peer dependency). Versión 0.3.0 (2026-11-20: contorno mínimo sin T-junctions, vértices compartidos, triangulación sin vértice central, opción `alturaMinimaCamara` para omitir caras -Y nunca visibles y `omitir` atributos en el adaptador three; -45 % de vértices en vendedores_capital) publicada en npm (2026-11-20). Consumidores: `Lab/ideas_juegos_virales/vendedores_capital` (^0.3.0, usa las opciones nuevas) y `Lab/test_3d_html5_multiplayer` (^0.1.0).
- `@greenborn/mapa-tiles` (`mapa-tiles/`): mapas tileados 2D para móvil y escritorio, con subpaths por función y prioridad en el rendimiento. Versión 0.0.1 (2026-12-25): **implementado (T00 a T28), publicado en npm (2027-01-01, primera publicación con token; falta configurar el trusted publisher)**; `npm run estado` no lista pendientes y `prepublishOnly` ejecuta `estado --exigir` y `npm test` antes de publicar. Contratos, tareas para subagentes y presupuestos de rendimiento en `PLAN_MAPA_TILES.md`. Workflow `publish-mapa-tiles.yml` preparado (tag `mapa-tiles-v<versión>`). Demo: `npm run dev` en `mapa-tiles/`. Sin consumidores.
- `@greenborn/modelos-arboles` (`modelos-arboles/`): modelos procedurales de 13 especies de árbol (núcleo puro + adaptador three.js). Versión 0.2.0 (2026-11-20: geometría sin `uv`, vértices compartidos y triángulos ocultos dentro de otra pieza convexa descartados con `quitarOcultos`, true por defecto; -50 % de vértices, -26 % de triángulos; `three` como devDependency para los tests), publicada en npm (2026-11-20). Consumidores: `Lab/ideas_juegos_virales/vendedores_capital` (^0.2.0) y `Lab/test_3d_html5_multiplayer`.
- `@greenborn/sombras-horneadas` (`sombras-horneadas/`): sombra del sol horneada para mapas voxel (muestreo de visibilidad por cara, ocluyentes de árboles/postes y reglas de los modos baked/mixto/realtime). Módulo puro sin three.js ni DOM, pensado para Web Worker. Publicado en npm 0.1.0. Consumido por `Lab/test_3d_html5_multiplayer` (ver `PROYECTOS_PAQUETES_GREENBORN.md`).
- `@greenborn/mapa-voxel-back` (`mapa-voxel-back/`): generador de mapas voxel del lado del servidor (terreno, edificios, chunks, luces, índice de salas) con datos de juego inyectados por plugins. Tipos de bloque y constantes del mundo quedan dentro del paquete. Versión 0.1.0, publicada en npm; aún no tiene consumidores (Lab sigue con su copia de `server/generador_mapa/`).
- `@greenborn/express-greenborn-google` (`express-greenborn-google/`): Gmail (envío y borradores), Drive y Sheets con sesión de Google (OAuth 2.0), router de autenticación y tokens cifrados en Knex o SQLite local. Node >= 22. Versión 0.1.0, publicada en npm (2026-12-08). Sin consumidores.
- `@greenborn/express-greenborn-tienda` (back) + `@greenborn/vue-greenborn-tienda` (front): tienda online genérica y configurable (contratos en el `CONTRATO.md` de cada uno, plan y estado en `docs/PLAN_TIENDA_GENERICA.md`). Versiones: back 0.2.0 y front 0.2.2 (la 0.2.0 de ambos se publicó en npm con token el 2026-12-26; el front 0.2.1 salió por el workflow OIDC; la 0.2.2, que admite `vue-table-editor` 2.x, está sin publicar). Depende de `@greenborn/vue-greenborn-pwa` ^0.3.0 (publicada el mismo día). En el monorepo se usan por `file:`; textos legales en borrador. Demo de ambos: `tienda-demo/` (front en el puerto 5175, ver su README). Consumidores: solo la demo.
- `@greenborn/express-greenborn-git-graph` (back) + `@greenborn/vue-greenborn-git-graph` (front): grafo de commits, extraído de `test_desarrollo_agentes`. Versión 0.1.0 (2026-12-26). Back publicado en npm (2027-01-01, primera publicación con token; falta configurar el trusted publisher); front publicado en npm (2027-01-01, con token; también falta su trusted publisher). Consumidor: `test_desarrollo_agentes` (referencia `file:`).
- `@greenborn/express-greenborn-ocr` (back) + `@greenborn/vue-greenborn-ocr` (front): OCR experimental con modelos ONNX (YOLOv5) entrenados en `/media/debian/uso_general/ocr_para_bots` (`data/models/<nombre>/weights/best.onnx`); los paquetes no incluyen modelos. Versión 0.2.0 (2026-12-12): análisis por partes (tiles), `GET /models`, `modelosDeCarpeta`, componente `GbOcr` (`/vue`) y `umbralEspacio` relativo al hueco típico del renglón. **0.2.0 pendiente de publicar en npm** (en npm: 0.1.0; token rechazado). Demo de ambos: `npm run dev` en `vue-greenborn-ocr/`, requiere `demo/.env` con `OCR_MODELOS`. Sin consumidores (`ocr_para_bots` usa su propio código).
- `@greenborn/express-greenborn-imagenes` (back) + `@greenborn/vue-greenborn-imagenes` (front): imágenes guardadas en tamaño y resolución definidos, con miniaturas por ancho de pantalla. Guardar, cambiar el acceso y eliminar son métodos internos: la API HTTP es de solo consulta y no debe sumar rutas de escritura. Acceso por imagen: público o con permisos de `express-greenborn-sso-back`. La lista `ANCHOS_PANTALLA` está en los dos paquetes y debe coincidir. Back 0.3.0 (2026-12-25: `optimizarImagen` y subpath `/optimizar`, recorte, `conservarOriginal`, sin pérdida para gráficos), front 0.1.0. **Sin publicar en npm.** Demo de ambos: `npm run dev` en `vue-greenborn-imagenes/`. Consumidores: ver `PROYECTOS_PAQUETES_GREENBORN.md`.
- `@greenborn/express-greenborn-notificaciones` (back) + `@greenborn/vue-greenborn-notificaciones` (front): Web Push/VAPID reutilizable (router de suscripción, envío, migración Knex, listener de service worker). Agnóstico de auth: recibe `authMiddleware` por inyección de dependencias, pensado para usarse junto a `@greenborn/express-greenborn-sso-back` sin depender de él. Ver README de cada paquete. Creados el 2026-11-04 como extracción del mecanismo hardcodeado en `sistema-gestion-interno` (sgi); **publicados en npm bajo el scope `@greenborn` el 2026-11-04 (versión 0.1.0) — la cuenta personal `2012lucho` requiere 2FA/OTP para publicar paquetes sin scope, pero la organización `@greenborn` tiene un token de acceso granular con bypass de 2FA, así que a partir de ahora los paquetes nuevos de este monorepo que necesiten publicarse sin interacción humana en el momento deben nombrarse con el scope `@greenborn/<nombre>`**. Aún no consumidos por ningún proyecto — pendiente decisión del usuario sobre migración de sgi.
- Índice de todos los paquetes del monorepo con una breve descripción de para qué sirve cada uno: `PAQUETES.md` (raíz). Mantenerlo actualizado al agregar o quitar un paquete.
- El listado de proyectos/subproyectos que usan uno o más de estos paquetes (con rutas y versiones) está en `PROYECTOS_PAQUETES_GREENBORN.md` (raíz del repo, ignorado por git).
- **Regla obligatoria**: ante cualquier modificación de código o bump de versión de un paquete de este monorepo, consultar `PROYECTOS_PAQUETES_GREENBORN.md` y **preguntar siempre al usuario** si desea actualizar los proyectos/subproyectos que implementan ese paquete antes de continuar.
- **Regla obligatoria de versión y publicación**: siempre que se toque un paquete propio de este monorepo, se debe subir su número de versión (`package.json`) y publicarlo en npm. No dejar cambios de paquete sin versión nueva ni sin publicar. **Excepción**: los paquetes listados en la sección "Paquetes que NO deben publicarse" no se publican en npm.
- **La publicación se hace siempre con el workflow de GitHub Actions (trusted publishing por OIDC), disparado por un tag** con formato `<paquete>-v<version>` (por ejemplo `recursos-v0.4.0`). **No se usan tokens de npm** (ni en `~/.npmrc` ni en variables de entorno). Si un paquete no tiene workflow, primero hay que crearlo y configurar el trusted publisher en npmjs.com (owner `Greenborn`, repo `opencode_dev`, nombre del archivo del workflow) antes de publicar. El `repository` del `package.json` debe coincidir con ese repo.
- **Excepción a la regla de tokens (solo primera publicación)**: si el paquete todavía **no existe en npmjs.com**, su primera publicación puede hacerse con un token de acceso de npm (granular, de la organización `@greenborn`), porque el trusted publisher no puede configurarse hasta que el paquete exista. Esta excepción aplica únicamente a la primera publicación de un paquete nuevo; a partir de la segunda versión se vuelve obligatorio el workflow con OIDC y no se usan tokens. El token nunca se guarda en el repo, `package.json` ni workflows: se usa solo en el momento (variable de entorno temporal o `--otp`/login puntual) y no se deja en `~/.npmrc`. Después de la primera publicación, configurar el trusted publisher en npmjs.com y crear el workflow antes de publicar la siguiente versión.

## Scripts de publicación

- Publicación pendiente (2027-01-01), en este orden: `vue-greenborn-tree-view` 1.1.0 (en npm: 1.0.1); luego `vue-greenborn-directory-picker` 1.1.0 (en npm: 1.0.1) y `vue-greenborn-file-explorer` 0.8.0 (en npm: 0.7.0), que requieren `tree-view` ^1.1.0. Antes del tag de `file-explorer`, cambiar su devDependency `file:../vue-greenborn-tree-view` por `^1.1.0` y regenerar el lock. `tree-view` y `directory-picker` necesitan además el trusted publisher en npmjs.com. Aparte, `vue-greenborn-tienda` 0.2.3 (en npm: 0.2.1): declara `vue-greenborn-crud` `^0.4.2`, versión que no está en npm y cuyo rango no admite la 0.5.0 publicada (ajustarlo antes de publicar), y su peer de `tree-view` sigue en `^1.0.1` (subirlo cuando `tree-view` 1.1.0 esté publicado). Quitar esta línea al publicar.
- Cada paquete con workflow tiene un `publicar.sh` en su carpeta: crea el tag de la versión de `package.json`, lo sube y espera a que aparezca en npm (`--dry-run` para solo verificar). La lógica está en `scripts/publicar-paquete.sh`.
- La cobertura de GitHub Actions está en `docs/PUBLICACION.md`, generado con `node scripts/publicaciones.mjs doc`. Regenerarlo al agregar o quitar un paquete o workflow y al publicar.
- Al crear el workflow de un paquete, copiar también el `publicar.sh` en su carpeta.
- `node scripts/publicaciones-cli.mjs` abre una página local con las publicaciones pendientes para verificarlas y publicarlas (`--no-abrir`, `--port <n>`, `--help`).

## Paquetes que NO deben publicarse

- Antes de publicar cualquier paquete del monorepo, verificar que no esté en esta lista. Actualmente no hay paquetes excluidos: `@greenborn/vue-greenborn-reporte-contextual` se publica en npm desde la versión `0.1.8` (2026-11-01), ya que no contiene información sensible.