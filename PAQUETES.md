# Paquetes del monorepo Greenborn

Listado de todos los paquetes npm del monorepo (68, todos bajo el scope `@greenborn/`): para qué sirve cada uno, cuándo no aplica y con cuál se combina. Para elegir por necesidad, ver la guía de `AGENTS.md`.

> Fuente de verdad de versiones: `package.json` de cada paquete (la columna Versión refleja la local). Los proyectos que consumen estos paquetes están en `PROYECTOS_PAQUETES_GREENBORN.md` (no versionado).
>
> Estado en npm y cobertura de publicación automática por GitHub Actions: ver [`docs/PUBLICACION.md`](docs/PUBLICACION.md) (generado con `node scripts/publicaciones.mjs doc`).

> `@greenborn/express-greenborn-sgi-eventos` 0.1.0 publicado en npm. Consumidores: `encuestas.top`, `profesionales.top`, `Eventos.top`, `precios` y `GFC-Back` (ver `PROYECTOS_PAQUETES_GREENBORN.md`).

## Backend (Node / Express)

| Paquete | Versión | Para qué sirve | Cuándo no aplica / con qué se combina |
|---|---|---|---|
| `@greenborn/express-greenborn-sso-back` | 1.17.0 | Autenticación SSO para Express contra el servidor de auth Greenborn: middlewares y router de sesión, rate limiting, helmet, WebSocket (socket.io). Opcionales: RBAC (roles y permisos), login local, preferencias de usuario, registro de actividad y alertas de login inválido al SGI. | Contraparte de `vue-greenborn-sso-front` / `angular-greenborn-sso-front`. El rate limiting es en memoria y por proceso. |
| `@greenborn/express-greenborn-crud` | 0.4.0 | Router CRUD genérico (listar, ver, crear, editar, eliminar) para una tabla Knex protegido con permisos: joins de lectura, filtros con operadores, búsqueda, paginación, hooks y borrado lógico. | Requiere el objeto `sso` inyectado y `req.user`. Front: `vue-greenborn-crud`. Ver `docs/CRUD_RBAC.md`. |
| `@greenborn/express-greenborn-flujos` | 0.2.0 | Motor genérico de flujos: definiciones como grafo (nodos de comando y espera), ejecución manual secuencial con `spawn` sin shell, historial, activar/desactivar, cancelación y progreso en vivo por socket. Permisos RBAC inyectados. | Sin lista blanca de comandos por defecto (`comandosPermitidos: null`): riesgo aceptado para ADMIN, configurarla antes de abrirlo a otros roles. Solo ejecución manual, sin cron ni reanudación. Front: `vue-greenborn-flujos`. |
| `@greenborn/express-greenborn-canvas-recorder` | 0.1.0 | Graba en video (MP4, WebM o GIF) animaciones HTML en canvas: Chromium headless con reloj virtual, captura cuadro a cuadro y ffmpeg. Router con cola, progreso, cancelación y descarga, o uso directo con `grabar()`. | Requiere ffmpeg y Chromium en el servidor. Solo el canvas: sin audio, HTML superpuesto ni animaciones CSS. Cola en memoria por proceso. Front: `vue-greenborn-canvas-recorder`. |
| `@greenborn/express-greenborn-fuentes` | 0.1.0 | Biblioteca interna de fuentes tipográficas: catálogo Knex, archivos TTF/OTF/WOFF en disco, permisos CRUD del SSO e importación de exportables de DaFont (análisis previo, progreso, respaldo al reemplazar). | Requiere el objeto `sso` inyectado. Sin WOFF2. Importaciones en memoria por proceso. Front: `vue-greenborn-fuentes`. Sin publicar en npm (pendiente de revisión). |
| `@greenborn/express-greenborn-galeria-image` | 1.0.1 | Galería de imágenes: subida (multer), thumbnails y metadatos (sharp), disco local y paginación. | Almacena en disco local. Utilizable con o sin RBAC. Front: `vue-greenborn-galeria-image`. |
| `@greenborn/express-greenborn-imagenes` | 0.2.0 | Guarda imágenes en un tamaño y una resolución definidos (método interno) y entrega miniaturas ajustadas a los anchos de pantalla más comunes. API de solo consulta; cada imagen es pública o exige permisos del SSO. | Disco local, sin base de datos ni listados: el proyecto guarda el `id`. Sin subida HTTP. No conserva el original. Se combina con `express-greenborn-sso-back`. Front: `vue-greenborn-imagenes`. |
| `@greenborn/express-greenborn-google` | 0.3.0 | Gmail (envío y creación de borradores), Drive y Sheets con sesión de Google: importación del JSON de cliente, router de autenticación y tokens cifrados en Knex o SQLite local. | Node >= 22. Con `drive.file` solo ve archivos de la app. No lee la bandeja. No autentica a los usuarios de la app (recibe `authMiddleware`). |
| `@greenborn/express-greenborn-mercado-pago` | 1.0.1 | Cliente de la API de Mercado Pago y receptor de webhooks con deduplicación. | No incluye procesador de eventos, sucursales ni POS/QR: el host decide qué hacer con cada webhook. |
| `@greenborn/express-greenborn-sgi-eventos` | 0.1.0 | Aviso al panel de eventos del SGI: middleware de errores de Express (5xx), captura de errores no controlados y de `console.error`, y eventos de negocio (búsqueda, login Google, carga comunitaria). Envío en segundo plano con tiempo límite, deduplicación y cuota; sin dependencias. | Requiere `SGI_EVENTOS_URL` y `SGI_EVENTOS_API_KEY` (sin ellas no envía). No registra IP, body ni usuario, pero el mensaje del error sale tal cual. Publicado en npm (0.1.0). |
| `@greenborn/express-greenborn-notificaciones` | 0.1.1 | Web Push (VAPID): router de suscripción, envío a uno o todos los usuarios y migración Knex de `push_subscriptions`. | No autentica (recibe `authMiddleware`). Front: `vue-greenborn-notificaciones`. |
| `@greenborn/express-greenborn-telegram` | 0.1.0 | Configuración de bots de Telegram: tabla de bots (token, chats, `api_base`, `activo` y flags propios por `camposExtra`), cliente de la Bot API con reintentos, envío best-effort con escape MarkdownV2, prueba de envío y router admin protegido con permisos `<recurso>.<accion>` del SSO. | Requiere `express-greenborn-sso-back` con `rbac`. No incluye la lógica de eventos ni la asignación de bots a dispositivos (es del proyecto). Front: `vue-greenborn-telegram`. |
| `@greenborn/express-greenborn-perfil` | 0.1.0 | Perfil de usuario editable y perfil público: lista blanca de salida con interruptor de privacidad por campo (apagado por defecto) y migración idempotente. Término de la entidad configurable (por defecto `negocio`). | Sin campos de dominio propios. Front: `vue-greenborn-perfil`. |
| `@greenborn/express-greenborn-locales` | 0.1.0 | Locales con dirección y ubicación: CRUD con verificación de propietario, listado público solo de locales publicados y coordenadas validadas. Término configurable. | Front: `vue-greenborn-locales-mapa`. |
| `@greenborn/express-greenborn-ocr` | 0.2.0 | OCR experimental (caracteres, sílabas u objetos según el modelo): router `POST /image-ocr` y `GET /image-ocr/models`, inferencia ONNX (YOLOv5) con análisis por partes (tiles) y NMS. | No trae modelos: se pasa la ruta o una carpeta. Corre en CPU. No autentica. Front: `vue-greenborn-ocr`. |
| `@greenborn/greenborn-facebook-publisher` | 0.1.0 | Publicación en páginas de Facebook con la Graph API oficial de Meta: texto, enlace, foto (URL o archivo), programación y borrado. Sin dependencias. | Solo páginas (no perfiles personales). Requiere Page Access Token con `pages_manage_posts`. Sin reintentos ni cola: lo decide el consumidor. |
| `@greenborn/greenborn-memory-cache` | 1.0.1 | Caché en memoria para Node.js con TTL por entrada, límite LRU opcional, eventos y limpieza periódica. Sin dependencias. | Por proceso: no sirve como caché compartida entre instancias. |
| `@greenborn/greenborn-busqueda-memoria` | 0.1.0 | Índice de búsqueda en memoria: normalización sin tildes, búsqueda por palabras con ranking AND/OR, orden por precio con paginación estable, sugerencias de autocompletado y alta/baja/purga de entradas. Sin dependencias; la lógica del proyecto entra por opciones. | Por proceso: el índice no se comparte entre instancias. No pagina ni carga desde base de datos (lo hace el proyecto). Consumidor previsto: GFC-Back (en integración). |
| `@greenborn/motor-multijugador` | 0.1.0 | Núcleo multijugador para Node: salas con `worker_thread`, puente socket.io y worker, acks y registro de sistemas con hooks. | Sin reglas de juego ni interfaz de mapa/streaming de chunks. |
| `@greenborn/mapa-voxel-back` | 0.1.1 | Generador de mapas voxel del lado del servidor (terreno, edificios, chunks, luces, índice de salas) con plugins de datos de juego. | Todos los plugins son obligatorios. Los tipos de bloque y constantes del mundo son del paquete. Visualización: `mapa-voxel`. |
| `@greenborn/express-greenborn-recursos` | 0.7.0 | Servidor instalable de estadísticas de consumo de un host Linux (CPU, RAM, swap, red, procesos y disco) con API HTTP protegida por API key. | Solo Linux. No guarda historial ni evalúa alarmas: lo hace quien lo consulta. |
| `@greenborn/web-desktop-session` | 0.1.0 | Sesiones de escritorio virtual (Xvfb + noVNC) accesibles desde el navegador y gestión de emuladores Android por CLI. | Requiere dependencias de sistema (Debian/Ubuntu). |

## Frontend Vue 3 (y utilidades front)

| Paquete | Versión | Para qué sirve | Cuándo no aplica / con qué se combina |
|---|---|---|---|
| `@greenborn/vue-greenborn-sso-front` | 1.10.0 | Cliente SSO: login con Google, intercambio de token, verificación de sesión, logout, callback para vue-router, permisos RBAC, WebSocket, preferencias de usuario y autoactualización PWA. | Back: `express-greenborn-sso-back`. No registra el service worker. |
| `@greenborn/vue-greenborn-crud` | 0.4.0 | Módulo CRUD completo: tabla lazy, filtros, formularios y confirmaciones, botones según permisos, formulario personalizable, preferencias de columnas y ayuda contextual (data-help). | Usa `vue-table-editor` y `vue-greenborn-modal-manager`; back: `express-greenborn-crud`. Para solo listar, usar `vue-table-editor`. |
| `@greenborn/vue-table-editor` | 1.5.0 | Tabla genérica: columnas redimensionables y reordenables, preferencias, búsqueda y filtros, edición inline, paginación, lazy loading, CSV e infinite scroll. | Tabla plana: para jerarquías, `vue-greenborn-tree-view`. |
| `@greenborn/vue-greenborn-modal-manager` | 1.8.1 | Gestor de modales (formularios, alertas y confirmaciones) con modales anidados, sin Pinia. | Montar `ModalContainer` una sola vez. El texto de alertas y confirmaciones se interpreta como HTML salvo con `texto_plano: true`. Base de `crud`, `map-selector` y `reporte-contextual`. |
| `@greenborn/vue-side-menu` | 1.1.3 | Menú lateral configurable y responsive, con filtrado opcional por permisos y soporte de vue-router. | Para paneles con tabs, `vue-greenborn-panels`. |
| `@greenborn/vue-greenborn-panels` | 1.0.3 | Paneles y tabs reordenables: registry de tabs, TabBar con drag & drop y panel colapsable y redimensionable. | Para dashboards de cards, `vue-greenborn-dashboard-cards`. |
| `@greenborn/vue-greenborn-dashboard-cards` | 1.5.1 | Infraestructura de dashboard por cards: grid, pestañas por usuario, drag & drop, configuración por card y pestaña, preferencias inyectables o en localStorage y sparkline SVG. | No incluye cards de contenido: las define el proyecto. |
| `@greenborn/vue-greenborn-line-chart` | 1.1.0 | Gráfico de líneas en SVG (series, leyenda, grilla y tooltips) para métricas simples. | Solo líneas. Para una miniatura dentro de una card, el sparkline de `dashboard-cards`. |
| `@greenborn/vue-greenborn-bar-chart` | 0.1.0 | Gráfico de barras en SVG (simples o agrupadas, negativos, color por barra, tooltips, eventos click/dblclick) para estadísticas del área administrativa. | Solo barras verticales, sin apilar. Para líneas, `vue-greenborn-line-chart`. |
| `@greenborn/vue-greenborn-fuentes` | 0.1.0 | Selector de fuente para editores (SVG, canvas o DOM) con vista previa y carga autenticada, gestor del catálogo según permisos e importación de DaFont. | Back: `express-greenborn-fuentes`. El gestor requiere `vue-greenborn-modal-manager`. Sin publicar en npm (pendiente de revisión). |
| `@greenborn/vue-greenborn-galeria-image` | 1.1.1 | Galería con lazy load y lightbox (zoom, pan, pantalla completa, navegación, descarga y metadatos). | Back sugerido: `express-greenborn-galeria-image` (funciona con cualquier lista). Para una sola imagen, `image-viewer`. |
| `@greenborn/vue-greenborn-imagenes` | 0.1.0 | Componente `GbImagen`: presenta una imagen guardada con la miniatura que corresponde al ancho y la densidad de la pantalla. Públicas o con sesión SSO. | Requiere `express-greenborn-imagenes`. Para zoom, `image-viewer`; para galería con lightbox, `galeria-image`. |
| `@greenborn/vue-greenborn-image-viewer` | 1.0.4 | Visor de una imagen con zoom, pan y rotación (preview), con slot para overlays (anotaciones/detecciones). | No persiste rotaciones ni recorta píxeles. |
| `@greenborn/vue-greenborn-flujos` | 0.3.0 | Administración de flujos: `FlujosAdmin` (lista con activar, ejecutar y cancelar, historial y progreso en vivo), editor de grafo con node-editor (apto para móvil), `EjecucionProgreso` y `HistorialEjecuciones`. Api, socket y permisos inyectados (sin SSO ni Pinia). | Back: `express-greenborn-flujos`. Requiere `vue-table-editor`, `vue-greenborn-modal-manager` y `vue-greenborn-node-editor` (peers) y sus estilos importados por el proyecto. |
| `@greenborn/vue-greenborn-canvas-recorder` | 0.1.0 | Graba una animación HTML en canvas a partir de su path: vista previa, grabación al terminar la carga, progreso y descarga del video. | Requiere `express-greenborn-canvas-recorder`. Para cámara, `webcam-viewer`. |
| `@greenborn/vue-greenborn-webcam-viewer` | 1.0.3 | Webcam: permisos, selección de cámara, captura de frames y bounding boxes. | No hace detección ni guarda: lo resuelve la aplicación. |
| `@greenborn/vue-greenborn-map-viewer` | 1.3.1 | Visor de mapa Leaflet con múltiples puntos. | Solo muestra; para elegir una ubicación, `map-selector`; para locales, `locales-mapa`. |
| `@greenborn/vue-greenborn-map-selector` | 1.1.1 | Selector de ubicación en mapa Leaflet dentro de un modal, con opción de usar el GPS. | Requiere `vue-greenborn-modal-manager`. |
| `@greenborn/vue-greenborn-perfil` | 0.1.0 | Perfil editable y vista pública: formulario generado desde el esquema de campos, privacidad por dato y composable de carga y guardado. | Back: `express-greenborn-perfil`. |
| `@greenborn/vue-greenborn-locales-mapa` | 0.1.0 | Listado de locales con mapa, enlace "Cómo llegar" y composable de CRUD. | Envuelve `vue-greenborn-map-viewer`; back: `express-greenborn-locales`. |
| `@greenborn/vue-greenborn-markdown-viewer` | 1.0.1 | Convierte Markdown (GFM) en HTML sanitizado con DOMPurify y estilos propios. | Solo visualiza, no es un editor. |
| `@greenborn/vue-greenborn-money-input` | 1.1.0 | Campo de moneda con formato argentino que emite un `Number`. | Solo montos. |
| `@greenborn/vue-greenborn-cuit-input` | 1.0.0 | Campo de CUIT argentino con máscara y validación de dígito verificador; emite solo valores válidos. Exporta las utilidades de validación. | Requiere Bootstrap 5 cargado. No reemplaza la validación del backend. |
| `@greenborn/vue-greenborn-tree-view` | 1.0.1 | Vista de árbol con carga diferida (`cargarNodos` del consumidor) y slots. | Para elegir carpetas, `directory-picker`. |
| `@greenborn/vue-greenborn-node-editor` | 0.2.1 | Modelo de grafo (nodos, puertos, conexiones) con validación, serialización JSON y deshacer/rehacer, sin dependencias; incluye el lienzo Vue `GrafoLienzo` y `ControlesLienzo` (`/vue`). El motor de ejecución no está incluido (lo provee `express-greenborn-flujos`). | Con gestos táctiles (zoom con dos dedos) desde 0.2.1. |
| `@greenborn/vue-greenborn-directory-picker` | 1.0.1 | Selector de directorios; el consumidor provee cómo cargar las carpetas (API, IPC, etc.). | Sobre `vue-greenborn-tree-view`. No accede al filesystem. |
| `@greenborn/vue-greenborn-file-explorer` | 0.5.0 | Explorador de carpetas y miniaturas (árbol con íconos, ruta, buscador sin acentos, zoom, slot de acciones, teclado, menú contextual sobre ítems y carpetas del árbol); el consumidor provee los datos y las acciones. | Selección simple; sin arrastrar y soltar. Sobre `vue-greenborn-tree-view`. |
| `@greenborn/vue-greenborn-remote-terminal` | 1.0.5 | Terminal xterm.js (ANSI, scrollback, redimensionado) agnóstica del transporte. | El transporte (socket.io, WebSocket) y el backend los implementa el consumidor. |
| `@greenborn/vue-greenborn-telegram` | 0.2.0 | Panel de administración de bots de Telegram: listado, alta, edición, eliminación, verificación de token, búsqueda de chat_id y prueba de envío. Las acciones se ocultan según la prop `puede`. | Back: `express-greenborn-telegram`. Requiere `vue-greenborn-modal-manager` y `<ModalContainer />` montado. |
| `@greenborn/vue-greenborn-notificaciones` | 0.1.0 | Cliente Web Push (VAPID) para Vue 3 / PWA: suscripción, `usePush` y listeners para el service worker (`/sw`). | No genera el service worker. Back: `express-greenborn-notificaciones`. |
| `@greenborn/vue-greenborn-reporte-contextual` | 0.4.0 | Reporte de un elemento de la interfaz (Alt + clic derecho, o tecla `d` + clic) con su contexto y captura opcional (editable con `vue-greenborn-image-editor`), registrado en el SGI. | Específico del SGI (usa sus endpoints públicos). Requiere `ModalContainer`. Modo móvil: `BotonReporteMovil`, `iniciarReporteMovil` y `esDispositivoMovil`. |
| `@greenborn/vue-greenborn-image-editor` | 0.1.4 | Editor de imágenes sobre canvas: pincel, elipse, cuadrado, texto, paleta de colores, grosor y deshacer. Devuelve la imagen editada como data URL. | Sin dependencias de API: el consumidor decide qué hacer con la imagen. Usado por `reporte-contextual`. |
| `@greenborn/vue-greenborn-ocr` | 0.2.0 | OCR experimental: componente `GbOcr` (`/vue`) para cargar una imagen y ver cajas y texto, más utilidades JS agnósticas del framework (cliente y armado del texto). | Back: `express-greenborn-ocr`. `GbOcr` usa `vue-greenborn-image-viewer`. Incluye la demo de ambos paquetes. |

| `@greenborn/vue-greenborn-pwa` | 0.2.1 | PWA para Vue 3 + Vite: manifest, íconos, service worker base, Web Share Target y composables de registro e instalación. | Push aparte: `vue-greenborn-notificaciones`. |

## Frontend Angular

| Paquete | Versión | Para qué sirve | Cuándo no aplica / con qué se combina |
|---|---|---|---|
| `@greenborn/angular-greenborn-sso-front` | 1.1.0 | Cliente SSO para Angular 21: login con Google, bearer token, guard de rutas y WebSocket. | Back: `express-greenborn-sso-back`. |
| `@greenborn/angular-greenborn-image-detail` | 1.0.1 | Visor de detalle de imagen (zoom, pan, pantalla completa, descarga) y modal con navegación. | Requiere Bootstrap y Bootstrap Icons. |

## Juegos: controles, modelos 3D, mapas voxel y simulación

| Paquete | Versión | Para qué sirve | Cuándo no aplica / con qué se combina |
|---|---|---|---|
| `@greenborn/controles-juego` | 0.1.0 | Controles unificados (teclado, mouse, táctil y gamepad) y marco de pantalla para móvil y escritorio: joysticks y botones en pantalla, orientación, pantalla completa y pausa. Núcleo sin dependencias; adaptadores para three.js y Phaser. | No trae bucle, escenas ni física. Sin publicar en npm (pendiente de revisión). |
| `@greenborn/modelos-personajes` | 0.8.0 | Muñeco articulado y personaje voxel para three.js: animaciones, personajes aleatorios, pool instanciado; geometría apta para Web Worker. | El adaptador three.js requiere la build WebGPU. |
| `@greenborn/accesorios-personaje` | 0.3.0 | Accesorios del personaje voxel: gorra, sombrero, lentes y canasta. | Requiere `modelos-personajes`. |
| `@greenborn/constructor-personaje` | 0.4.0 | Constructor del personaje voxel: configuración, panel DOM y vista previa 3D. | Requiere `modelos-personajes` y `accesorios-personaje`. |
| `@greenborn/modelos-arboles` | 0.2.0 | Modelos procedurales de trece especies de árbol (núcleo puro y adaptador three.js). | No conoce el catálogo ni el mapa del juego. |
| `@greenborn/modelos-vehiculos` | 0.2.0 | Modelos procedurales de autos, pickups, furgones, buses, camiones, motos y drones. | Solo visual: la simulación de tránsito es `transito`. |
| `@greenborn/mapa-voxel` | 0.6.0 | Visualización cliente de mapas voxel: greedy meshing, culling entre chunks, Web Workers, modo estático y atlas. Núcleo sin dependencias; adaptador three.js opcional. | No genera mapas (ver `mapa-voxel-back`). La sombra del sol entra por el hook `iluminacion`. |
| `@greenborn/sombras-horneadas` | 0.1.0 | Sombra del sol horneada para mapas voxel (visibilidad por cara, ocluyentes, modos baked/mixto/realtime). Módulo puro. | Calcula niveles; no malla ni dibuja. Se combina con `mapa-voxel`. |
| `@greenborn/transito` | 0.1.0 | Red vial y simulación de tránsito en grilla (carriles, IDM, reserva de intersecciones). Módulo puro. | No dibuja (ver `modelos-vehiculos`). |

## Estilos (CSS puro)

| Paquete | Versión | Para qué sirve | Cuándo no aplica / con qué se combina |
|---|---|---|---|
| `@greenborn/common-css` | 0.1.1 | Framework CSS liviano compatible con las clases de Bootstrap 5 (grilla, utilidades, formularios, botones, cards, alertas, tablas, navegación), con variables `--gb-*` y tema oscuro. Sin JavaScript ni dependencias en runtime; peso unos 8,6 KB gzip. | Sin componentes con JS (modal, tooltip, offcanvas, etc.). Demo en el puerto 5175. |

## Notas

- `crud-demo/` (demo integrada de CRUD + SSO) y `docs/` no son paquetes y no se cuentan.
- Todos los paquetes usan el scope `@greenborn/` (regla de `AGENTS.md` para paquetes nuevos).
- Ante cualquier cambio o bump de versión de un paquete, revisar `PROYECTOS_PAQUETES_GREENBORN.md` y consultar al usuario antes de actualizar los proyectos consumidores (regla de `AGENTS.md`).
