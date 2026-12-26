# Plan: paquete de tienda genérica configurable

Estado: en implementación (ver 3.14). Este documento reúne todo el relevamiento previo al diseño (dependencias propias, sondeo de tiendas) y, luego, el plan general de implementación con preguntas abiertas.

## Avance (para retomar)

Regla: esta sección se actualiza al cerrar o lanzar cada tarea (pedido del usuario, 25/12/2026). Verificación conjunta del coordinador (25/12/2026): express-greenborn-tienda 169/169, vue-greenborn-tienda 122/122, tienda-demo/backend 3/3, imagenes 30/30, sso-back 175/175, mercado-pago 29/29, pwa 12/12, crud 61/61, image-editor 6/6; builds de vue-greenborn-tienda y tienda-demo/frontend correctos; vue-table-editor sin script de test.

| Tarea | Estado | Verificación |
|---|---|---|
| F1A sso-back 1.17.1 (express-greenborn-sso-back) | Terminado. Sin publicar. | 175/175 tests |
| F1B mercado-pago 1.1.0 | Terminado. Sin publicar. Firma no probada con aviso real. | 29/29 tests, compila |
| F2 base express-greenborn-tienda + CONTRATO.md | Terminado | 28/28 |
| F3A catálogo | Terminado | 7/7 |
| F3B precios | Terminado | 9/9 |
| F3C+3D clientes, envíos, contenidos, configuración | Terminado | clientes 8/8, envíos 5/5, contenidos 4/4 |
| F5A base vue-greenborn-tienda + CONTRATO.md | Terminado | 28 tests, compila |
| F5B catálogo y ficha (front) | Terminado. Sin probar en navegador. | 36/36, compila |
| Documentación del plan: decisiones (3.14), eventos SGI (3.15), PWA (3.16), regla de paquetes propios (3.2), regla de tablas del panel (3.7 y contrato del front) | Terminado | - |
| F4A+4C carrito, checkout, pedidos, avisos (incluye arreglo: validar query debe ignorar unique_id) | Terminado. Rutas 4A+4C volcadas a CONTRATO.md y README de express-greenborn-tienda. | npm test 88/88 |
| F4B pagos, webhook y simulador de Mercado Pago (express-greenborn-tienda/simulador/mercadoPago.js) | Terminado. No probado contra Mercado Pago real. | Suite completa 90/90 |
| F5D cuenta del cliente (front) | Terminado. Sin probar en navegador. | Compila, 43 tests ok y 1 falla conocida por la regla de vue-table-editor en tienda pública |
| Corrección de seguridad XSS en vue-table-editor (celdas con v-html sin escapar): opción `escapar-html`, retrocompatible | Terminado: vue-table-editor 1.6.0 (prop escapar-html), vue-greenborn-crud 0.4.1, tienda front. Sin publicar. | vue-greenborn-crud 61/61, tienda front 46/46 |
| Preguntar al usuario si se actualizan consumidores de XSS. vue-table-editor: mercado_pago_iot/frontend, precios/front, profesionales.top/frontend, sgi-frontend, sgi-frontend-clientes, test_desarrollo_agentes/frontend, ocr_para_bots/front_train. vue-greenborn-crud: precios/front, sgi-frontend | Pendiente de preguntar | - |
| Caché de productos y búsqueda en memoria (greenborn-memory-cache y greenborn-busqueda-memoria), sección 3.17 | Terminado | cache y catálogo 12/12 (suite 95/95 antes de retoques finales) |
| F5C carrito/checkout/pedido (front), depende de 4A | Terminado. Sin probar en navegador ni contra back real. Límites: cotizar envío exige código postal incluso para retiro; si hay tipo de envío habilitado sin métodos cargados, el front no deja avanzar. | 53/53, compila |
| F5E panel catálogo, precios y stock | Terminado. Sin probar en navegador. | 64/64, compila |
| 4D eventos SGI (3.15) | Terminado. SGI real no probado; falta demo con simulador SGI. 7 defectos corregidos en la revisión de caché | express-greenborn-tienda 107/107 tres veces |
| Revisión crítica de la caché: verificar que toda escritura actualiza la caché | Terminado. 7 defectos corregidos (ver 4D) | express-greenborn-tienda 107/107 tres veces |
| Recorte de imágenes y helper de redimensión/optimización exportable (sección 3.19) | Terminado en paquetes: express-greenborn-imagenes 0.3.0 (`optimizarImagen` en subpath `./optimizar`) y vue-greenborn-image-editor 0.2.0 (`GbImageCropper`) | imagenes 28/28; geometría del recorte 6/6; recorte probado en Chromium móvil emulado |
| Análisis con Opus del diseño móvil de la tarjeta de producto y de metatags estáticos (sección 3.20) | TERMINADO análisis Opus 3.20. Los 5 puntos de 3.20 M se adoptan como recomendados (reversibles, informados al usuario el 25/12/2026) | Solo lectura de código; sin probar en navegador ni en nginx |
| 1E ajuste `rellenar` en express-greenborn-imagenes, para la imagen de 1200x630 (3.20 D) | Terminado (25/12/2026 tarde) | express-greenborn-imagenes 30/30 |
| 5J tarjeta de producto móvil: grilla, precios, área táctil, esqueletos y accesibilidad (3.20 A y B) | TERMINADO. Sin probar en navegador. Compila. | 91/91, compila. Pendiente en F6: medidas a 320/360/390/768/1366 px, texto al 200 %, CLS, importes de 8 cifras, esqueleto |
| 5K SPA sobre HTML estático: título, canónica y cuerpo estático (3.20 L), después de 4G y 5J | TERMINADO. Sin probar en navegador ni contra back real. Desajustes con el back (título de ficha e inicio al navegar, base del panel fija en rutas.js, documentar rutas /admin/estatico) enviados al agente del back | 111/111 tests, compila |
| F5F panel pedidos, clientes, configuración, contenidos. Después, verificar tablas sobre el código | TERMINADO. Compila. Probado solo con HTTP simulado, sin navegador ni back real. | 71/71, compila |
| PWA: 1D vue-greenborn-pwa 0.3.0 (12/12). Terminado; publicado en npm 0.3.0 (26/12/2026, con token; falta trusted publisher). Sin probar en navegador. 4E, 4F, 5G (3.16) | 1D terminado; TERMINADO 4E PWA back y 4F push y recorte en el back; TERMINADO 5G PWA front y recorte front (agente b, sin probar en navegador) | Verificación previa 25/12 tarde: express-greenborn-tienda 114/116 (fallan slugsPublicados en catalogo.test.js y el test de convenciones sobre src/estatico/escribir.js; faltan tests del estático); vue-greenborn-tienda 103/103. 5G: vue-greenborn-tienda 111/111, compila. Sin probar en navegador ni push real. De 3.19 faltan medidas por destino, límite para fotos de celular y conservarOriginal |
| Metatags Open Graph, redes sociales y SEO editable, imagen para compartir con recorte (3.18): 4G back (generador de HTML estático en carpeta pública, reemplaza `tienda.seo()`, 3.20), 5H front | 4G TERMINADO (generador estático en carpeta pública, reemplaza `tienda.seo()`). 5H TERMINADO en front (sin probar en navegador ni contra back real). Opción nueva `basePanel`. Límite: `seo_titulo` y `seo.titulo` no se exponen a la SPA (regla 3.20 E). Sin verificar: nginx (no instalado), plugin de Vite con Vite real, navegador, rastreadores | 4G: express-greenborn-tienda 154/154 tres veces; CONTRATO.md y README cubren estático y rutas de compra 4A+4C. 5H: vue-greenborn-tienda 111/111, compila |
| Sitemap optimizado, robots.txt, llms.txt, atribución y página de términos de uso de datos (3.21): tarea 4H back, parte front en 5I | Terminado: 3.21 agregado al plan. 4H TERMINADO (sitemap y robots; express-greenborn-tienda 154/154 tres veces). 5I no se da por hecha: en el panel ya están etiquetados seo.atribucion y seo.terminos | - |
| Privacidad, términos y condiciones, derechos ARCO, arrepentimiento, avisos por email y evento SGI `solicitud.arco` / `solicitud.arrepentimiento` (3.23): tareas 4I back y 5L front | 4I TERMINADO: migración `20270101000009_tienda_legal.js` y export `./simulador/mercadoPago`. 5L TERMINADO: incluye ajuste de ProductoVista, exclusión del panel del precache y actualización de tienda-demo. Sin verificar: email y SGI reales, navegador, nginx. Textos legales en BORRADOR con campos [COMPLETAR] (sin revisión de abogado). Pendiente de decisión del usuario o asesor legal: verificación por email en arrepentimiento (posible choque con la norma del botón de arrepentimiento, sin verificar); plazos asumidos (oposición 5 días hábiles, respuesta a arrepentimiento 10 días corridos desde la entrega, feriados vacío); aceptación de política sin casilla; una solicitud sin verificar no se puede rechazar | express-greenborn-tienda 169/169 tres veces; vue-greenborn-tienda 122/122 y build (verificación conjunta del coordinador) |
| Integración del recorte de imágenes (3.19): subir rango de express-greenborn-imagenes a ^0.3.0 y de vue-greenborn-image-editor a ^0.2.0 en express-greenborn-tienda; rutas de subida y panel | Integración en el back TERMINADA (4F); recorte en el front TERMINADO (5G/5H, sin probar en navegador). Falta preguntar al usuario por consumidores: Lab/petapp_top (imágenes), Greenborn/precios/front y uso_general/ocr_para_bots/front_train (image-editor) | - |
| Plan de venta de servicios, de productos y de productos y servicios juntos (sección 3.22): llamar a un subagente Sonnet que elabore el plan de mejora | PENDIENTE. Planificación, no ejecutada. Se ejecuta después de F6, salvo pedido del usuario antes | - |
| F6 tienda-demo (front en puerto 5175, back 4310, simuladores de MP 4312 y SGI 4311, tres perfiles; comandos en tienda-demo/README.md) | CREADA. Prueba en Chromium headless HECHA (25/12/2026) a 360 y 1366 px: páginas públicas, compra con Mercado Pago simulado, pedido por WhatsApp, panel, arrepentimiento con verificación por email simulado, PWA (instalable, sin conexión, apagado desde el panel). Corregidos en la prueba: CSS de vue-table-editor en LayoutAdmin.vue (tablas del panel sin estilos) y fecha de textos legales corrida un día. Detalles menores: ver (10) y (11) en Detalles detectados. Pendiente: nginx real, actualización de versión de la PWA, push real, prueba en teléfono real, revisión de SEO y seguridad, cabeceras de seguridad en Express, eventos SGI categoria_actualizada, producto_actualizado, precios_masivos e importacion_catalogo sin ejercitar, recompilar front y demo tras 5L | verificación conjunta del coordinador: backend 3/3 y build del front. Prueba en navegador hecha (25/12/2026). Próximo paso: nginx real, PWA, push real y teléfono real |
| F7 documentación (PAQUETES.md, AGENTS.md, PROYECTOS_PAQUETES_GREENBORN.md, docs/PUBLICACION.md). Las rutas de carrito, checkout, pedidos y avisos (4A+4C) ya están en CONTRATO.md y README | TERMINADA (documentación). Pendiente con aprobación del usuario: workflows y publicar.sh (faltan en mercado-pago, crud, table-editor, pwa, imagenes y los dos de tienda), publicación en npm y actualización de consumidores | - |
| Ronda 26/12/2026 (express-greenborn-tienda y vue-greenborn-tienda 0.2.0, publicados en npm el 26/12/2026 con token junto con vue-greenborn-pwa 0.3.0; sin commitear): (1) correos y textos legales usan la configuración vigente; (2) `pendiente_pago` no se confirma con la transición manual, exige `confirmar-pago` (`tienda_pagos.confirmar`); (3) bajar el stock físico por debajo de lo reservado responde 409 `STOCK_RESERVADO`; (4) reposición de stock = ventas menos devoluciones; (5) vencimientos: `a_confirmar` a 7 días o `horas_reserva` del medio, comprobante sin revisar a 14 días, aviso 48 h antes, máximo 500 unidades por pedido; (6) conciliación de órdenes de los últimos 30 días y botón "Consultar a Mercado Pago"; (7) tablero: ventas netas de reembolsos, excluye cancelados, expirados y en revisión; (8) límites de uso al crear carrito y cotizar; HSTS sin `includeSubDomains` ni `preload` por defecto en nginx; caché de catálogo con actualización parcial de stock (3.17); (9) comprobante en PDF, ver y reenviar avisos fallidos, listas de precios en el panel, exportación CSV, avisos por Telegram, cambio de contraseña con sesión iniciada y cambio de medio de pago de un pedido pendiente. Resueltos: detalle (4) de la lista de abajo y los pendientes de la ronda que cubre. Pendientes: commit y push; configurar trusted publisher en npmjs.com; limpieza y retención de comprobantes; prueba en navegador y con Mercado Pago real; `vue-greenborn-telegram` en el panel; marcar pedidos como facturados; gestión de empleados y roles | Sin tests en esta edición (solo registro del plan) | - |
| Detalles detectados (pendientes, sin tarea asignada): (1) guardado doble en vue-table-editor si se recarga la página durante una edición en línea (flushInlineEdit); (2) tree-view no expande nodos con teclado; (3) CrudModulo no admite valor por defecto en casillas; (4) resuelto 26/12: listas de precios en el panel; (5) line-chart del tablero no tiene serie temporal (el back no la entrega); (6) validar contraste de colores al guardar; (7) etiquetas de claves PWA/OpenGraph en ConfiguracionVista.vue; (8) resuelto en 5L: ProductoVista.vue ya no lee data.seo_titulo y /terminos-de-uso-de-datos es enlace `<a href>`; (9) resuelto en 5L: vue-greenborn-tienda excluye el panel del precache de la PWA (antes el CSS del panel entraba al precache); (10) document.title queda con el nombre de la tienda en carrito, checkout y panel; (11) desborde de 9 px en Envíos y Medios de pago del panel a 360 px | Pendientes 1 a 7; 8 y 9 resueltos en 5L (25/12/2026); 10 y 11 detectados en la prueba de navegador de F6 (25/12/2026), pendientes | - |

Cómo retomar: leer esta sección, los CONTRATO.md de express-greenborn-tienda y vue-greenborn-tienda, y correr `npm test` en cada paquete antes de seguir. Nada está commiteado.

## 1. Relevamiento de paquetes propios candidatos

Fuentes: PAQUETES.md, docs/PUBLICACION.md (2026-12-24, sin consultar red), package.json, README y parte del código. La carpeta de cada paquete es su nombre sin `@greenborn/`.

### 1.1 Backend

| Paquete | Ver. | npm | Uso en la tienda | Limitaciones |
|---|---|---|---|---|
| express-greenborn-sso-back | 1.17.0 | sí | Login Google/local, RBAC, preferencias, helmet, rate limit | SSO contra auth.greenborn.com.ar; las tablas de usuarios y tokens las crea el proyecto; límite y caché por proceso; ver riesgo 2 |
| express-greenborn-crud | 0.4.0 | sí | ABM de productos, categorías, precios, clientes, pedidos | Una sola tabla y PK simple; joins de solo lectura; sin edición masiva de precios ni concurrencia optimista |
| express-greenborn-mercado-pago | 1.0.1 | sí | Cliente `getPayment`/órdenes y webhook | Ver riesgo 1 |
| express-greenborn-imagenes | 0.2.0 | **no** | Fotos de producto, miniaturas, `guardarDesdeUrl` | La subida HTTP la escribe el proyecto; no guarda el original ni lista; Node >= 20.9 |
| express-greenborn-galeria-image | 1.0.1 | sí | Alternativa: subida multer, miniaturas y metadatos | Disco local; archivos siempre públicos; sin middlewares las rutas quedan abiertas; admite SVG por defecto |
| express-greenborn-notificaciones | 0.1.1 | sí | Push de estado de pedido o nuevas ventas (opcional) | Solo push, no email; `/prueba` envía a todos, hay que protegerla |
| express-greenborn-perfil | 0.1.0 | sí | Perfil del cliente y datos de la tienda (opcional) | Un registro por usuario; sin domicilios múltiples ni datos fiscales propios |
| express-greenborn-locales | 0.1.0 | sí | Sucursales y puntos de retiro (opcional) | No modela horarios de retiro ni stock por local |
| greenborn-busqueda-memoria | 0.1.0 | sí | Búsqueda del catálogo sin tildes, ranking, orden por precio, sugerencias | Índice por proceso; la carga desde la BD es del proyecto |
| greenborn-memory-cache | 1.0.1 | sí | Caché del catálogo y la configuración | Por proceso |
| express-greenborn-google | 0.3.0 | sí | Email de confirmación por Gmail; exportar a Sheets | Requiere OAuth de la cuenta de la tienda; Node >= 22; no es SMTP |
| express-greenborn-sgi-eventos | 0.1.0 | sí | Registro de eventos de la tienda en el SGI (ver 3.15) | Requiere URL y API key (sin ellas queda inactivo); `evento()` no deduplica, no limita ni reintenta |
| express-greenborn-telegram | 0.1.0 | sí | Aviso de pedidos al comerciante (opcional) | Requiere RBAC; la lógica de eventos es del proyecto |

### 1.2 Frontend

| Paquete | Ver. | npm | Uso | Limitaciones |
|---|---|---|---|---|
| vue-greenborn-sso-front | 1.10.0 | sí | Login Google o local, permisos, guard | Peer `socket.io-client`; sin pantallas de registro por contraseña ni recuperación |
| vue-greenborn-crud | 0.4.0 | sí | Pantallas del panel de administración | Peers table-editor y modal-manager; `accionesExtra` solo por fila |
| vue-table-editor | 1.5.0 | sí | Listados de pedidos; edición inline de precios | Tabla plana |
| vue-greenborn-modal-manager | 1.8.1 | sí | Modales, alertas y confirmaciones | Alertas interpretan HTML salvo `texto_plano` |
| vue-greenborn-money-input | 1.1.0 | sí | Precios en el panel | Formato argentino |
| vue-greenborn-cuit-input | 1.0.0 | sí | CUIT en datos de facturación | No cubre DNI ni condición IVA |
| vue-greenborn-imagenes | 0.1.0 | **no** | `GbImagen` responsive | Requiere su backend |
| vue-greenborn-galeria-image | 1.1.1 | sí | Fotos de la ficha con lightbox | No sube imágenes |
| vue-greenborn-image-viewer | 1.0.4 | sí | Zoom de una foto | Una sola imagen |
| vue-greenborn-image-editor | 0.1.4 | sí | Anotar imágenes (poco útil) | No recorta |
| vue-side-menu | 1.1.3 | sí | Menú del panel o de categorías | No es árbol de categorías |
| vue-greenborn-tree-view | 1.0.1 | sí | Árbol de categorías | Sin drag and drop |
| vue-greenborn-panels | 1.0.3 | sí | Tabs del panel (opcional) | - |
| vue-greenborn-dashboard-cards | 1.5.1 | sí | Dashboard de ventas | Sin cards incluidas |
| vue-greenborn-bar-chart / line-chart | 0.1.0 / 1.1.0 | **no** / sí | Estadísticas | Gráficos simples |
| vue-greenborn-markdown-viewer | 1.0.1 | sí | Descripciones y páginas legales | Solo visualiza |
| vue-greenborn-pwa | 0.2.1 | sí | Tienda instalable, activable por el comerciante (ver 3.16) | Manifest e íconos solo en compilación; por defecto cachea todo `/api/`; sin ayuda para iOS ni baja del service worker; push aparte |
| vue-greenborn-notificaciones | 0.1.0 | sí | Suscripción push | No genera el service worker |
| vue-greenborn-perfil | 0.1.0 | sí | Mi cuenta (opcional) | Formulario por esquema |
| vue-greenborn-locales-mapa (+ map-viewer 1.3.1, map-selector 1.1.1) | 0.1.0 | sí | Sucursales, ubicación de entrega | Leaflet |
| common-css | 0.1.1 | sí | Alternativa a Bootstrap | Se pidió Bootstrap 5: no hace falta |

### 1.3 Descartados

- angular-*: el front es Vue.
- controles-juego, modelos-*, accesorios/constructor-personaje, mapa-voxel(-back), sombras-horneadas, transito, motor-multijugador: juegos.
- flujos (back y front), node-editor, canvas-recorder, fuentes, ocr: fuera de alcance.
- recursos, web-desktop-session, remote-terminal: infraestructura.
- webcam-viewer, file-explorer, directory-picker: sin necesidad clara.
- facebook-publisher: solo como difusión de productos, fase futura.
- reporte-contextual: específico del SGI.

### 1.4 Huecos (ningún paquete lo cubre)

- Catálogo de dominio: variantes (talle, color), stock, listas de precios, ofertas, actualización masiva, importación CSV/Excel.
- Carrito (persistente y de invitado), checkout, pedidos y sus estados.
- Creación de preferencias de Checkout Pro o Bricks de Mercado Pago, conciliación y devoluciones.
- Datos de facturación (condición IVA, DNI/CUIT, domicilio) y facturación electrónica ARCA/AFIP.
- Envíos y costos, cupones, email transaccional SMTP.
- Configuración white-label (marca, tema, módulos activos), SEO, registro por contraseña y recuperación.

### 1.5 Riesgos verificados en el código (afectan a SQLite)

1. `express-greenborn-mercado-pago`:
   - El webhook usa SQL exclusivo de MySQL (`ON DUPLICATE KEY UPDATE`, `NOW()` en `src/webhook/webhookController.js`), así que **falla en SQLite**.
   - No tiene creación de preferencias de checkout web, solo QR presencial.
   - No verifica `X-Signature`.
   - Sus migraciones traen tablas y columnas ajenas (`caja`, `local_comercio`).
   - Conviene extender el paquete de forma genérica (regla del monorepo).
2. `express-greenborn-sso-back`: la validación por defecto de tokens locales usa `NOW()` (`src/service.js`, `defaultFindLocalUserByToken`). En SQLite la consulta falla, el `catch` lo oculta y cae al campo legacy `access_token`, por lo que **el login local no validaría la sesión**. Se evita inyectando `findLocalUserByToken` o corrigiendo el paquete. No se ejecutó; surge de leer el código.

### 1.6 Para decidir en el plan

- `imagenes` (back y front) y `bar-chart` no están en npm: usar `file:../paquete` o publicarlos (requiere aprobación).
- Paquetes nuevos sugeridos (no existen): `express-greenborn-tienda` y `vue-greenborn-tienda` (catálogo, carrito, pedidos, checkout) y, a futuro, facturación ARCA.
- Si se modifica un paquete existente: subir versión, publicar y preguntar antes de actualizar consumidores.

## 2. Sondeo de tiendas relevadas

Relevamiento de tiendas (lectura web, 24/12/2026). Son 82 entradas: 79 investigadas y 3 marcadas inactivas (no investigadas). No se compró, no se registró y no se enviaron formularios.

Claves: TN = Tiendanube. "~" = plataforma inferida. n/d = no identificada. Pagos: MP (Mercado Pago), TR (transferencia), TC (tarjetas), EF (efectivo), Q (cuotas), BK (promos bancarias), BI (billeteras/débito). Car = carrito; CO = indicios de checkout online (no se recorrió); Cta = cuentas. "-" = no visto, no que no exista. Fact: señales fiscales (AFIP = QR/data fiscal; s/imp = precio sin impuestos). Env: D (domicilio), R (retiro), G (gratis desde cierto monto o en productos).

### 2.1 Por sitio
| Sitio | Plataforma | Pagos | Car | CO | Cta | Fact | Env | Estado |
|---|---|---|---|---|---|---|---|---|
|47street|VTEX~|TR,TC,Q,BK|-|-|-|-|G|activo|
|aidasports|TN|TR,Q,BK|S|S|S|s/imp|D|activo|
|alfajores1823|WordPress (Woo~)|-|S|-|-|-|D,G|activo|
|alot|propia (ASP)~|-|-|-|-|-|-|activo|
|amarantacarteras|TN~|TR,TC,Q|S|S|S|-|D,G|activo|
|amarillagas|app/API|-|-|-|-|-|-|API 404, raíz sin contenido|
|arbolitokids|n/d|MP,Q|S|S|S (mayoristas)|AFIP|D,R|activo|
|arcoiris|TN~|MP,TR,TC,EF,Q|S|S|S|-|D,G|activo|
|arredo|n/d|Q|-|-|-|-|D|activo|
|belhome|TN~|Q|S|S|S|s/imp|D,G|activo|
|biennuestro|TN~|Q|S|S|S|-|D,G|activo|
|blu|streto.io|-|-|-|-|-|-|activo|
|bringeri|n/d|Q,BK|-|-|S|-|D,R|activo|
|bulonfer|n/d|TR,EF,Q|S|-|S|s/imp|D,R,G|activo|
|campingcbntandil|informativa|-|-|-|-|-|-|solo tarifas|
|canela|TN~|TR,Q|S|S|-|-|D,R,G|activo|
|carrefour|VTEX~|BK|S|S|S|-|D,R,G|activo|
|chasqui|app JS|-|-|-|-|-|-|sin contenido legible|
|chepapa|carta de restaurante|EF,TC,BI (local)|-|-|-|-|-|sin tienda|
|colorshop|VTEX~|-|S|-|-|-|R|activo|
|compragamer|propia (app JS)|-|-|-|-|-|-|sin contenido legible|
|coopobrera|n/d|-|-|-|-|-|D|activo|
|dagliocueros|TN~|TR,Q|S|S|-|s/imp|D,G|activo|
|dashdeportes|VTEX~|Q|S|S|S|-|D,R,G|activo|
|deliving|TN~|EF,Q|S|S|S|-|D,G|activo|
|dgm_insumos|Creadores de Sitios|-|S|-|S|s/imp|D,G|activo|
|distribuidoraeva|Rubicom|MP,TC,EF,BI|S|S|S|s/imp|D|activo|
|distribuidoramodelo|TN|TC,EF,Q|S|S|S|-|D,G|activo|
|donrosendo|n/d (parecido a DGM)|MP,TR|S|S|S|-|D,G|activo|
|elgatoneftali|TN~|TC,EF,Q|S|S|S|-|D,G|activo|
|elteam|TN|TC,Q|S|S|S|s/imp|D,G|activo|
|emetelas|propia|MP,TR,TC,EF|S|S|S|-|D|activo (tienda en emetelas.com.ar)|
|estanciaschiripa|Woo~|Q|S|S|S|AFIP|D|activo|
|farmaciassiempre|n/d|Q,BK|-|-|S|-|D,R|activo|
|figlio (masdelivery)|SaaS de pedidos|-|S|S|-|-|-|casi sin contenido|
|fuerteimpacto|Empretienda|-|-|-|-|-|-|tienda desactivada|
|garagedeco|TN~|TR,EF,Q|S|S|-|-|D,G|activo|
|golopolis|propia (GoalEyes)|contra entrega (POSNET)|-|-|S|-|D,G|activo|
|gpsfarma|n/d|-|-|-|-|-|-|no accesible (503)|
|grimoldi|n/d|MP,TC,BI,Q,BK|S|S|S|AFIP|D,R,G|activo|
|ixasport|n/d|Q|S|-|-|-|G|activo|
|juanitalaguna2|TN|TR,Q|S|S|-|s/imp|D,G|activo|
|justforme|n/d|-|-|-|-|-|-|con contraseña (en renovación)|
|kevingston|-|||||||inactivo|
|kosiuko|Magento~|Q|S|-|S|AFIP|D,G|activo|
|kulture|TN~|Q|S|S|S|s/imp|D,G|activo|
|ladystork|iPN|TC,Q|S|-|S|AFIP,s/imp|D,G|activo|
|laestacion|Woo~|-|S|-|S|-|D|activo|
|lafattoria|institucional|-|-|-|-|-|-|sin tienda visible|
|lang|qloud.ar|MP|S|-|S|AFIP|D,G|activo|
|legacy|VTEX~|TC,Q|-|-|-|-|D,G|activo|
|libreriatandil|n/d|-|S|-|S|link fiscal|D|activo|
|link_computacion|Empretienda|TC,Q|S|-|S|-|D,R|activo|
|macowens|Magento~|Q,BK|S|S|S|-|D,R,G|activo|
|malibutandil|TN|TR,TC,EF,Q|S|S|S|-|D,G|activo|
|mareajeans|TN~|-|S|S|S|-|D,G|activo|
|masfarmacias|n/d|-|S|-|S|-|D|activo|
|matelec|Adhoc/Odoo (por dominio)|-|-|-|-|-|-|no accesible (503)|
|mercadonatural|TN~|TC,EF|S|S|S|-|D,R,G|activo|
|mestiza|TN~|Q|S|S|S|-|D,G|activo|
|monarca|app propia|-|-|-|-|-|-|casi sin contenido|
|naldo|VTEX~|-|S|S|S|-|-|activo (la URL dada no lista productos)|
|narrowjeans|TN~|TR,Q|S|S|S|-|G|activo|
|naturaldietetica|TN|EF,TC,BI|S|S|S|AFIP|D,R,G|activo|
|opensports|Magento~|BK|S|S|S|-|-|activo|
|opticacristal|n/d|MP,Q|-|S|-|-|-|activo|
|otero|n/d|MP,TC,Q,BK|S|S|S|AFIP,s/imp|D,R|activo|
|pchome|app propia|MP|-|-|S|-|D,R|activo (listado con texto de plantilla)|
|pluscolor|TN|TC,EF|S|S|S|-|D,G|activo|
|runstore|-|||||||inactivo|
|sampietro|VTEX|TC,Q, tarjeta propia|-|-|S|-|R|activo|
|simplicity|VTEX|Q,BK|S|-|S|-|D,R,G|activo|
|skoops|TN~|Q|S|S|S|-|D,G|activo|
|sohodenim|-|||||||inactivo|
|sumahogar|PrestaShop~|TR,Q|S|-|S|-|D,G|activo|
|tatashome|TN~|TR,Q|S|S|S|s/imp|D,G|activo|
|textilsubte|TN~|TR,Q|S|S|S|s/imp|D|activo|
|tripstore|Magento~|BK|S|-|S|-|-|activo|
|universogastronomico|TN~|TC,EF,Q|S|S|S|s/imp|D,G|activo|
|vea|n/d (VTEX?)|BI,Q,BK|-|-|-|-|D,R|activo|
|veromar|propia~|-|-|-|S|-|D,G|activo|
|yep|marketplace|fuera del sitio|S|-|S|-|-|activo|

### 2.2 Conteos (sobre 79; mínimos, "visto en la página leída")
- Funciones: carrito 54, checkout 39, cuentas 52, envío a domicilio 55, envío gratis 41, retiro 18, precio sin impuestos 14, QR AFIP 8.
- Pagos: cuotas 42, tarjetas 20, transferencia 16 (casi siempre con descuento), efectivo 14, promos bancarias 12, Mercado Pago explícito 10, billeteras 5, contra entrega 1. MP subestimado (las home rara vez lo nombran).
- Plataformas: Tiendanube 25 (32 %, mayormente inferida), VTEX 8, Magento~ 4, WordPress/Woo~ 3, Empretienda 2. SaaS o agencias sueltas (streto.io, iPN, qloud, Rubicom, Creadores de Sitios, masdelivery), PrestaShop~ 1, Adhoc 1, resto propio o n/d.
- Estado: 3 inactivos. 5 no operables: amarillagas, gpsfarma, matelec, fuerteimpacto, justforme. 4 sin contenido legible: chasqui, compragamer, figlio, monarca. 3 sin tienda: camping, chepapa, lafattoria.

### 2.3 Funcionalidades para la tienda genérica
Base (recurrentes):
- Catálogo: categorías y subcategorías, marcas, buscador, destacados, ofertas, más vendidos, "últimas unidades".
- Variantes: talle, color, medida, litros/kg, aroma. Stock y SKU por combinación (en varias tiendas cada color es un producto separado).
- Precios: lista y tachado, precio por medio de pago (transferencia/efectivo), cuotas, precio sin impuestos nacionales.
- Promociones: porcentaje, cupones, descuento por cantidad, envío gratis por monto, banners, promos por día o banco.
- Stock: "sin stock", límite al agregar al carrito, mínimo de compra.
- Carrito: mini-carrito, cupón, cotización de envío por código postal.
- Entrega: domicilio, retiro en local o sucursal, "a convenir", zonas locales con tarifa propia.
- Cliente: registro y login, mis pedidos, direcciones, favoritos.
- Contacto: WhatsApp, redes, newsletter.
- Legales: botón de arrepentimiento, cambios y devoluciones, términos, privacidad, data fiscal, aviso de cookies.
- SEO y marca: datos estructurados schema.org, temas, logo y banners configurables.

Opcionales o de nicho:
- Precios y cuentas mayoristas, precios exclusivos para socios, referidos, puntos o club, tarjeta propia, gift cards.
- Wishlist o comparador, tabla de talles, "shop the look", preventa.
- Multi-sucursal con selector, multitienda o marketplace.
- Venta por metro (telas), cantidad mínima por oferta, combos y 3x2.
- Recetas por WhatsApp (farmacia), pedidos de impresión con subida de PDF (librería), servicio "llave en mano" (muebles).
- Pedidos gastronómicos, reservas y tarifas (camping), login con Google, seguimiento de envíos.

### 2.4 Anomalías relevantes
- Catálogo por API: compragamer (/espacios/subcategorias) devuelve JSON de 33 registros con imágenes por dispositivo, no productos. La API de amarillagas da 404.
- Sin venta online completa: yep solo deriva el contacto a cada comercio y no cobra. Camping, chepapa y lafattoria son informativos; en mestiza algunos productos se consultan por WhatsApp.
- Precios "$0" y mínimos "$0" en muchas tiendas TN: probablemente efecto de plantillas JS al extraer texto, no error real.
- Posible exposición de credencial: la lectura de estanciaschiripa.com.ar informó un bloque de depuración de Meta Conversions API con un access token visible en el HTML. No verificado ni copiado. Evitarlo en el diseño y, si hay relación con ese comercio, avisarle.
- Contenido descuidado: texto de borrador de IA en una descripción de mareajeans, textos "Título del beneficio" en colorshop, horarios de retiro contradictorios en naturaldietetica.

Implicancia para el diseño: precio por medio de pago, cuotas, envío por código postal con retiro, variantes con stock y modo "pedido por WhatsApp o sin pago online" conviene que sean configurables desde el inicio.

### 2.5 Limitaciones
- Se leyó casi siempre solo la home (más algunas páginas puntuales), convertida a texto y resumida por un modelo chico, que puede omitir o inferir. Varias páginas truncadas.
- No se recorrió ningún checkout. No se vio en ningún sitio el formulario de datos de facturación (DNI/CUIT, condición IVA, tipo de comprobante): definirlo aparte.
- No se vieron paneles de administración, salvo la mención del panel de comercios en yep.
- En apps JS y sitios con poco texto, el lector repitió la consulta como si fuera contenido; esos casos figuran como sin contenido.
- No se usó navegador con JavaScript.

## 3. Plan general de implementación

Base: secciones 1 y 2 de este documento, `AGENTS.md`, `PAQUETES.md`, los README y el código de los paquetes citados, y la documentación pública de Mercado Pago (MP) consultada el 24/12/2026.

## 3.0 Hallazgos que condicionan el diseño

**Comprobado con SQLite en memoria**, sin tocar archivos:

| # | Hallazgo | Consecuencia |
|---|---|---|
| H1 | `sso-back`: el login local emite el token, pero `findLocalUserByToken` devuelve `null` porque `NOW()` no existe en SQLite. El `catch (_)` lo oculta. | El riesgo 2 de la sección 1.5 queda **confirmado**. El login local no sirve en SQLite sin arreglo. |
| H2 | `mercado-pago`: el webhook responde 500 (`near "DUPLICATE": syntax error`). | El riesgo 1 queda **confirmado**. |
| H3 | `mercado-pago`: `extractPaymentInfo` devuelve `payment_status: ''` si el aviso no trae estado, como en `{type:'payment', action, data:{id}}`. `payment.created` y `payment.updated` del mismo pago dan la misma clave única `(id, '')`. | **Nuevo.** El segundo aviso se descarta como duplicado y puede perderse una aprobación. También puede afectar a `mercado_pago_iot` en MySQL. No se comprobó en ese proyecto. |

**Surge de leer el código o la documentación:**

| # | Hallazgo | Consecuencia |
|---|---|---|
| H4 | El webhook actual responde 200 y luego ejecuta `onNewWebhook`. Si este falla, solo queda un log. | Hace falta una bandeja persistente con reintentos. |
| H5 | MP documenta dos variantes de Checkout Pro: **Orders API** (`POST /v1/orders`) y **Preferences API** (`POST /checkout/preferences`). La vista general actual enlaza a Orders. No se vio aviso de baja de Preferences. | Se propone Orders (P6). |
| H6 | Orders exige `X-Idempotency-Key` y devuelve `checkout_url`. La suma de `items` debe igualar `total_amount`. | Encaja con descuentos y envío si se manda un único ítem por el total. |
| H7 | MP espera 200/201 hasta 22 s y reintenta cada 15 min, con intervalos mayores después del tercer intento. | Guardar, responder y procesar aparte. |
| H8 | `sso-back` no trae registro con contraseña, verificación de email, recuperación ni tablas RBAC. Vincula cuentas SSO **por email**. | La tienda aporta esas piezas y debe evitar la toma de cuentas (3.8.1). |
| H9 | El monorepo **sí tiene tests**: `node --test` con supertest y SQLite en memoria (`crud`, `sso-back`, `imagenes`), y vitest en `vue-greenborn-flujos`. El "Pendiente de definir" es del proyecto padre. | Se adopta ese patrón. |
| H10 | `mercado-pago`, `crud` e `imagenes` no tienen workflow de publicación. `sso-back` sí. `imagenes` nunca se publicó. | Tareas previas a publicar. |
| H11 | La memoria del proyecto (12/12/2026) dice "usar `file:` y no publicar"; `AGENTS.md` dice publicar siempre. | Contradicción a resolver (P9). |

**Sin confirmar, a cerrar en la fase 0:** el armado exacto de la cadena firmada de `x-signature`. Las páginas leídas no lo describen y remiten al SDK oficial.

---

## 3.1 Alcance

### Incluido en v1
- **Catálogo:** productos, variantes por atributos (talle, color, medida), categorías en árbol, marcas, imágenes, destacados, ofertas, búsqueda sin tildes, filtros y orden.
- **Stock:** físico y reservado por variante, movimientos auditados, venta sin stock opcional por producto.
- **Precios:** listas, precio tachado, promociones por porcentaje, monto o cantidad, cupones, ajuste por medio de pago, precio sin impuestos nacionales, actualización masiva con vista previa e importación CSV.
- **Compra:** carrito de invitado y de usuario, checkout, datos de facturación, envío por código postal, retiro o "a convenir".
- **Pago:** Mercado Pago, transferencia, efectivo al retirar o contra entrega, y pedido por WhatsApp sin pago online.
- **Cliente:** cuenta, pedidos, domicilios, perfiles de facturación.
- **Administración:** catálogo, precios, promociones, pedidos, clientes, envíos, contenidos, configuración y tablero básico.
- **Marca blanca:** marca, tema, textos, módulos activos, páginas legales, botón de arrepentimiento, SEO básico.
- **PWA (ver 3.16):** el comerciante la activa o desactiva; al comprador se le ofrece instalarla; manifest e íconos según la marca; aviso de actualización, pantalla sin conexión y push opcional.

### Fuera de v1 (candidatos a v2)
| Tema | Preparación que deja v1 |
|---|---|
| Factura electrónica ARCA (CAE, notas de crédito, PDF) | Datos fiscales congelados en el pedido y alícuota por línea |
| Correos (Andreani, OCA, Correo Argentino), etiquetas, seguimiento automático | Interfaz de cotizador y campo de seguimiento manual |
| Multitienda, marketplace, stock por sucursal | Ninguna columna especulativa; una base por tienda |
| Excel, favoritos, puntos, gift cards, combos, venta por metro | Módulos con puntos de extensión |
| Tarjeta dentro del sitio (Bricks) | Interfaz de proveedor de pago |
| Varios procesos o servidores | Ver riesgo R3 |

No se guardarán datos de tarjeta en ninguna versión.

---

## 3.2 Arquitectura de paquetes

### Paquetes nuevos

**`@greenborn/express-greenborn-tienda`** (`express-greenborn-tienda/`, ESM, Node >= 20.9)

```
src/
  index.js              crearTienda, ErrorTienda, TIENDA_MIGRATIONS_DIR
  config/               esquema.js, validar.js, editable.js
  dominio/              dinero.js, precios.js, promociones.js, estados.js,
                        fiscal.js, envios.js          (funciones puras, sin knex)
  servicios/            catalogo, stock, precios, carrito, checkout, pedidos, pagos,
                        clientes, facturacion, envios, contenidos, configuracion,
                        importacion, notificaciones, auditoria
  pagos/                proveedorMercadoPago.js, proveedorManual.js
  rutas/                publicas.js, cliente.js, admin/*.js, webhooks.js
  estatico/             generador de HTML estático, sitemap y robots (3.20 y 3.21)
  middlewares/          validar.js, limite.js, idempotencia.js, errores.js
  tareas/               expirarPedidos.js, procesarBandeja.js, purgar.js
  permisos.js
migrations/
test/
```

**`@greenborn/vue-greenborn-tienda`** (`vue-greenborn-tienda/`), con tres entradas para no cargar el panel en la tienda pública:
- `.`: configuración, cliente HTTP, stores y utilidades.
- `./tienda`: vistas y componentes del cliente.
- `./admin`: panel.
- `./style.css`.

**`tienda-demo/`** (`backend/` y `frontend/`): demo y plantilla de arranque. No se publica, igual que `crud-demo/`. Front en 5175 con proxy al back en 4310.

**Por qué dos paquetes:** carrito, precios, stock, pedidos y pagos comparten transacciones. Separarlos crearía dependencias cruzadas y versiones que coordinar. ARCA sí irá en un paquete aparte, porque sirve fuera de una tienda.

### Paquetes existentes a modificar

| Paquete | Versión | Cambio |
|---|---|---|
| `express-greenborn-sso-back` | 1.17.0 → 1.17.1 | En SQLite, comparar el vencimiento con `new Date()`, que es como el paquete lo guarda. **Conservar `NOW()` en los demás motores** para no alterar zonas horarias de los 8 consumidores. Registrar el error del `catch`. Test con SQLite real. |
| `express-greenborn-mercado-pago` | 1.0.1 → 1.1.0 | Todo aditivo, ver abajo. |
| `express-greenborn-imagenes` | sin cambios previstos | Workflow y primera publicación, si se aprueba. |
| `vue-greenborn-pwa` | 0.2.1 → 0.3.0 | Todo aditivo (3.16): generación de íconos usable desde Node, baja del service worker, detección de iOS. Tiene consumidores: preguntar antes de actualizarlos. |
| `express-greenborn-crud`, `vue-greenborn-crud` | sin cambios previstos | Se usan solo en ABM simples. |

**Agregados a `mercado-pago` 1.1.0:**
1. `client.crearOrden(datos, claveIdempotencia)`, `cancelarOrden(id, clave)` y `reembolsarOrden(id, datos, clave)`. `getOrder` ya existe.
2. `verificarFirma({ xSignature, xRequestId, dataId, secreto, toleranciaMs })`, con comparación en tiempo constante.
3. `crearReceptorNotificaciones({ knex, secreto, procesar, logger })`: guarda en `mp_notificaciones`, responde 200 y procesa con reintentos.
4. Migración en directorio aparte (`migrations/notificaciones/`) y su constante exportada. No arrastra `caja` ni `local_comercio`. Hoy `files` tampoco publica `migrations`: hay que agregarlo.
5. Webhook anterior: consulta portable en SQLite. El comportamiento de H3 no se cambia sin acordarlo, porque tiene un consumidor.

### Reutilización

| Necesidad | Paquete | Uso |
|---|---|---|
| Sesión y permisos | `sso-back` / `vue-greenborn-sso-front` | Obligatorio |
| ABM de marcas, categorías, cupones, zonas, medios de pago, páginas | `crud` (back y front) | Los hooks invalidan caché y auditan |
| Fotos | `imagenes` (back y front) | Inyectado |
| Búsqueda | `greenborn-busqueda-memoria` | Se reconstruye al cambiar el catálogo |
| Caché | `greenborn-memory-cache` | Catálogo y configuración pública |
| Todas las listas tabulares del panel (incluidas pedidos, clientes, stock, precios, promociones, solicitudes, auditoría, importación, variantes e historial), edición de precios en línea | `vue-table-editor`, directo o vía `CrudModulo` | Panel; prohibido `<table>` a mano (3.7) |
| Modales y avisos | `vue-greenborn-modal-manager` | Siempre `texto_plano: true` con datos de usuarios |
| Importes y CUIT | `money-input`, `cuit-input` | Formularios |
| Textos | `markdown-viewer` | Ya sanitiza con DOMPurify |
| Menú, árbol, tablero | `vue-side-menu`, `tree-view`, `dashboard-cards`, `line-chart` | Panel |
| Registro de eventos en el SGI | `sgi-eventos` 0.1.0, sin modificarlo | Incluido en la demo; en cada tienda se activa con sus variables. Cliente inyectado en el adaptador `crearAvisosSgi` (3.15) |
| App instalable | `vue-greenborn-pwa` 0.3.0 | Service worker, registro, instalación e íconos (3.16) |
| Actualización de versión | `useAutoUpdatePwa` de `vue-greenborn-sso-front` | Sin recarga automática |
| Push (opcional) | `express-greenborn-notificaciones`, `vue-greenborn-notificaciones` | Apagado por defecto (3.16) |
| Opcionales por inyección | `google` (Gmail), `telegram`, `locales` | Adaptadores en la demo |

Productos, precios, stock y pedidos **no** usan el CRUD genérico: requieren varias tablas y sus hooks no corren dentro de una transacción. Esto se refiere al CRUD del back; en el front, sus listas igualmente usan `vue-table-editor` (directo, o vía `CrudModulo` cuando corresponda).

### Consumo
- **Desarrollo:** `file:../paquete` en `devDependencies` y semver en `peerDependencies`. La demo usa `file:../../paquete`.
- `dist/` está ignorado en varios paquetes: compilar antes de consumirlos.
- En Vite, `resolve.dedupe: ['vue', 'vue-router', 'pinia']` para evitar copias dobles.
- **Publicación:** primero los paquetes modificados, luego `tienda` back y front. Ningún `package.json` publicado puede depender de un `file:`.

### Regla de uso de paquetes propios

Se aplica a toda la implementación (back, front, demo y paquetes nuevos). Fuente: sección "Priorizar los paquetes propios" de `AGENTS.md`, y las filas de `PAQUETES.md`. Orden obligatorio:

1. **Usar un paquete propio existente.** Buscar primero en la tabla de necesidades de `AGENTS.md` y en `PAQUETES.md`, y leer su README (alcance y limitaciones) antes de integrarlo.
2. **Si cubre en parte, extenderlo** de forma genérica y retrocompatible en este monorepo, subiendo su versión (`package.json`) y publicándolo según las reglas de `AGENTS.md`. No copiar ni vendorizar su código, ni parchear `node_modules`.
3. **Si no existe y la necesidad es reutilizable**, crear un paquete nuevo `@greenborn/<nombre>` con README, sumarlo a `PAQUETES.md` y a la tabla de `AGENTS.md`.
4. **Terceros o código ad hoc solo si los pasos anteriores no corresponden.** Informar al usuario el motivo antes de integrarlos.

Aplicación en este plan: los huecos de la sección 1.4 (catálogo con variantes, carrito, checkout, pedidos, pagos MP, facturación) son dominio de la tienda, no de un paquete genérico. Se implementan en `express-greenborn-tienda` y `vue-greenborn-tienda`, que son paquetes propios nuevos (paso 3). Las piezas genéricas que aparezcan durante la implementación (por ejemplo, un ajuste en `sso-back` o `mercado-pago`) se resuelven con el paso 2, no con código local.

---

## 3.3 Esquema de datos

**Convenciones**
- Prefijo `tienda_`.
- Dinero en **centavos enteros** (`_cent`). Porcentajes en puntos básicos (`_bp`; 21 % = 2100).
- Fechas en texto ISO-8601 UTC generado en JavaScript, sin `NOW()`.
- Toda tabla editable lleva `creado_en` y `actualizado_en` (omitidos abajo).
- `usuario_id` va indexado y **sin clave foránea**, porque la tabla de usuarios es configurable.
- El anfitrión activa en cada conexión `foreign_keys = ON`, `journal_mode = WAL` y `busy_timeout = 5000`. `crearTienda` verifica `foreign_keys` y falla si está apagado.

### Migraciones
| Archivo | Contenido |
|---|---|
| `20270101000001_tienda_rbac.js` | `roles`, `permisos`, `usuarios_roles`, `roles_permisos` si no existen, más roles y permisos base |
| `20270101000002_tienda_catalogo.js` | Marcas, categorías, productos, atributos, variantes, imágenes, stock |
| `20270101000003_tienda_precios.js` | Listas, precios, promociones, cupones |
| `20270101000004_tienda_clientes.js` | Clientes, domicilios, perfiles de facturación, tokens de cuenta |
| `20270101000005_tienda_carritos.js` | Carritos e ítems |
| `20270101000006_tienda_envios_medios.js` | Métodos, zonas, medios de pago |
| `20270101000007_tienda_pedidos.js` | Pedidos y tablas asociadas |
| `20270101000008_tienda_sistema.js` | Configuración, páginas, banners, idempotencia, auditoría, avisos |

Los directorios de SSO, notificaciones de MP y tienda se suman a la lista de Knex del proyecto. El `down` no borra datos salvo variable de confirmación, como hace `sso-back`.

### Catálogo
| Tabla | Columnas | Claves e índices |
|---|---|---|
| `tienda_marcas` | id, nombre, slug, imagen_id, activa | UNIQUE slug |
| `tienda_categorias` | id, padre_id, nombre, slug, descripcion, imagen_id, orden, activa | FK padre_id RESTRICT; UNIQUE slug; (padre_id, orden). Impedir ciclos |
| `tienda_productos` | id, nombre, slug, descripcion_md, marca_id, categoria_principal_id, estado (`borrador`, `publicado`, `archivado`), modo_venta (`online`, `consulta`), destacado, controla_stock, permite_sin_stock, cantidad_minima, cantidad_maxima, multiplo, iva_bp, otros_impuestos_bp, peso_g, alto_mm, ancho_mm, largo_mm, seo_titulo, seo_descripcion, publicado_en | UNIQUE slug; (estado, destacado); marca_id |
| `tienda_producto_categorias` | producto_id, categoria_id | PK compuesta; índice categoria_id |
| `tienda_atributos` | id, nombre, codigo, tipo (`texto`, `color`), orden | UNIQUE codigo |
| `tienda_atributo_valores` | id, atributo_id, valor, color_hex, orden | UNIQUE (atributo_id, valor) |
| `tienda_producto_atributos` | producto_id, atributo_id, orden | PK compuesta |
| `tienda_variantes` | id, producto_id, sku, codigo_barras, clave_combinacion, es_predeterminada, activa, stock_fisico, stock_reservado, stock_minimo, peso_g | UNIQUE sku; UNIQUE (producto_id, clave_combinacion); CHECK reservado >= 0 |
| `tienda_variante_valores` | variante_id, atributo_id, valor_id | PK (variante_id, atributo_id) |
| `tienda_producto_imagenes` | id, producto_id, variante_id, imagen_id, alt, orden | (producto_id, orden) |
| `tienda_stock_movimientos` | id, variante_id, tipo (`ajuste`, `importacion`, `reserva`, `liberacion`, `venta`, `devolucion`), cantidad, fisico_resultante, reservado_resultante, pedido_id, usuario_id, motivo, creado_en | (variante_id, creado_en); pedido_id |

- **Todo producto tiene al menos una variante.** Uno simple usa la predeterminada, con `clave_combinacion = ''`. Así precio, stock y carrito siguen un solo camino.
- `clave_combinacion` son los pares `atributo:valor` ordenados.

### Precios
| Tabla | Columnas | Claves e índices |
|---|---|---|
| `tienda_listas_precios` | id, codigo, nombre, es_predeterminada, activa | UNIQUE codigo; índice único parcial: una sola predeterminada |
| `tienda_precios` | id, lista_id, variante_id, precio_cent, precio_tachado_cent | UNIQUE (lista_id, variante_id); CHECK precio >= 0 |
| `tienda_precios_historial` | id, lista_id, variante_id, anterior_cent, nuevo_cent, origen, lote_id, usuario_id, creado_en | (variante_id, creado_en); lote_id |
| `tienda_promociones` | id, nombre, tipo (`porcentaje`, `monto`, `cantidad`), valor, cantidad_minima, prioridad, desde, hasta, activa | (activa, desde, hasta) |
| `tienda_promocion_alcances` | id, promocion_id, tipo (`todo`, `producto`, `categoria`, `marca`), referencia_id | promocion_id |
| `tienda_cupones` | id, codigo, tipo (`porcentaje`, `monto`, `envio_gratis`), valor, minimo_cent, tope_cent, usos_maximos, usos_por_cliente, usos, desde, hasta, activo | UNIQUE codigo normalizado; CHECK usos >= 0 |
| `tienda_cupon_usos` | id, cupon_id, pedido_id, usuario_id, email_normalizado, estado (`reservado`, `usado`, `liberado`) | UNIQUE (cupon_id, pedido_id) |

### Clientes y carrito
| Tabla | Columnas | Claves e índices |
|---|---|---|
| `tienda_clientes` | id, usuario_id, nombre, apellido, telefono, lista_precio_id, email_verificado_en, acepta_novedades_en, notas_internas, anonimizado_en | UNIQUE usuario_id |
| `tienda_domicilios` | id, cliente_id, alias, destinatario, telefono, calle, numero, piso, depto, codigo_postal, localidad, provincia, referencias, predeterminado | cliente_id |
| `tienda_perfiles_facturacion` | id, cliente_id, alias, tipo_persona, razon_social, tipo_documento (`DNI`, `CUIT`, `CUIL`), numero_documento, condicion_iva, domicilio_fiscal, codigo_postal, localidad, provincia, email, predeterminado | cliente_id |
| `tienda_tokens_cuenta` | id, usuario_id, tipo (`verificar`, `recuperar`), token_hash, vence_en, usado_en | UNIQUE token_hash |
| `tienda_carritos` | id, token_hash, usuario_id, estado (`activo`, `convertido`, `abandonado`), cupon_codigo, codigo_postal, version, vence_en | UNIQUE token_hash; UNIQUE parcial usuario_id si está activo |
| `tienda_carrito_items` | id, carrito_id, variante_id, cantidad, precio_visto_cent | UNIQUE (carrito_id, variante_id); CHECK cantidad > 0 |

`precio_visto_cent` solo sirve para avisar que un precio cambió; nunca se cobra.

### Envíos y medios de pago
| Tabla | Columnas |
|---|---|
| `tienda_envio_metodos` | id, codigo UNIQUE, nombre, tipo (`zona`, `retiro`, `convenir`), direccion_retiro, instrucciones, orden, activo |
| `tienda_envio_zonas` | id, metodo_id, nombre, costo_cent, gratis_desde_cent, peso_maximo_g, plazo_texto, orden, activa |
| `tienda_envio_zona_cp` | id, zona_id, cp_desde, cp_hasta; índice (cp_desde, cp_hasta) |
| `tienda_medios_pago` | id, codigo UNIQUE, proveedor (`mercado_pago`, `manual`, `whatsapp`), nombre, instrucciones_md, ajuste_bp, texto_cuotas, horas_reserva, minimo_cent, maximo_cent, orden, activo |

El código postal se normaliza a cuatro dígitos (se acepta `B7000ABC`). Si varias zonas coinciden, gana el menor `orden`.

### Pedidos y pagos
| Tabla | Columnas | Claves e índices |
|---|---|---|
| `tienda_pedidos` | id, codigo, usuario_id, token_acceso_hash, email, nombre, apellido, telefono, estado, estado_pago, medio_pago_id, medio_pago_nombre, moneda, lista_precio_id, subtotal_cent, descuento_promos_cent, descuento_cupon_cent, ajuste_pago_cent, envio_cent, total_cent, iva_cent, sin_impuestos_cent, cupon_codigo, notas_cliente, reserva_vence_en, stock_estado (`reservado`, `consumido`, `liberado`), motivo_revision, confirmado_en, cancelado_en, version | UNIQUE codigo; (estado, creado_en); (usuario_id, creado_en); (reserva_vence_en) |
| `tienda_pedido_items` | id, pedido_id, producto_id, variante_id, sku, nombre, variante_texto, cantidad, precio_lista_cent, precio_unitario_cent, descuento_cent, ajuste_cent, total_cent, iva_bp, iva_cent, otros_impuestos_bp, promocion_nombre | pedido_id |
| `tienda_pedido_facturacion` | pedido_id, tipo_persona, razon_social, tipo_documento, numero_documento, condicion_iva, domicilio_fiscal, codigo_postal, localidad, provincia, email, estado (`pendiente`, `facturado_externo`), comprobante_numero | PK pedido_id |
| `tienda_pedido_entrega` | pedido_id, metodo_codigo, metodo_nombre, tipo, zona_nombre, destinatario, telefono, calle, numero, piso, depto, codigo_postal, localidad, provincia, referencias, seguimiento_codigo, seguimiento_url | PK pedido_id |
| `tienda_pedido_eventos` | id, pedido_id, tipo, estado_anterior, estado_nuevo, actor (`cliente`, `admin`, `sistema`, `mercado_pago`), usuario_id, visible_cliente, detalle, creado_en | (pedido_id, creado_en) |
| `tienda_pagos` | id, pedido_id, proveedor, intento, clave_idempotencia, referencia_externa, orden_externa_id, pago_externo_id, estado, estado_detalle, monto_cent, reembolsado_cent, moneda, url_pago, vence_en, comprobante_imagen_id, aprobado_en | UNIQUE clave_idempotencia; UNIQUE (proveedor, orden_externa_id); UNIQUE (pedido_id, intento) |
| `tienda_reembolsos` | id, pago_id, clave_idempotencia, externo_id, monto_cent, estado, motivo, usuario_id | UNIQUE clave_idempotencia |
| `mp_notificaciones` (paquete MP) | id, clave, tipo, accion, recurso_id, request_id, cuerpo_json, estado (`pendiente`, `procesada`, `fallida`), intentos, proximo_intento_en, ultimo_error, recibida_en, procesada_en | UNIQUE clave; (estado, proximo_intento_en) |
| `push_subscriptions` (paquete de notificaciones, solo con push) | la crea `createPushSubscriptionsMigration` en el proyecto, con su tabla de usuarios | UNIQUE endpoint |

El pedido **copia** nombres, precios, domicilio y datos fiscales. Cambios posteriores del catálogo o la cuenta no lo alteran.

### Sistema
| Tabla | Columnas |
|---|---|
| `tienda_configuracion` | clave PK, valor_json, version, actualizado_por |
| `tienda_paginas` | id, slug UNIQUE, titulo, contenido_md, tipo (`legal`, `contenido`), publicada, orden |
| `tienda_banners` | id, titulo, imagen_id, imagen_movil_id, enlace, orden, desde, hasta, activo |
| `tienda_solicitudes` | id, codigo UNIQUE, tipo (`arrepentimiento`, `contacto`), pedido_codigo, nombre, email, mensaje, estado |
| `tienda_idempotencia` | id, ambito, clave, huella, estado, http_status, respuesta_json, vence_en; UNIQUE (ambito, clave) |
| `tienda_avisos` | id, evento, destino, datos_json, estado, intentos, proximo_intento_en, ultimo_error |
| `tienda_auditoria` | id, usuario_id, accion, recurso, recurso_id, cambios_json, ip, creado_en |

---

## 3.4 Contrato de configuración

| Nivel | Dónde | Contenido |
|---|---|---|
| Secretos | `.env` | Token y secreto de MP; `SGI_EVENTOS_URL` y `SGI_EVENTOS_API_KEY`; claves VAPID si hay push. Nunca en la base ni en respuestas |
| Fija | `tienda.config.js` | Módulos, moneda, reglas, límites |
| Editable | `tienda_configuracion` | Marca, tema, contacto, textos, PWA, SEO y redes sociales (3.18). Solo claves declaradas en `config/editable.js` |

`tienda.config.js`:
```js
export default {
  marca: {
    nombre: 'Tienda Ejemplo',
    urlPublica: 'https://tienda.example',
    contacto: { email: 'ventas@tienda.example', whatsapp: '5492490000000' },
  },
  tema: { colorPrimario: '#0d6efd', colorSecundario: '#6c757d', fuente: 'system-ui', radioBorde: '0.375rem' },
  region: { moneda: 'ARS', locale: 'es-AR', zonaHoraria: 'America/Argentina/Buenos_Aires' },
  modulos: { promociones: true, cupones: true, resenas: false, paginas: true, banners: true, tablero: true, pwa: true },
  pwa: {                               // ver 3.16
    activa: false,                     // editable desde el panel; acá va el valor inicial
    ofrecerInstalacion: true,          // editable
    nombreCorto: null,                 // editable; null: se usa marca.nombre
    iconoImagenId: null,               // editable; null: se usa marca.logoImagenId
    colorFondo: '#ffffff',             // editable
    diasSinReofrecer: 30,              // fija
    push: false,                       // fija; exige VAPID en .env
  },
  venta: {
    modo: 'online',                    // 'online' | 'whatsapp' | 'catalogo'
    mostrarPrecios: 'todos',           // 'todos' | 'registrados'
    reservaMinutos: 60,
    maximoItemsCarrito: 100,
  },
  clientes: { invitado: true, registroLocal: true, ingresoGoogle: false },
  precios: { incluyenIva: true, ivaPredeterminadoBp: 2100, mostrarSinImpuestos: true },
  facturacion: { solicitar: 'siempre', exigirDocumentoDesdeCent: 0 }, // 'siempre' | 'opcional' | 'nunca'
  envios: { zona: true, retiro: true, convenir: true },
};
```

`resenas` no se implementa en v1: activar un módulo desconocido o no disponible **detiene el arranque**.

Montaje en el back:
```js
const tienda = crearTienda({
  knex: db,
  sso,
  imagenes,
  config,
  mercadoPago: { cliente: mp.client, secretoWebhook: process.env.MERCADOPAGO_WEBHOOK_SECRET },
  enviarEmail: async ({ para, asunto, texto, html }) => { /* Gmail o SMTP del proyecto */ },
  alEvento: async (evento, datos) => { /* Telegram, SGI, push */ },
  logger: console,
});

app.use(tienda.webhooks);                  // cuerpo crudo, antes de express.json()
app.use(express.json({ limit: '200kb' }));
app.use('/api/user', sso.router);
app.use('/api/tienda', tienda.router);
const estatico = tienda.estatico({ directorio, trabajo, imagenesBase: '/api/imagenes' }); // 3.20
app.use(estatico.middleware);              // solo sin nginx (demo:pwa); en producción sirve nginx
tienda.tareas.iniciar();                   // explícito, nunca al importar
estatico.iniciar();                        // pasada completa en segundo plano y escucha de cambios
```

El registro en el SGI (3.15) no agrega claves a `tienda.config.js`: se arma con `crearAvisosSgi({ sgi })`, que aporta `alEvento`, el observador del login (se monta **antes** de `sso.router`) y el aviso de arranque.

**Reglas de validación**
- Falta un dato obligatorio, hay una clave desconocida o un tipo incorrecto: `ErrorTienda` con la ruta exacta (`venta.reservaMinutos`).
- Los valores por defecto están en `config/esquema.js`, documentados y combinados de forma explícita, sin `||`.
- MP activo sin token, secreto o `urlPublica` HTTPS: no arranca.
- `registroLocal: true` sin `enviarEmail`: no arranca, porque no habría verificación ni recuperación.
- `whatsapp` sin número: no arranca.
- `modulos.pwa` (fija) decide si la tienda **ofrece** la PWA; `pwa.activa` (editable) decide si está **encendida**. Con `modulos.pwa: false` el panel no muestra la opción y las claves `pwa.*` no se pueden guardar.
- Como en las demás claves editables, lo guardado desde el panel prevalece sobre `tienda.config.js`.
- `pwa.activa` exige `urlPublica` HTTPS (o `localhost`): si no, no arranca o no se puede guardar.
- `pwa.push: true` sin las claves VAPID o sin el adaptador de notificaciones: no arranca.
- Excepción: sin `SGI_EVENTOS_URL` o `SGI_EVENTOS_API_KEY` la tienda **sí arranca**; no se envían eventos y el anfitrión lo registra una vez en el log.

`GET /api/tienda/config` entrega solo una lista cerrada de claves públicas.

---

## 3.5 API HTTP

Base `/api/tienda`. Éxito: `{ status: true, data }`. Error: `{ status: false, codigo, message, errors? }`. El formato coincide con `crud`; las rutas de `sso-back` conservan el suyo (`success`).

### Públicas
| Método y ruta | Uso |
|---|---|
| GET `/config` | Marca, tema, módulos, medios visibles |
| GET `/categorias`, `/marcas`, `/banners`, `/paginas/:slug` | Contenido |
| GET `/productos` | `q, categoria, marca, atributos, precio_min, precio_max, oferta, disponible, orden, pagina, por_pagina` (máx. 60) |
| GET `/productos/sugerencias?q=` | Autocompletado |
| GET `/productos/:slug` | Ficha con variantes |
| POST `/carrito` | Crea y devuelve el token una sola vez |
| GET `/carrito` | Carrito recalculado, con avisos |
| POST `/carrito/items`; PUT y DELETE `/carrito/items/:id` | Modificar |
| PUT y DELETE `/carrito/cupon` | Cupón |
| POST `/envios/cotizar` | Por código postal |
| POST `/checkout/cotizar` | Totales sin crear pedido |
| POST `/checkout` | Crea el pedido. Exige `Idempotency-Key` |
| GET `/pedidos/:codigo` | Invitado: exige `X-Pedido-Token` |
| POST `/pedidos/:codigo/pago` | Crear o reanudar pago |
| POST `/pedidos/:codigo/comprobante` | Comprobante de transferencia, imagen de acceso restringido |
| POST `/cuenta/registro`, `/cuenta/verificar`, `/cuenta/recuperar`, `/cuenta/restablecer` | Cuenta local |
| POST `/solicitudes` | Arrepentimiento y contacto |

El carrito de invitado viaja en `X-Carrito-Token`.

### PWA (fuera de `/api/tienda`, las monta `tienda.pwa()`)
| Método y ruta | Con PWA activa | Inactiva |
|---|---|---|
| GET `/manifest.webmanifest` | Manifest según la marca | 404 |
| GET `/sw.js` | Service worker compilado | Service worker de baja |
| GET `/pwa/icono-:tipo.png` | Ícono generado | 404 |
| GET `/offline.html` | Pantalla sin conexión | 404 |

En el panel: `POST /admin/configuracion/imagen` (logo o ícono; `tienda_configuracion.editar`) y `GET /admin/configuracion/pwa` (estado efectivo y motivo si no puede encenderse; `tienda_configuracion.ver`).

### Cliente autenticado (`sso.authMiddleware`)
| Método y ruta | Uso |
|---|---|
| POST `/mi/carrito/fusionar` | Une el carrito de invitado |
| GET y PUT `/mi/perfil` | Datos personales |
| ABM `/mi/domicilios` y `/mi/facturacion` | Datos propios |
| GET `/mi/pedidos`, `/mi/pedidos/:codigo` | Pedidos propios |
| POST `/mi/pedidos/:codigo/cancelar` | Solo si el estado lo permite |
| POST `/mi/baja` | Anonimización |

Toda consulta filtra por `usuario_id`. Lo ajeno responde 404, no 403.

### Administración (`/admin`, con `sso.requirePermission`)
| Ruta | Permisos |
|---|---|
| `/admin/productos` y `/:id/variantes`, `/:id/imagenes` | `tienda_productos.listar/ver/crear/editar/eliminar` |
| `/admin/marcas`, `/categorias`, `/atributos` | `tienda_marcas.*`, `tienda_categorias.*`, `tienda_atributos.*` |
| `/admin/stock` (GET, POST `/ajustes`) | `tienda_stock.ver`, `.ajustar` |
| `/admin/listas-precios`, `/admin/precios` | `tienda_precios.ver`, `.editar` |
| POST `/admin/precios/masivo/previsualizar`, `/aplicar`, `/lotes/:id/revertir` | `tienda_precios.masivo` |
| `/admin/promociones`, `/admin/cupones` | `tienda_promociones.*`, `tienda_cupones.*` |
| `/admin/pedidos`; POST `/:id/transicion`, `/:id/notas` | `tienda_pedidos.ver`, `.gestionar` |
| POST `/admin/pedidos/:id/confirmar-pago` | `tienda_pagos.confirmar` |
| POST `/admin/pedidos/:id/reembolsos` | `tienda_pagos.reembolsar` |
| `/admin/clientes` | `tienda_clientes.ver`, `.editar` |
| `/admin/envios`, `/admin/medios-pago` | `tienda_envios.*`, `tienda_medios_pago.*` |
| `/admin/paginas`, `/admin/banners`, `/admin/solicitudes` | `tienda_contenidos.*`, `tienda_solicitudes.*` |
| `/admin/configuracion` | `tienda_configuracion.ver`, `.editar` |
| `/admin/importaciones/productos` (previsualizar y aplicar) | `tienda_productos.importar` |
| GET `/admin/tablero`, `/admin/auditoria` | `tienda_tablero.ver`, `tienda_auditoria.ver` |

**Roles base:** `TIENDA_ADMIN` (todo), `TIENDA_CATALOGO` (catálogo, stock, precios), `TIENDA_PEDIDOS` (pedidos y clientes, sin reembolsos), `CLIENTE` (sin permisos de panel).

### No exponer
- Stock exacto (se entrega `disponible`, `ultimas_unidades` o `sin_stock`), `stock_reservado`, borradores, otras listas de precios.
- Notas internas, historial de precios, cuerpos de MP, IDs internos de usuario.
- Existencia de una cuenta en registro o recuperación: la respuesta es siempre la misma.
- Secretos, ni enmascarados.

### Idempotencia
- `POST /checkout`, pagos y reembolsos exigen `Idempotency-Key`; si falta, 400.
- Misma clave y mismo cuerpo: se devuelve la respuesta guardada. Misma clave y otro cuerpo: 409. En curso: 409 con `Retry-After`.
- La respuesta guardada **no incluye** el token de acceso en claro. Se deriva con HMAC del código del pedido y un secreto del servidor, así puede regenerarse ante un reintento.

### Webhook: `POST /api/tienda/webhooks/mercadopago`
1. Leer `data.id` y `type` de la **query**, más `x-signature` y `x-request-id`.
2. Verificar la firma. Si falla: 401 y registro sin secretos.
   - Forma conocida, **a confirmar en F0 contra el SDK oficial:** HMAC-SHA256 de `id:<data.id>;request-id:<x-request-id>;ts:<ts>;`, con `data.id` en minúsculas si es alfanumérico.
   - Ventana de `ts`: comprobar antes si los reintentos se vuelven a firmar. Una ventana corta podría rechazar reintentos válidos.
3. Guardar en `mp_notificaciones` y responder 200. Si no se puede guardar, 500 para que MP reintente.
4. Procesar aparte: **consultar `GET /v1/orders/{id}`** y usar solo esa respuesta. El cuerpo del aviso no es fuente de verdad.
5. Comprobar referencia, moneda, monto y cuenta. Aplicar en transacción. Repetir el proceso debe dar el mismo resultado.
6. Si falla, reintentar con espera creciente y marcar `fallida` tras el máximo, visible en el tablero.

---

## 3.6 Flujo de compra

### Estados
```
pendiente_pago ─pago aprobado─────────────> confirmado
pendiente_pago ─vence la reserva──────────> expirado
a_confirmar ───el comercio acepta─────────> confirmado   (WhatsApp, efectivo, a convenir)
confirmado ──> en_preparacion ──> enviado ─────────> entregado
                             └──> listo_para_retirar ─┘
pendiente_pago | a_confirmar | confirmado | en_preparacion ──> cancelado
expirado | cancelado ─llega un pago───────> en_revision ──> confirmado | cancelado
```
`estado_pago` es independiente: `pendiente`, `informado`, `aprobado`, `rechazado`, `reembolso_parcial`, `reembolsado`, `contracargo`.

Las transiciones están solo en `dominio/estados.js`. Cada una escribe un evento y usa `version` para evitar cambios simultáneos.

La **compra efectuada** que se registra en el SGI es la entrada del pedido a `confirmado` (`pedido.confirmado`), no su creación (3.15).

### Cálculo de precios (solo en el servidor)
1. Precio de la variante en la lista del cliente. Sin lista asignada, la predeterminada. **Sin precio, no se puede vender**; nunca se toma 0.
2. Mejor promoción vigente por línea. No se acumulan.
3. Cupón sobre el subtotal, con mínimo y tope.
4. Ajuste del medio de pago sobre los productos, no sobre el envío.
5. Envío según zona y monto gratis.
6. Total. Los descuentos globales se reparten entre líneas por mayor resto, para que la suma sea exacta.
7. IVA y precio sin impuestos por línea, derivados del precio final.

Redondeo único en `dinero.js`: medio centavo hacia arriba.

Si el navegador envía importes, se ignoran. Solo `total_esperado_cent` es obligatorio: si difiere del calculado, 409 `TOTAL_CAMBIO` con la nueva cotización para que el cliente la acepte.

### Checkout
1. Cotizar y validar entrada, idempotencia, cupón, medio, entrega y datos fiscales.
2. En **una transacción**:
   - Recalcular todo.
   - Reservar por variante con una actualización condicional:
     ```sql
     UPDATE tienda_variantes SET stock_reservado = stock_reservado + :n
     WHERE id = :id AND activa = 1 AND stock_fisico - stock_reservado >= :n
     ```
     Si no afecta una fila, se revierte todo y responde 409 `SIN_STOCK` con el detalle.
   - Reservar el cupón, insertar pedido y copias, registrar movimientos y evento, crear el pago en `creando` con su clave, encolar avisos y convertir el carrito.
3. **Fuera de la transacción**, crear la orden en MP con un ítem por el total, `external_reference` del intento y vencimiento igual al de la reserva.
4. Guardar `orden_externa_id` y `checkout_url`, y redirigir.
5. Si MP no responde, el pedido queda `pendiente_pago` y se reintenta con la **misma** clave.

Regla técnica: dentro de una transacción se usa siempre `trx`. SQLite trabaja con una sola conexión, y usar `db` ahí se bloquea. Nunca se hacen llamadas HTTP dentro de una transacción.

### Pago y vencimiento
- **Aprobado:** baja `stock_fisico` y `stock_reservado`, `stock_estado = consumido`, pedido `confirmado`. `stock_estado` impide descontar dos veces.
- **Rechazado:** se permite otro intento mientras dure la reserva. Antes se cancela la orden previa.
- **La vuelta del navegador nunca confirma.** La pantalla consulta el pedido y el servidor puede consultar a MP.
- **Vencimiento:** la tarea consulta MP antes de expirar. Si está pagado, confirma. Si no, cancela la orden y libera stock y cupón. Si MP no contesta, espera al ciclo siguiente.
- **Pago tardío o monto distinto:** se intenta reservar otra vez. Sin stock o con diferencia, `en_revision` y aviso al comercio. No hay reembolso automático.
- **Pagos demorados en MP** (cupones en efectivo): v1 los excluye si la API lo permite, a verificar en F0. Si no, se extiende la reserva.

### Otros modos
| Modo | Comportamiento |
|---|---|
| Transferencia | `pendiente_pago`, reserva según `horas_reserva`; el cliente adjunta comprobante (`informado`) y el admin registra el cobro con `confirmar-pago` (permiso `tienda_pagos.confirmar`); la transición manual no lleva `pendiente_pago` a `confirmado` (26/12/2026) |
| Efectivo | `a_confirmar`; se confirma y se cobra al entregar |
| WhatsApp | Se crea el pedido `a_confirmar` **antes** de abrir `wa.me` con código y resumen, sin datos fiscales en el texto |
| Catálogo | Sin carrito ni checkout: esas rutas no se montan |

Cancelar tras un pago aprobado exige decidir reembolso y reposición de stock por separado.

---

## 3.7 Frontend

### Montaje
```js
const http = crearHttpTienda({ baseUrl: '/api/tienda', sso });
const config = await cargarConfigTienda(http);
app.use(createPinia());
app.use(crearTiendaVue({ http, sso, config, base: '/' }));
router = createRouter({ history: createWebHistory(), routes: [
  ...crearRutasTienda({ config }),
  ...crearRutasAdmin({ config, base: '/admin' }),   // import dinámico
]});
```
Si falla la carga de configuración, se muestra una pantalla de error con reintento. No se inventan valores.

Para la PWA, el anfitrión pasa a `crearTiendaVue` un adaptador `pwa` con las funciones de `vue-greenborn-pwa` y `useAutoUpdatePwa`, así el paquete de tienda no depende del módulo virtual de Vite. Avisos de instalación, actualización y conexión: 3.16.

El tema se aplica con variables CSS de Bootstrap (`--bs-primary`, etc.). Se validan colores y contraste al guardar. Los componentes admiten `slots` para cabecera, pie, tarjeta y ficha.

### Vistas del cliente
| Ruta | Vista |
|---|---|
| `/` | `InicioVista`: banners, destacados, ofertas |
| `/productos`, `/categoria/:slug`, `/buscar` | `ListadoVista`: filtros en la URL |
| `/producto/:slug` | `ProductoVista`: galería, variantes, precio por medio, cuotas, envío |
| `/carrito` | `CarritoVista`, más `MiniCarrito` lateral |
| `/checkout` | `CheckoutVista`: contacto, entrega, facturación, pago, revisión |
| `/pedido/:codigo` | `PedidoVista`: estado, reintentar pago, comprobante |
| `/cuenta/*` | Ingreso, registro, recuperación, perfil, pedidos, domicilios, facturación |
| `/login-redirect` | Retorno del SSO |
| `/paginas/:slug`, `/arrepentimiento` | Contenidos y solicitudes |

El token del pedido va en el fragmento (`#t=...`), que no se envía al servidor ni aparece en `Referer`.

### Vistas del panel
| Ruta | Base |
|---|---|
| `/admin` | `dashboard-cards`, `line-chart`. Sin tabla propia; si muestra listas (p. ej. últimos pedidos), usa `TableEditor` |
| `/admin/productos` | Lista con `TableEditor` |
| `/admin/productos/:id` | Editor propio con pestañas Datos, Variantes, Imágenes, Precios, SEO; Variantes y Precios con `TableEditor` |
| `/admin/categorias` | `tree-view` y formulario (excepción de árbol). Si hay listado plano, `TableEditor` |
| `/admin/marcas`, `/atributos`, `/cupones`, `/envios`, `/medios-pago`, `/paginas`, `/banners` | `CrudModulo` (usa `TableEditor` por dentro) |
| `/admin/precios` | `TableEditor` con edición en línea; asistente masivo filtrar → simular → aplicar → revertir |
| `/admin/stock` | `TableEditor` (listado y ajustes) |
| `/admin/promociones` | `TableEditor` (listado) y formulario propio |
| `/admin/pedidos` | `TableEditor` (listado) |
| `/admin/pedidos/:id` | Línea de tiempo y acciones válidas propias; líneas del pedido en `TableEditor` |
| `/admin/clientes`, `/admin/clientes/:id` | Listado con `TableEditor`; domicilios y pedidos del cliente en `TableEditor` |
| `/admin/solicitudes`, `/importar`, `/auditoria` | `TableEditor` (importar: vista previa y resultado también en `TableEditor`) |
| `/admin/configuracion` | Formulario propio; si incluye una lista, `TableEditor` |

**Regla de tablas del panel:** toda vista admin con datos tabulares (listados, grillas, líneas de pedido, variantes, historial, auditoría, vista previa de importación) usa `@greenborn/vue-table-editor`, directo o a través de `CrudModulo`, que lo usa por dentro. Prohibido armar `<table>` a mano. Excepción: el árbol de categorías (`tree-view`). Verificación: un test de `src/admin/vistas/` falla si hay `<table` o si una vista con datos no importa `vue-table-editor` ni `CrudModulo`.

### Componentes
`TarjetaProducto`, `PrecioProducto`, `SelectorVariante`, `SelectorCantidad`, `BuscadorTienda`, `FiltrosCatalogo`, `CotizadorEnvio`, `ResumenCompra`, `FormularioDomicilio`, `FormularioFacturacion`, `SelectorMedioPago`, `EstadoPedido`, `BotonWhatsapp`, `PieLegal`, `AvisoCookies`, `AvisoInstalacion`, `AvisoActualizacion`, `AvisoSinConexion`.

### Stores Pinia
**No hay stores de tienda que reutilizar.** Los paquetes propios usan composables, y los stores `auth`, `chat`, `settings` y `workspace` son del proyecto padre. Se crean:

| Store | Contenido |
|---|---|
| `useTiendaConfigStore` | Configuración pública |
| `useCatalogoStore` | Categorías, marcas, filtros |
| `useCarritoStore` | Carrito, token, avisos |
| `useCheckoutStore` | Borrador en `sessionStorage`, **sin documento ni datos fiscales** |

La sesión se lee de `useSsoAuth()`; no se duplica. El panel usa estado local por vista.

### Reglas de interfaz
- Sin `alert()`. Errores de campo en línea; resto con el gestor de modales.
- Funciona desde 360 px, con teclado, etiquetas y foco visible.
- Todo `catch` registra y muestra un estado comprensible.

### SEO
El back genera un HTML estático por URL en la carpeta pública, con título, descripción, canónica, Open Graph y JSON-LD escapados, y nginx lo sirve sin pasar por Node (3.20). Una URL inexistente responde 404 real. Reemplaza a `tienda.seo()`, que armaba el HTML en cada petición. Sitemap y `robots.txt`: 3.21.

Los metatags sociales y su carga desde el panel están detallados en 3.18: nunca quedan vacíos y los edita el comerciante. El front no los genera (los rastreadores sociales no ejecutan JS); solo actualiza `title` y `canonical` al navegar.

---

## 3.8 Seguridad

1. **Autenticación**
   - Contraseñas con `scrypt` de `node:crypto`, sal por usuario y parámetros guardados. No agrega dependencias.
   - `tokenTtlMs` obligatorio: `sso-back` permite tokens sin vencimiento.
   - **Cuentas:** verificar el email antes del primer ingreso local. Si alguien registra un email ajeno sin verificar y el dueño entra con Google, `createUserFromSso` debe anular la contraseña y las sesiones previas. Los pedidos de invitado se asocian solo tras verificar.
   - Tokens de cuenta: 32 bytes, guardados como hash, un solo uso y vencimiento corto. Restablecer la contraseña cierra las demás sesiones.
2. **Autorización:** `requirePermission` en cada ruta del panel, denegación por defecto. Un test recorre las rutas y verifica 401 y 403. El primer administrador se crea por script, sin credenciales por defecto.
3. **Token en el navegador:** `sso-front` usa `localStorage`, así que un XSS lo expondría. Se mitiga con CSP, Markdown sanitizado, `texto_plano: true` y prohibición de `v-html` propio. Al no usar cookies, el riesgo de CSRF es bajo.
4. **Límites de uso:** ingreso con `sso.loginRateLimit`; límites propios para registro, recuperación, cupones, checkout, solicitudes y consulta de pedidos. Con proxy, configurar `trust proxy` exacto. Son por proceso.
5. **Validación:** esquemas propios por ruta. Clave desconocida: 400. Cantidades enteras con máximo. Paginación acotada. Consultas parametrizadas y orden por lista cerrada.
6. **Archivos:** una imagen por petición con `express.raw`, sin sumar `multer`. Límite de tamaño y verificación por contenido (`imagenes` rechaza SVG). Comprobantes con acceso restringido. Un invitado no puede releer el suyo desde la API.
7. **CSV:** límite de filas y tamaño, vista previa obligatoria, y neutralización de celdas que empiezan con `=`, `+`, `-` o `@` al exportar.
8. **Datos personales y fiscales**
   - Pedir solo lo necesario y mostrar para qué.
   - No registrar documentos, domicilios, tokens ni cuerpos de checkout.
   - Baja por anonimización, conservando lo que exija la normativa. Plazos a definir con asesoría.
   - Respaldos con acceso restringido. SQLite no cifra el archivo.
9. **Datos fiscales:** condición IVA (`responsable_inscripto`, `monotributo`, `exento`, `consumidor_final`), CUIT con dígito verificador también en el servidor, y coherencia entre condición y documento. El monto desde el que se exige identificación es configurable y debe confirmarlo un contador.
10. **Secretos:** solo en `.env`, con `.env.example` sin valores. La sección 2.4 muestra una posible exposición en un sitio real: un test revisa que la configuración pública y el paquete compilado no los contengan.
11. **Mercado Pago:** token solo en el servidor, credenciales de prueba y producción separadas, firma obligatoria. Un test comprueba que no se pueda desactivar en producción.
12. **Cabeceras:** `sso.securityMiddleware` con CSP adecuada para imágenes propias y redirección a MP.
13. **Eventos al SGI:** `datos` se arma con una lista cerrada de campos (tabla de 3.15); nunca se reenvía un objeto de la tienda ni un cuerpo HTTP. El login inválido se observa solo por el código de respuesta, sin leer el cuerpo, y se agrupa. Las alertas `loginAlerts` de `sso-back` quedan desactivadas, porque envían usuario, IP y agente del navegador.
14. **PWA:** el service worker no guarda ninguna respuesta de la API ni HTML (3.16). Las notificaciones push no llevan datos personales ni el token del pedido, y la ruta `/prueba` del paquete de notificaciones queda bloqueada.

---

## 3.9 Implementación por fases

Reglas para todos los agentes:
- Leer `AGENTS.md` y este documento.
- JavaScript puro. Sin `||` como valor por defecto, sin `catch` silencioso, sin `alert()`.
- Cada agente toca solo su carpeta. Los archivos compartidos (`index.js`, `package.json`, migraciones, `esquema.js`) los edita el responsable de la fase.
- **No publicar, reiniciar servicios ni cerrar procesos sin permiso.**
- Las ediciones de este documento las hace un subagente haiku, según lo pedido.
- Uso de paquetes propios: aplicar la "Regla de uso de paquetes propios" de la sección 3.2 (paquete existente, extensión, paquete nuevo, y ad hoc o terceros solo con aviso al usuario).

### F0. Decisiones y verificación
**Depende de:** respuestas de 3.12.
| Tarea | Entregable |
|---|---|
| 0.1 Registrar decisiones | Sección 3.12 respondida |
| 0.2 Prueba con credenciales de prueba de MP | Orden creada, pagada, cancelada, reembolsada; avisos de ejemplo sin datos sensibles |
| 0.3 Confirmar la firma con el SDK oficial | Vector de prueba |
| 0.4 Congelar contratos: esquema, configuración, API, eventos | Documento aprobado |

**Aceptación:** la firma calculada coincide con un aviso real, y queda decidido Orders o Preferences.

### F1. Paquetes existentes (1A, 1B y 1D en paralelo)
| Tarea | Aceptación |
|---|---|
| **1A** `sso-back` 1.17.1 | En SQLite, el token local vale, vence y se revoca. Los tests previos pasan. Para MySQL la consulta no cambia |
| **1B** `mercado-pago` 1.1.0 | Firma válida, alterada y ausente. Aviso repetido no duplica. `created` y `updated` se procesan ambos. Un fallo se reintenta. Tests previos pasan |
| **1C** Preguntar por consumidores | Respuesta registrada antes de tocarlos |
| **1D** `vue-greenborn-pwa` 0.3.0 (3.16) | Los íconos se generan desde Node y la CLI sigue igual. El service worker de baja borra las cachés y se desregistra. iOS detectado. Quien no usa lo nuevo no nota cambios |

### F2. Base del back
**Depende de:** F0. Un solo agente, porque define la estructura común.
- Esqueleto, configuración, errores, migraciones, permisos, `dinero.js`, `estados.js`, utilidades de test.

**Aceptación:** migra en base vacía y se repite sin error. Cada configuración inválida falla con su ruta. Tests de redondeo y transiciones completos.

### F3. Dominios del back (en paralelo, tras F2)
| Agente | Alcance | Depende de |
|---|---|---|
| **3A** Catálogo | Productos, variantes, categorías, marcas, imágenes, búsqueda, importación | F2 |
| **3B** Precios | Listas, promociones, cupones, masivo, `cotizar()` | F2 |
| **3C** Clientes | Registro, verificación, recuperación, domicilios, facturación | F2, 1A |
| **3D** Envíos, contenidos, configuración | Zonas, páginas, banners, solicitudes | F2 |

**Aceptación:**
- 3A: no se pueden crear combinaciones repetidas; un borrador no aparece en ninguna ruta pública.
- 3B: la suma de líneas es igual al total en casos aleatorios; un lote masivo se revierte exacto.
- 3C: respuestas iguales para cuentas existentes o no; caso de toma de cuenta cubierto.
- 3D: un secreto no puede guardarse por la API de configuración.

### F4. Compra y pagos
| Agente | Alcance | Depende de |
|---|---|---|
| **4A** | Stock, carrito, checkout, pedidos, vencimiento | 3A, 3B, 3C, 3D |
| **4B** | Proveedores de pago, webhook, reembolsos | 1B y contrato de 4A |
| **4C** | Avisos por email y eventos | 4A |
| **4D** | Registro de eventos en el SGI (3.15) | 3A, 3B, 4A |

**Aceptación:**
- 50 compras simultáneas de la última unidad generan **un solo** pedido.
- Repetir el checkout con la misma clave no crea otro pedido.
- Procesar un aviso 5 veces descuenta stock una vez.
- Un precio alterado por el cliente no cambia el total.
- Cortar el proceso entre la transacción y MP deja un pedido recuperable.

**Tareas de PWA (3.16).** El responsable de la fase edita los archivos compartidos.

| Tarea | Archivos | Depende de |
|---|---|---|
| **1D** paquete PWA | `vue-greenborn-pwa/`: `src/iconos.js` (nuevo), `src/sw-baja.js` (nuevo), `src/client.js`, `src/index.js`, `bin/icons.mjs`, `vite.config.js`, `package.json` (exports `./iconos` y `./sw-baja`; `sharp`, `vite` y `vite-plugin-pwa` como peers opcionales), `README.md`, `test/` (nuevo) | - |
| **4E** back | `express-greenborn-tienda/`: `src/config/{esquema,editable,validar,publica}.js`, `src/pwa/{manifest,iconos,sinConexion,rutas}.js` (nuevos), `src/index.js` (`tienda.pwa()`), `src/rutas/configuracion.js`, `src/estatico/metatags.js` (etiquetas de PWA en el HTML estático, 3.20), `package.json`, `CONTRATO.md`, `README.md`, `test/pwa.test.js` | 1D, 3D, 4G |
| **4F** push (apagado por defecto) | `express-greenborn-tienda/src/integraciones/push.js` (nuevo), `src/index.js`, `test/push.test.js`; en `tienda-demo/backend` la migración y el router de notificaciones | 4A, 4E |

**Aceptación de 4E:**
- Activa: el manifest es válido, con nombre, colores e íconos de la marca, y `index.html` lo enlaza. Cambiar marca o tema se refleja sin recompilar.
- Inactiva (`modulos.pwa` o `pwa.activa` en `false`, o sin ícono): 404 en manifest, íconos y `offline.html`; `/sw.js` entrega el de baja; `index.html` no lleva etiquetas de PWA.
- `pwa.activa` se guarda desde el panel con permiso; sin permiso, 401 o 403.

**Aceptación de 4F:** con `pwa.push: false` no hay rutas ni botón. Encendido, solo el cliente autenticado se suscribe, el cambio de estado de su pedido le llega sin datos personales y `/prueba` responde 404.

**Tarea 1E** (imagen para compartir, 3.20 D). `express-greenborn-imagenes/`: `src/optimizar.js` y `src/optimizar.d.ts` (ajuste `'rellenar'` con `fondo`, aditivo), `README.md`, `test/optimizar.test.js`. Va en la 0.3.0 si sigue sin publicar; si no, 0.4.0. **Aceptación:** una foto cuadrada, una alta y una apaisada dan 1200x630 exactos, completas y con fondo; los demás ajustes no cambian.

**Tarea 4G** (metatags y HTML estático, 3.18 y 3.20). Depende de 3D y 1E. El responsable de la fase edita los archivos compartidos.
| Paso | Archivos en `express-greenborn-tienda/` |
|---|---|
| Armado de etiquetas, JSON-LD y cuerpo, con escapado (funciones puras) | `src/estatico/{metatags,datosEstructurados,cuerpo}.js` (nuevos) |
| Lectura por lotes desde la base, sin `ctx.cache` | `src/estatico/lectura.js` (nuevo) |
| Rutas seguras, escritura atómica, precompresión, bloqueo y borrado de obsoletos | `src/estatico/{rutas,escribir}.js` (nuevos) |
| Cola, pasadas, reintentos y estado | `src/estatico/generador.js` (nuevo), `src/tareas/vigencias.js` (nuevo), `src/tareas/index.js` |
| Publicación de la compilación e imágenes para compartir | `src/estatico/{publicar,compartir}.js` (nuevos), `recursos/compartir-predeterminada.jpg` (nuevo) |
| Middleware, complemento de Vite y ejemplo de nginx | `src/estatico/{middleware,vite}.js` (nuevos), `nginx/` (nuevo) |
| Avisos con ids y evento `contenidos.cambiado` | `src/eventos.js`, `src/servicios/{stock,precios}.js`, `src/rutas/{precios,stock,catalogo}.js`, `src/contenidos/crud.js` |
| Claves `seo.*` y de redes, fuera de la configuración pública | `src/config/{esquema,editable}.js`, `src/servicios/configuracion.js` |
| Quitar lo anterior | `src/rutas/seo.js` (se elimina); `seo_*`, `paraSeo` y `slugs` de `src/catalogo/{cache,publico}.js` y `src/servicios/catalogo.js` |
| Estado y regeneración desde el panel; exportación y documentación | `src/rutas/estatico.js` (nuevo), `src/index.js`, `package.json` (subpath `./estatico/vite`; `files` con `nginx` y `recursos`), `CONTRATO.md`, `README.md` |
| Pruebas | `test/estatico-{metatags,generador,servir}.test.js` (nuevos), `test/{contenidos,cache}.test.js` |

**Aceptación de 4G:**
- Las etiquetas obligatorias están en el archivo de inicio, listado, categoría, ficha y páginas, sin valores vacíos aun con la configuración mínima, escapadas, y con `og:image` de 1200x630 en JPEG.
- El catálogo y la configuración en memoria no contienen ningún dato SEO, y servir una página no consulta la base.
- Cada fila de 3.20 G se refleja en el archivo sin reiniciar. Dar de baja o despublicar borra el HTML y sus copias; un cambio que no altera el contenido no modifica el archivo.
- Producto, categoría, página o ruta inexistente: 404. Rutas privadas: `noindex`.
- Con `mostrarPrecios: 'registrados'` no aparece ningún precio en el HTML.
- Un slug con `../`, una carpeta ajena con contenido o una imagen restringida no producen escrituras fuera de lugar ni publicaciones.
- Si falla la escritura o la lectura, queda la versión anterior y el error se ve en el log y en el panel. La respuesta del panel y del checkout no espera a la generación.
- El panel guarda las claves editables con permiso y rechaza las que no estén en la lista.

**Pruebas de 4G:** una por fila de 3.20 G y por hallazgo M1 a M7; valores con comillas, `<script>`, `&`, `$&` y emojis; disco sin permiso de escritura; dos pasadas simultáneas; caída entre el commit y la generación; `.gz` idéntico al HTML al descomprimir; el middleware y nginx responden igual ante la misma lista de URL (nginx, manual en F6).

**Tarea 4H** (sitemap, robots, llms.txt y atribución, 3.21). Archivos en `express-greenborn-tienda/`: `src/estatico/sitemap.js`, `src/estatico/robots.js`, `src/estatico/llms.js`, `src/estatico/terminos.js` (nuevos, funciones puras de armado; la escritura atómica es `src/estatico/escribir.js`, de 4G), `src/config/editable.js` (texto de atribución y términos), `test/estatico.test.js`. Depende de 3D y de 4G (3.18). Se integra al generador estático de 3.20.

**Aceptación de 4H:** el sitemap se genera como archivo y no se arma en memoria por petición; no contiene carrito, checkout, pedidos, cuenta ni panel; `robots.txt` declara `Sitemap` y trae la condición de atribución; `llms.txt`, JSON-LD y `<link rel="license">` llevan la misma condición; el texto editable no puede quitar la línea de atribución.

**Tarea 4I** (privacidad, términos, ARCO, arrepentimiento y avisos, 3.23). Archivos en `express-greenborn-tienda/`: `src/legal/{textos,versiones,plazos}.js` (nuevos: plantillas BORRADOR, versión y fecha de vigencia, cálculo de plazos), `src/servicios/solicitudes.js` (nuevo: alta, seguimiento, verificación, estados, vencimiento), `src/rutas/solicitudes.js` (ampliar `POST /solicitudes`, nuevos `GET /solicitudes/:codigo` y `POST /solicitudes/:codigo/verificar`, administración en `/admin/solicitudes`), migración de `tienda_solicitudes` (ver 3.23), `src/servicios/avisos.js` (avisos por email a comprador y vendedor), `src/eventos.js` y `src/integraciones/sgi.js` (eventos 3.15), `src/config/editable.js` (textos legales y datos del responsable), `test/solicitudes.test.js`, `test/legal.test.js`. Depende de 3D, 4C y 4D.

**Tarea 5L** (front, ARCO, arrepentimiento y páginas legales, 3.23). Archivos en `vue-greenborn-tienda/`: `src/componentes/PieLegal.vue` (botones visibles), `src/componentes/BotonArrepentimiento.vue` y `src/componentes/BotonArco.vue` (nuevos), `src/tienda/vistas/{ArcoVista,ArrepentimientoVista,SeguimientoSolicitudVista}.vue` (nuevos), `src/admin/vistas/{SolicitudesVista,ConfiguracionVista}.vue` (panel: estados, plazos, textos legales), `src/core/plugin.js` y rutas, `CONTRATO.md`, `test/legal.test.js`. Depende de 4I y 5A.

**Aceptación de 4I y 5L:** ver criterios de 3.23. **Tests:** ver 3.23.

**Tarea 4D** (el responsable de la fase edita los archivos compartidos):
| Paso | Archivos en `express-greenborn-tienda/` |
|---|---|
| Declarar los eventos nuevos (un nombre no declarado hace fallar `emitir`) | `src/eventos.js`, `CONTRATO.md` |
| Emitir altas y ediciones de categorías y productos | `src/rutas/catalogo.js` |
| Emitir cambios de precio individuales, masivos y reversiones | `src/rutas/precios.js`, `src/servicios/precios.js`, `src/precios/masivo.js` |
| Emitir el resumen de la importación | `src/servicios/importacion.js` |
| Ampliar `datos` de `pedido.confirmado` | `src/servicios/pedidos.js` |
| Adaptador, exportación y documentación | `src/integraciones/sgi.js` (nuevo), `src/index.js`, `README.md`, `package.json` (peer opcional) |
| Pruebas | `test/sgi.test.js` |

**Aceptación de 4D:**
- Cada fila de 3.15 produce su evento una vez, con solo los campos de la tabla; una operación fallida o revertida no produce ninguno.
- Sin configuración, con el SGI caído, respondiendo 500 o sin responder, las operaciones devuelven lo mismo y no esperan el envío; el fallo queda en el log.
- Importar un CSV de 500 filas o cambiar 500 precios genera un solo evento (dos si la importación incluye precios: ver 3.15).
- 100 ingresos inválidos en una ventana generan como máximo dos eventos.

### F5. Front
Puede empezar tras F0 con respuestas simuladas según el contrato.
| Agente | Alcance | Integra con |
|---|---|---|
| **5A** | Base: HTTP, stores, tema, rutas, compilación en tres entradas. **Va primero** | F2 |
| **5B** | Catálogo y ficha | 3A, 3B |
| **5C** | Carrito, checkout, pedido | F4 |
| **5D** | Cuenta | 3C |
| **5E** | Panel: catálogo, precios, stock | 3A, 3B |
| **5F** | Panel: pedidos, clientes, configuración, contenidos | 3D, F4 |
| **5G** | PWA: oferta de instalación, actualización, sin conexión, baja, opciones en el panel y suscripción push | 4E, 5A |

**Aceptación:** la tienda pública no descarga código del panel. Se usa en 360 px y con teclado. Sin errores en consola.

**Archivos de 5G** en `vue-greenborn-tienda/`: `src/pwa/{ciclo,oferta}.js` (nuevos), `src/componentes/pwa/{AvisoInstalacion,AvisoActualizacion,AvisoSinConexion}.vue` (nuevos), `src/core/{plugin,config}.js`, `src/tienda/LayoutTienda.vue`, `src/componentes/PieLegal.vue`, `src/admin/vistas/ConfiguracionVista.vue`, `src/index.js`, `CONTRATO.md`, `test/pwa.test.js`. Los archivos de la base los edita el responsable.

**Aceptación de 5G:** se cumplen las reglas de oferta, actualización, sin conexión y desactivación de 3.16, desde 360 px y con teclado; sin adaptador `pwa` la tienda funciona igual que antes.

**Tarea 5H** (panel SEO, redes y recorte de imagen, 3.18). Archivos en `vue-greenborn-tienda/`: `src/admin/vistas/ConfiguracionVista.vue` (sección SEO y redes, estado del HTML estático y botón "Regenerar"), `src/admin/componentes/RecorteImagen.vue` (nuevo, usa `GbImageCropper`, 3.19), `CONTRATO.md`, `test/seo-panel.test.js`. Depende de 4G, 5F y 5A.

**Aceptación de 5H:** el comerciante completa todos los campos, sube la imagen principal, ajusta el recorte 1200x630 antes de guardar y ve la vista previa; los errores de campo se muestran en línea; funciona desde 360 px y con teclado. Los valores SEO se leen de la API del panel, no de `GET /config`. Se ven la última generación y sus errores, y un aviso si se usa la imagen neutra.

**Tarea 5J** (tarjeta móvil, 3.20 A y B). Archivos en `vue-greenborn-tienda/`: `src/componentes/{TarjetaProducto,PrecioProducto,ImagenTienda}.vue`, `src/componentes/{GrillaProductos,EsqueletoTarjeta}.vue` (nuevos), `src/tienda/vistas/{InicioVista,ListadoVista,ProductoVista}.vue`, `src/estilos/base.css`, `CONTRATO.md`, `test/tarjeta.test.js` (nuevo), `test/{componentes,catalogo}.test.js`. Depende de 5B.

**Aceptación de 5J:**
- A 360 px, dos columnas sin desborde con importes de ocho cifras y nombres de 200 caracteres; a 320 px o con texto al 200 %, sin desplazamiento horizontal.
- Se ven precio, tachado, mejor medio, cuotas y precio sin impuestos cuando existen, y nada vacío cuando no.
- Botón de 44 px o más; toda la tarjeta lleva a la ficha y el botón no navega.
- Con teclado hay un enlace y un botón por tarjeta, con foco visible, y cada botón nombra su producto.
- CLS menor a 0,1 al cargar y paginar. Solo las primeras imágenes son prioritarias.

**Pruebas de 5J:** vitest para cada combinación de precio, disponibilidad, variantes y modo de venta, nombre accesible, doble toque y slots; en navegador (F6), medidas a 320, 360, 390, 768 y 1366 px, y CLS.

**Tarea 5K** (SPA sobre HTML estático, 3.20 L). Archivos en `vue-greenborn-tienda/`: `src/core/documento.js` (nuevo: `title` y `canonical` al navegar), `src/core/plugin.js`, `src/tienda/vistas/{ProductoVista,ListadoVista,PaginaVista,NoEncontradaVista}.vue`, `src/estilos/base.css` (cuerpo estático), `CONTRATO.md`, `test/documento.test.js` (nuevo). Depende de 4G; después de 5J, porque comparten vistas.

**Aceptación de 5K:** la primera vista conserva el título del HTML; al navegar cambian `title` y `canonical`; el cuerpo estático se ve hasta que monta la app y no queda duplicado; `/admin` y las rutas privadas arrancan desde `_app.html`.

### F6. Demo e integración
**Depende de:** F4 y F5.
- `tienda-demo` con datos de ejemplo y tres configuraciones: indumentaria con MP, ferretería con transferencia y retiro, y comercio por WhatsApp.
- SEO, recorrido completo, revisión de seguridad.
- HTML estático (3.20): `tienda-demo/frontend/{index.html,vite.config.js}` (marcas de la plantilla y `tiendaEstatico`), `tienda-demo/backend` (`tienda.estatico()`, scripts `estatico:publicar` y `estatico:regenerar`), `publico/` en `.gitignore` y prueba de la configuración de ejemplo con un nginx real: códigos 200, 301, 304 y 404, cabeceras de seguridad y copias comprimidas.
- `sgi-eventos` integrado con `crearAvisosSgi` y un **simulador local del SGI** (ver 3.15).
- PWA (3.16): `tienda-demo/frontend/{vite.config.js,src/sw.js,src/main.js}`, `tienda-demo/backend` (`tienda.pwa()`, logo de ejemplo, `.env.example` con VAPID sin valores) y script `demo:pwa`.

**Aceptación:** las tres funcionan cambiando **solo** configuración y datos. En una se enciende la PWA, se instala, se corta la red, se publica una versión nueva y se apaga desde el panel, con el resultado descrito en 3.16. El recorrido muestra en el simulador todos los eventos de 3.15, y con el simulador apagado se puede seguir comprando y administrando.

### F7. Documentación y publicación
**Depende de:** F6 y autorización.
- README de cada paquete, `PAQUETES.md`, tabla de `AGENTS.md`, `PROYECTOS_PAQUETES_GREENBORN.md` y `docs/PUBLICACION.md` regenerado.
- Workflow y `publicar.sh` en paquetes nuevos y modificados. Primera publicación con token temporal, según la excepción de `AGENTS.md`; después, tag y OIDC.

**Aceptación:** la demo instala desde npm en una carpeta limpia y repite el recorrido.

### Orden
```
F0 ─┬─ 1A ───────────────┐
    ├─ 1B ───────────────┼──────────┐
    ├─ F2 ─┬─ 3A ─┐      │          │
    │      ├─ 3B ─┼─ 4A ─┼─ 4C      │
    │      ├─ 3C ─┤      └─ 4B <────┘
    │      └─ 3D ─┘          │
    └─ 5A ─ 5B 5C 5D 5E 5F ──┴── F6 ── F7

    PWA: 1D ──> 4E (tras 3D) ──> 5G y 4F ──> F6
```
Camino crítico: F0 → F2 → 3B → 4A → 4B → 5C → F6. Si hay que recortar, primero salen importación, tablero, promociones por cantidad y push (4F). El resto de la PWA no se recorta.

---

## 3.10 Pruebas

### Automáticas
| Capa | Herramienta | Mínimo |
|---|---|---|
| Dominio | `node --test` | Dinero, precios, estados, zonas, validación fiscal |
| Servicios y API | `node --test`, supertest, SQLite en memoria | Permisos, propiedad de datos, idempotencia, stock, vencimiento |
| Concurrencia | SQLite en archivo temporal | Última unidad, último uso de cupón |
| Mercado Pago | Servidor HTTP simulado | Aprobado, rechazado, vencido, tardío, monto distinto, sin respuesta |
| Front | vitest, `@vue/test-utils` | Stores, variantes, facturación, checkout |
| PWA, back | `node --test`, supertest | Manifest e íconos con cada combinación de encendido; `/sw.js` normal o de baja; claves `pwa.*` y permisos |
| PWA, front y service worker | vitest, con `caches` y `navigator` falsos | Oferta, rechazo, iOS, ya instalada; el SW no guarda `/api/`; la baja borra solo sus cachés |
| Eventos SGI | `node --test`, cliente real de `sgi-eventos` con `fetch` falso y reloj o temporizador inyectado | Un caso por evento; lista exacta de campos; sin email, documento, token ni contraseña; SGI caído, lento y sin configurar; agrupación de CSV, masivo y login |
| Convenciones | Test que recorre `src/` | Sin `.ts`, `alert(`, `catch` vacío, `v-html` ni `NOW()` |

El uso de `||` como valor por defecto se controla en revisión: también es un operador lógico válido y un buscador daría falsos positivos.

### Manuales
1. Compra de invitado con MP de prueba: aprobada, rechazada y abandonada.
2. Cerrar el navegador tras pagar: el pedido se confirma igual.
3. Transferencia con comprobante y confirmación del admin.
4. Pedido por WhatsApp desde un teléfono.
5. Cambiar un precio durante el checkout: pide aceptar el nuevo total.
6. Registro, verificación, recuperación y unión de carritos.
7. Aumento masivo del 10 %, control y reversión.
8. Reembolso total y parcial.
9. Usuario de catálogo: no ve pedidos ni configuración.
10. Cambio de marca y tema sin recompilar.
11. Eventos: recorrer las filas de 3.15 mirando el simulador; apagarlo y repetir una compra.
12. PWA en Android (Chrome) y en iOS (Safari), con HTTPS: instalar, abrir desde el ícono, comprar y volver de Mercado Pago.
13. PWA instalada: cortar la red, publicar una versión, apagarla desde el panel, reabrir y volver a encenderla.
14. Revisar en las herramientas del navegador que las cachés no contengan respuestas de `/api/` ni HTML salvo `offline.html`.

MP necesita una URL HTTPS pública para avisar. Hay que definir un túnel o servidor de pruebas.

---

## 3.11 Riesgos

| # | Riesgo | Impacto | Mitigación |
|---|---|---|---|
| R1 | Cambios en `sso-back` afectan a 8 consumidores | Alto | Limitar el cambio a SQLite, tests previos, preguntar antes de actualizar |
| R2 | Orders API nueva para el equipo | Alto | Prueba en F0 y proveedor aislado |
| R3 | SQLite: un escritor; caché, límites y búsqueda por proceso | Medio | v1 con **un solo proceso**, WAL y transacciones cortas. Consultas portables por si se migra |
| R4 | Venta sin stock | Alto | Reserva condicional y test de concurrencia |
| R5 | Avisos perdidos o falsos | Alto | Firma, bandeja, consulta a MP y conciliación en la tarea de vencimiento |
| R6 | Pago tras el vencimiento | Medio | `en_revision` y aviso |
| R7 | Requisitos legales y fiscales | Alto | Configurable, con revisión de contador o abogado |
| R8 | Alcance grande | Alto | Fases con corte y módulos opcionales |
| R9 | Agentes que se pisan | Medio | Contratos congelados y dueño por archivo |
| R10 | Copias dobles de Vue con `file:` | Medio | `dedupe` y prueba con paquete empaquetado |
| R11 | Falta de proveedor de email | Medio | Validación al arrancar; Gmail propio o SMTP |
| R12 | HTML estático desactualizado o sin generar (disco, permisos, caída) | Medio | Pasada completa al arrancar, reintentos, estado en el panel; el precio que se cobra sale siempre de la base (3.20) |
| R13 | Pérdida del archivo SQLite o las imágenes | Alto | Respaldo programado con prueba de restauración, a cargo del despliegue |
| R14 | Un service worker deja a compradores con una versión vieja o no se puede apagar | Alto | HTML y API siempre por red, `/sw.js` sin caché y siempre servido, service worker de baja |
| R15 | Un hosting estático sirve `/sw.js` o el manifest sin pasar por la tienda | Medio | Documentar el proxy; el panel muestra el estado efectivo |
| R16 | En iOS la app instalada no comparte sesión ni carrito con Safari, y la vuelta de MP o Google puede abrirse fuera de la app | Medio | El pedido se consulta con su token y se confirma por webhook; probar en dispositivo real |

**Normativa:** se encontró la Resolución 4/2025, que reglamenta la exhibición de precios de la Ley 27.743, incluida la leyenda "PRECIO SIN IMPUESTOS NACIONALES". No se verificaron su vigencia actual, el botón de arrepentimiento ni los montos de identificación. Deben validarse antes de producción.

---

## 3.12 Preguntas para el usuario

**Bloquean el inicio: P1 a P9.** Las demás pueden responderse antes de la fase indicada.

1. **¿Compra como invitado o cuenta obligatoria?**
   Recomendado: **invitado permitido**, cuenta opcional. Reduce abandono y es configurable.
2. **¿SSO de Greenborn o ingreso propio?**
   Recomendado: **email y contraseña locales** usando `sso-back`, con Google opcional. La tienda no depende de `auth.greenborn.com.ar` para clientes finales.
3. **¿Moneda y precios con IVA?**
   Recomendado: **solo ARS, precio final con IVA incluido**, y precio sin impuestos calculado.
4. **¿Facturación en v1: captura de datos o emisión ARCA?**
   Recomendado: **solo captura**. ARCA necesita certificados, homologación y notas de crédito; iría en un paquete propio.
5. **¿Qué medios además de Mercado Pago?**
   Recomendado: **transferencia, efectivo y WhatsApp**. Son frecuentes en el sondeo y no requieren otra integración.
6. **¿Orders API o Preferences API de MP?**
   Recomendado: **Orders**, sujeta a F0. Tiene idempotencia, vencimiento y reembolso documentados. Preferences queda como alternativa.
7. **¿Tienda única o multitienda?**
   Recomendado: **una instalación y una base por tienda**. Aísla datos y simplifica permisos.
8. **¿Se corrigen `sso-back` y `mercado-pago` o se reemplazan?**
   Recomendado: **corregirlos**. Lo pide `AGENTS.md` y los cambios son acotados.
9. **¿Se puede publicar en npm ahora?** La memoria dice usar `file:` y no publicar; `AGENTS.md` dice publicar siempre.
   Recomendado: **`file:` hasta F6 y publicar todo junto en F7**.
10. **¿Se publican `imagenes` y `bar-chart`?** (antes de F7)
    Recomendado: **`imagenes` back y front sí**, porque la tienda los usa. **`bar-chart` no**: alcanza `line-chart`.
11. **¿Se actualizan los consumidores de los paquetes modificados?** (antes de F7)
    Recomendado: **de a uno y con aprobación**. Revisar primero `mercado_pago_iot` por H3.
12. **¿Cómo se envían los emails?** (antes de 3C)
    Recomendado: **función inyectada**, con Gmail propio en la demo. SMTP exigiría una librería de terceros, por ejemplo `nodemailer`.
13. **¿Cuánto dura la reserva de stock?** (antes de 4A)
    Recomendado: **60 min con MP y 48 h con transferencia**, configurable.
14. **¿Se aceptan cupones de pago en efectivo dentro de MP?** (antes de 4B)
    Recomendado: **no en v1**. Acreditan tarde y retienen stock.
15. **¿Venta mayorista?** (antes de 3B)
    Recomendado: **solo lista de precios asignada por el admin**, sin circuito aparte.
16. **¿Hay una primera tienda real?** (antes de F6)
    Recomendado: **elegir una**, para validar con catálogo, zonas y reglas reales.
17. **¿Quién valida textos legales y criterio fiscal?** (antes de producción)
    Recomendado: **contador y asesor del comercio**. El paquete trae plantillas marcadas como borrador.
18. **¿Se avisa a estanciaschiripa por el posible token expuesto (2.4)?**
    Recomendado: **sí, si hay relación comercial**, tras confirmarlo.

---

## 3.13 Decisiones tomadas (reversibles)

| # | Decisión | Motivo | Costo de revertir |
|---|---|---|---|
| D1 | Dos paquetes y una demo | Transacciones compartidas | Medio |
| D2 | Centavos enteros | Evita errores de decimales | Alto |
| D3 | Toda venta es de una variante | Un solo camino de precio y stock | Alto |
| D4 | Reserva al crear el pedido, no en el carrito | Evita stock retenido por visitas | Medio |
| D5 | Una promoción por línea; el cupón sí se suma | Resultado predecible | Medio |
| D6 | Un ítem por el total en MP | Evita diferencias por descuentos. El comprador no ve el detalle en MP | Bajo |
| D7 | Checkout con redirección | Menos exposición a datos de tarjeta | Medio |
| D8 | Pedido por WhatsApp guardado en la base | Trazabilidad | Bajo |
| D9 | `crud` solo en ABM simples | Sus hooks no son transaccionales | Bajo |
| D10 | Módulos registrados en `crearTienda`, no autodescubiertos | El sistema de `modules/` es del proyecto padre y `import.meta.glob` no recorre paquetes | Bajo |
| D11 | Sin workspaces | Una instalación por tienda | Alto si luego hay multitienda |
| D12 | `scrypt` nativo, `express.raw`, validadores y CSV propios | Menos dependencias | Bajo |
| D13 | Pinia y Vue Router como `peerDependencies` | El estado se comparte entre vistas | Medio |
| D14 | Secretos solo en `.env` | Reduce la exposición. Cambiarlos requiere acceso al servidor | Bajo |
| D15 | Pago tardío: se confirma solo si hay stock y el importe y la moneda coinciden; si no, `en_revision` con aviso al comercio (corregida 26/12/2026) | Evita reembolsos equivocados | Bajo |
| D16 | Un solo proceso en v1 | Caché, límites y búsqueda son por proceso | Medio |
| D17 | "Compra efectuada" es `pedido.confirmado` | Vale para todos los medios y excluye abandonados, rechazados y vencidos | Bajo |
| D18 | Eventos al SGI sin cola ni reintentos | Es información secundaria; el paquete envía en segundo plano. Se pierden si el SGI no responde | Bajo (podría usarse `tienda_avisos`) |
| D19 | "Cargar" categoría o producto es darlo de alta, no consultarlo | Registrar cada visita inundaría el SGI | Bajo |
| D20 | Login inválido observado desde la tienda y agrupado | No modifica `sso-back` ni envía datos personales | Bajo |
| D21 | `modulos.pwa` es fija y `pwa.activa` editable, apagada al inicio | El comerciante decide sin redesplegar; el despliegue puede quitar la opción | Bajo |
| D22 | Manifest e íconos generados por el servidor, no por `greenbornPwa` en compilación | La marca y el tema cambian desde el panel | Medio |
| D23 | El service worker no guarda API, HTML ni fotos | Precios y stock vigentes; nada privado en el dispositivo. Sin catálogo sin conexión en v1 | Medio |
| D24 | La actualización se aplica solo cuando el comprador lo pide | Una recarga automática puede cortar un checkout o la vuelta del pago | Bajo |
| D25 | `/sw.js` siempre responde, con un service worker de baja si está apagada | Un 404 no garantiza que el anterior se retire | Bajo |
| D26 | Push apagado por defecto, solo para clientes con sesión | El paquete de notificaciones asocia la suscripción a un usuario | Bajo |
| D27 | No se usa `confirmarNoChrome` del paquete PWA | Su texto opina sobre terceros y no corresponde en la tienda de un comerciante | Bajo |
| D28 | HTML estático por URL en carpeta pública, sin metatags en memoria (3.20) | Pedido del usuario; nginx lo sirve sin pasar por Node | Medio |
| D29 | Se elimina `tienda.seo()` en lugar de mantenerlo | Sin publicar y sin consumidores | Bajo |

---

## 3.14 Ejecución (iniciada el 25/12/2026)

- El usuario pidió implementar el plan completo con agentes Sonnet y una demo funcional.
- Se adoptan las respuestas recomendadas de 3.12 para P1-P9 y P12-P15 (reversibles):
  - invitado permitido;
  - ingreso local con sso-back y Google opcional;
  - ARS con IVA incluido;
  - solo captura de datos fiscales;
  - transferencia, efectivo y WhatsApp además de MP;
  - Orders API;
  - una instalación por tienda;
  - corregir sso-back y mercado-pago;
  - file: sin publicar;
  - email por función inyectada;
  - reserva de 60 min en MP y de 48 h en transferencia;
  - sin cupones de pago en efectivo en MP;
  - mayorista solo por lista asignada.
- No se publica en npm, no se hacen commits y no se actualizan consumidores sin autorización.
- Sin credenciales de prueba de MP: se usa un simulador local; queda pendiente la tarea 0.2.

---

## 3.15 Registro de eventos en el SGI

Pedido del usuario (25/12/2026): registrar en el SGI, con `@greenborn/express-greenborn-sgi-eventos`, el arranque del back, las altas y cambios de categorías y productos, los cambios de precio, las compras y los ingresos inválidos.

### Lo que hace el paquete (leído en su código, v0.1.0)
- `crear({ app })` toma `SGI_EVENTOS_URL` (endpoint completo) y `SGI_EVENTOS_API_KEY`. Si falta una, no envía y `evento()` devuelve `false`.
- `evento(tipo, mensaje, datos)` hace un POST con `x-api-key`, con tiempo límite de 3 s. No lanza: ante fallo o rechazo registra un aviso y devuelve `false`.
- **Limitaciones:** la deduplicación (60 s) y la cuota (30/min) rigen **solo para errores**, no para `evento()`. No hay reintentos ni cola. `datos` se envía tal cual. El mensaje se recorta a 1000 caracteres.
- Es CommonJS y requiere Node >= 18: se importa como módulo por defecto desde la tienda (ESM).
- Sin verificar: que el SGI real acepte estos `tipo` nuevos. No se hizo ninguna llamada.

### Diseño
- Adaptador `crearAvisosSgi({ sgi, ventanaLoginMs, logger })` en el paquete de tienda, sin dependencia obligatoria. Devuelve `alEvento`, `observarLogin` y `servidorIniciado`.
- Los eventos de la tienda se emiten **después del commit** por el bus existente. `alEvento` no se espera y sus errores se registran. El anfitrión que ya use `alEvento` (Telegram, push) compone ambas funciones.
- Las altas, ediciones y precios individuales se emiten **desde las rutas**, no desde los servicios que también usa la importación, para que el CSV no genere un evento por fila.
- `mensaje` es un texto fijo con códigos o cantidades, sin texto escrito por clientes.

### Eventos
Rutas relativas a `express-greenborn-tienda/`. `precios.cambiados` y `catalogo.cambiado` siguen como están (invalidan caché y búsqueda) y no se reenvían al SGI.

| `tipo` en el SGI | Se emite desde (evento interno) | Lleva | No debe llevar |
|---|---|---|---|
| `servidor_iniciado` | `tienda-demo/backend`, en el callback de `listen` y tras `tienda.listo` (sin evento interno) | versión del paquete, modo de venta, entorno, puerto | variables de entorno, rutas de archivos, IP, nombre del equipo, secretos |
| `categoria_creada` | `src/rutas/catalogo.js`, hook `despuesCrear` de `/admin/categorias` (`categoria.creada`) | categoria_id, nombre, slug, padre_id | descripción, usuario que la cargó |
| `categoria_actualizada` | ídem, `despuesEditar` (`categoria.actualizada`) | categoria_id, nombre, slug, activa | ídem |
| `producto_creado` | `src/rutas/catalogo.js`, `POST /admin/productos` (`producto.creado`) | producto_id, nombre, slug, estado, cantidad de variantes | cuerpo de la petición, descripciones, imágenes, stock, usuario |
| `producto_actualizado` | ídem: `PUT /admin/productos/:id` y alta, edición o baja de variantes (`producto.actualizado`) | producto_id, nombre, estado, nombres de los campos cambiados, variante_id si aplica | valores del cuerpo, usuario |
| `precio_modificado` | `PUT` y `DELETE /admin/precios/:variante_id` en `src/rutas/precios.js`, solo si el valor cambió (`precio.modificado`) | variante_id, sku, lista_id, anterior_cent, nuevo_cent (`null` si se quitó) | usuario, IP, costos o notas internas |
| `precios_masivos` | `src/precios/masivo.js`, `aplicar` y `revertir` (`precios.lote_aplicado`, `precios.lote_revertido`) | lote_id, lista_id, acción, tipo de operación y valor, total afectado | detalle por producto, texto del filtro, usuario |
| `importacion_catalogo` | `src/servicios/importacion.js`, `aplicar` (`importacion.aplicada`) | cantidades: filas, altas, variantes, actualizaciones | filas o contenido del CSV, nombre del archivo, usuario |
| `precios_masivos` (importación) | ídem, si cambió algún precio (`precios.lote_aplicado`) | acción `importacion`, cantidad de precios modificados | ídem |
| `compra_efectuada` | `src/servicios/pedidos.js`, al pasar a `confirmado` (`pedido.confirmado`) | pedido_id, codigo, total_cent, moneda, medio_pago (código), estado_pago, cantidad de unidades | nombre, email, teléfono, domicilio, documento, datos fiscales, notas, token del pedido, datos o identificadores de MP |
| `login_invalido` | `observarLogin`, montado en `POST /api/user/login` antes de `sso.router` (sin evento interno) | motivo (`credenciales` o `bloqueado`), cantidad de intentos, inicio y fin de la ventana | email o usuario intentado, contraseña, IP, agente del navegador, token, cuerpo |
| `solicitud_arco` | alta de acceso, rectificación, cancelación u oposición (`solicitud.arco`, 3.23) | solicitud_id, código, derecho, fecha de alta, vence_en | nombre, email, teléfono, documento, número de pedido, mensaje, IP |
| `solicitud_arrepentimiento` | alta de arrepentimiento (`solicitud.arrepentimiento`, 3.23) | solicitud_id, código, pedido_id, total_cent, moneda, fecha de alta | nombre, email, domicilio, motivo escrito, mensaje, datos de MP |

`pedido.confirmado` hoy lleva `{ pedido_id, codigo }`: se le agregan `total_cent`, `moneda`, `medio_pago`, `estado_pago` y `unidades`. `precios.fijarPrecio` debe informar el valor anterior (hoy devuelve solo la fila).

### Compra efectuada
Es la entrada a `confirmado`: con MP, al aprobarse el pago; con transferencia, al confirmarlo el admin; con efectivo o WhatsApp, al aceptarlo el comercio. El pedido recién creado no alcanza, porque puede abandonarse, rechazarse o vencer. Solo el pago aprobado tampoco, porque dejaría fuera las ventas que se cobran al entregar; por eso viaja `estado_pago`. Una anulación posterior no se informa.

### Ingresos inválidos
- El observador actúa al terminar la respuesta: 401 es `credenciales` y 429 es `bloqueado`. Otros códigos se ignoran. No modifica la respuesta ni `sso-back`.
- El primer intento de una ventana (5 min, configurable) se envía de inmediato. Los siguientes solo se cuentan y al cerrar la ventana sale un resumen. Máximo dos eventos por ventana, para todo el proceso, sin guardar usuarios ni IP.
- El temporizador usa `unref()`. Al reiniciar se pierde el conteo pendiente.
- Cubre el ingreso local. El rechazo de un ingreso con Google no está incluido.

### Fuera de este punto
Bajas de categorías y productos, cambios de promociones o cupones (alteran el precio final, pero no el de lista) y reporte de errores del back (`capturarErroresGlobales`, `capturarConsoleError`): no se pidieron. El reporte de errores puede sumarse después, revisando antes que los mensajes no contengan datos personales.

### Demo
- `tienda-demo/backend`: dependencia `file:../../express-greenborn-sgi-eventos`, `crearAvisosSgi` conectado y `.env.example` con `SGI_EVENTOS_URL` y `SGI_EVENTOS_API_KEY` sin valores reales.
- Simulador local del SGI, un script aparte (puerto 4311): acepta `POST /eventos` con una clave de prueba, guarda en memoria y los muestra en `GET /eventos`. La demo apunta a él; nunca al SGI real.
- El recorrido documentado dispara cada fila de la tabla y repite una compra con el simulador apagado.

---

## 3.16 PWA (tienda instalable)

Pedido del usuario (25/12/2026): tener disponible todo lo referente a PWA, que el cliente de la plataforma (el comerciante) pueda definir si su tienda está disponible como PWA y que se le ofrezca esa opción.

### Lo que hacen los paquetes (leído en su código)
- `vue-greenborn-pwa` 0.2.1: plugin de Vite (manifest **de compilación**), `iniciarSw` (precache, `SKIP_WAITING`, share target y, **por defecto, `NetworkFirst` para todo `/api/`**), `registrarSW`, `useInstalacionPwa` (solo `beforeinstallprompt`), `GbPwaBanner` y CLI de íconos con `sharp`. No trae: ayuda para iOS, memoria del rechazo, pantalla sin conexión, baja del service worker ni íconos en ejecución. No tiene tests.
- `useAutoUpdatePwa` (`sso-front`): no registra el service worker; detecta por `version.json` o `onNeedRefresh`, y activa y recarga con `aplicarActualizacion()`.
- `vue-greenborn-notificaciones` 0.1.0: suscripción y listeners `push` y `notificationclick`; al tocar el aviso abre una sola URL fija.

### Quién decide
| Clave | Nivel | Quién | Efecto |
|---|---|---|---|
| `modulos.pwa` | Fija | Quien despliega | Si la tienda puede ser PWA |
| `pwa.activa` | Editable | Comerciante (panel o configuración inicial) | Enciende o apaga |
| `pwa.ofrecerInstalacion` | Editable | Comerciante | Muestra u oculta la invitación a instalar |
| `pwa.nombreCorto`, `pwa.iconoImagenId`, `pwa.colorFondo` | Editable | Comerciante | Cómo se ve instalada |
| `pwa.diasSinReofrecer`, `pwa.push` | Fija | Quien despliega | Frecuencia de la invitación; push |

El estado **efectivo** es `modulos.pwa` y `pwa.activa` y hay ícono y hay HTTPS o `localhost`. `GET /config` entrega solo `pwa: { activa (efectiva), ofrecerInstalacion, diasSinReofrecer, push }`. El panel, en Configuración, muestra el interruptor «Disponible como aplicación instalable», la carga del ícono, una vista previa y el motivo si no puede encenderse.

### Manifest e íconos
- El back arma `/manifest.webmanifest` con la configuración publicada: `name` = `marca.nombre`, `short_name` = `pwa.nombreCorto` (o `marca.nombre` si es `null`, con condicional explícito), `lang` = `region.locale`, `theme_color` = `tema.colorPrimario`, `background_color` = `pwa.colorFondo`, `display: standalone`, `id` y `scope` `/`, `start_url` `/?origen=pwa`. v1 supone la tienda en la raíz del dominio.
- Íconos PNG desde el ícono o el logo: 192 y 512 `any`, 192 y 512 `maskable` (80 % sobre el color de fondo) y 180 opaco para iOS. Se generan con la función nueva del paquete PWA (`sharp`, ya presente por `imagenes`), se guardan en caché y la URL lleva `?v=` según la imagen.
- El generador de HTML estático (3.20) agrega `rel="manifest"` y `apple-mobile-web-app-title` solo si está activa; `theme-color` y `apple-touch-icon` van siempre (3.18). El anfitrión sirve la carpeta pública con las reglas de 3.20 y no deja que Vite genere otro manifest (`pwa: { manifest: false }`).
- Manifest, `/sw.js` y `offline.html` van con `Cache-Control: no-cache`. `tienda.pwa({ swFile })` se monta **antes** de los estáticos.
- En Android, un cambio de nombre o ícono puede tardar en verse en la app ya instalada; en iOS hay que reinstalarla.

### Service worker y caché
El proyecto compila su `sw.js` con `iniciarSw(self, { manifest: self.__WB_MANIFEST, apiCache: false, extender })`, sin share target.

| Recurso | Estrategia |
|---|---|
| JS, CSS y fuentes con hash de la tienda pública | Precache |
| `offline.html` | Se guarda al instalar el service worker, desde el servidor, con la marca |
| Navegaciones (HTML) | Siempre red; sin conexión, `offline.html` |
| Código del panel | Fuera del precache (`globIgnores` sobre sus chunks) |

**Jamás se guarda:** nada de `/api/` (configuración, catálogo, precios, stock, carrito, checkout, pedidos, cuenta, panel, login), ninguna petición con `Authorization`, `X-Carrito-Token` o `X-Pedido-Token`, ningún método distinto de GET, imágenes (incluidos comprobantes), HTML, ni recursos de otros orígenes (Mercado Pago). Las fotos quedan solo en la caché HTTP normal del navegador. El precache no incluye `*.html`, porque perdería los metadatos de 3.7.

### Oferta de instalación
- Aviso no bloqueante «Instalá la app de {marca}», con «Instalar» y «Ahora no». Condiciones: activa, `ofrecerInstalacion`, no instalada, sin rechazo vigente y fuera de carrito, checkout, pedido, ingreso y panel. No tapa el aviso de cookies.
- «Ahora no», o cancelar el diálogo del navegador, se guarda en `localStorage` y no se repite por `diasSinReofrecer` días. Queda una entrada permanente «Instalar app» en el pie o menú.
- El evento `beforeinstallprompt` se captura al arrancar, solo si está activa.
- **iOS** (incluido iPad que se presenta como Mac), sin modo `standalone`: «Instalar» abre las instrucciones «Compartir → Agregar a inicio». No se afirma que quedó instalada.
- Otros navegadores sin el evento, incluidos los internos de redes sociales: no se muestra nada.

### Sin conexión
- Al navegar sin red se ve `offline.html`, con botón de reintento.
- Con la app abierta, `AvisoSinConexion` informa y deshabilita comprar y pagar. No se encolan pedidos ni se reintentan solos.

### Actualización
- `registrarSW` avisa; `useAutoUpdatePwa` (con `autoApplyOnHidden: false`) aplica. El aviso «Hay una versión nueva» no aparece durante el checkout.
- La demo genera `version.json` al compilar, para detectar versiones en apps que quedan abiertas.
- Si falla la carga de un chunk tras un despliegue, se recarga una vez y se registra.

### Desactivación de una PWA ya instalada
1. `/sw.js` pasa a entregar el service worker de baja: toma el lugar del anterior, borra sus cachés y se desregistra, sin forzar recargas.
2. La app, al leer `pwa.activa: false`, desregistra el `/sw.js`, borra las cachés `workbox-precache*` y `tienda-*` y anula la suscripción push. No toca carrito, sesión ni cachés ajenas.
3. El manifest responde 404 y deja de ofrecerse.

El ícono **no se puede quitar** desde la web: queda en el dispositivo y abre la tienda normal. El panel lo advierte al confirmar. Un dispositivo sin conexión se actualiza al reconectarse. Volver a encenderla funciona sin pasos extra.

### Push (opcional, apagado por defecto)
- Solo clientes con sesión, para cambios de estado de sus pedidos. El permiso se pide al tocar un botón en «Mi cuenta» o en el pedido, nunca al cargar. En iOS exige la app instalada.
- Depende de la PWA activa: usa el mismo service worker (`extender` + `registrarPushListener`). Al cerrar sesión se anula la suscripción.
- El back lo envía desde `alEvento`, compuesto con los demás avisos, con `userField: 'user'` y el código del pedido; al tocarlo abre `/cuenta/pedidos`.

### HTTPS y demo
- Fuera de `localhost`, service worker, instalación y push exigen HTTPS. Probar en un teléfono requiere un túnel o servidor de pruebas.
- `npm run demo:pwa` compila el front y lo sirve **el back en el puerto 5175** (un solo origen, con `tienda.pwa()` y el middleware de `tienda.estatico()`, 3.20), porque `vite dev` no registra el service worker. La demo trae un logo de ejemplo y arranca con `pwa.activa: true` en una de las tres configuraciones; en las otras se enciende desde el panel.
- Sin claves VAPID en `.env`, la demo deja el push apagado y lo dice en el log.
---

## 3.17 Caché del catálogo y búsqueda en memoria

Requisito del usuario: la caché responde **todas** las consultas públicas de productos (listado, filtros, orden, búsqueda, sugerencias, ficha, categorías, marcas y atributos; los datos SEO quedan fuera por el pedido posterior de 3.20), pero **siempre** es un reflejo de la base: cuando se actualiza la base, se actualiza la caché.

### Diseño

- `src/catalogo/cache.js` arma un **snapshot** del catálogo público desde la base: productos publicados, variantes activas, categorías visibles, marcas activas, atributos, imágenes y precios de cada lista de precios. El snapshot se guarda en `ctx.cache` (`greenborn-memory-cache`) sin TTL.
- `greenborn-busqueda-memoria` indexa nombre, marca, SKU y código de barras dentro del mismo snapshot.
- **Carga:** en la primera consulta, o después de reiniciar el proceso.
- **Actualización:** cada escritura avisa con un evento (`catalogo.cambiado` o `precios.cambiados`) **después del commit**; el aviso reemplaza el snapshot entero desde la base. Una escritura dentro de una transacción ajena avisa cuando quien la abrió confirma (nunca antes).
- **Fallo de la recarga:** se registra el error con `logger.error`, se reintenta una vez y, si vuelve a fallar, la caché queda vacía: la próxima consulta carga desde la base y, si sigue fallando, responde el error.
- **Escrituras concurrentes:** si llega otra escritura mientras se carga, el resultado en curso no se guarda.
- **Vigencia de promociones:** el snapshot guarda la próxima fecha de inicio o fin. Al llegarla, se recarga: el precio cambia sin ninguna escritura.
- **Sin exponer borradores ni stock exacto:** el snapshot solo tiene productos publicados y variantes activas; la respuesta sigue dando solo `disponibilidad`.
- **Escrituras:** siempre van a la base; la caché no se usa para escribir.
- **Checkout, carrito, pedidos y pagos** no usan la caché: validan stock y precio contra la base dentro de su transacción.

### Puntos que actualizan la caché

| Escritura | Dónde se avisa | Evento |
|---|---|---|
| Producto: alta, edición, cambio de estado, baja | `rutas/catalogo.js` (`registrar`) | `catalogo.cambiado` |
| Variante: alta, edición, baja | `rutas/catalogo.js` | `catalogo.cambiado` |
| Imágenes de producto: alta, edición, baja | `rutas/catalogo.js` | `catalogo.cambiado` |
| Marcas, categorías, atributos y sus valores (ABM) | `rutas/catalogo.js` (hooks después del commit) | `catalogo.cambiado` |
| Importación CSV de productos | `servicios/importacion.js` | `catalogo.cambiado` y `precios.cambiados` |
| Ajuste de stock desde el panel | `rutas/stock.js` | `catalogo.cambiado` |
| Reserva, liberación y consumo de stock (checkout, pedidos, expiración) | `servicios/stock.js` (`cambiarStock`), después del commit de la transacción que lo llama | `catalogo.cambiado` |
| Precio: alta, edición, baja | `rutas/precios.js` | `precios.cambiados` |
| Precios masivos y revertir lote | `precios/masivo.js` | `precios.cambiados` |
| Listas de precios: alta, edición, baja | `rutas/precios.js` | `precios.cambiados` |
| Promociones: alta, edición, baja | `precios/promociones.js` | `precios.cambiados` |
| Medios de pago (ABM), porque muestran precios por medio | `contenidos/crud.js` (hooks después del commit) | `precios.cambiados` |
| Inicio o fin de vigencia de una promoción | Sin escritura: el snapshot se recarga en esa fecha | — |

### Límites conocidos

- La caché vive en el proceso (v1 = una sola instancia). Con varias instancias, cada una tiene su copia y solo se entera de sus propias escrituras.
- Un cambio hecho directo en la base (SQL manual, scripts) no avisa: la caché lo verá en la próxima recarga.
- Hay una ventana corta: la respuesta de un checkout puede salir antes de que termine la recarga, y una consulta en ese instante puede ver el estado anterior.
- La lista de precios de un cliente autenticado se lee en cada consulta con `clientes.listaPrecioDe`. Es la única lectura de la base en una consulta pública.
- Pruebas: `test/cache.test.js` (cada escritura se refleja en la respuesta pública, la reserva se ve solo después del commit, la vigencia por fecha, consultas sin leer la base y reintento ante fallo de recarga) y `test/catalogo.test.js`.

---

## 3.18 Metatags para redes sociales

Requisito del usuario: los metatags de Open Graph y de redes sociales son **muy importantes**. Deben estar siempre presentes, y el comerciante debe poder cargar desde el panel todos los datos de su tienda, incluida la imagen principal, con un recorte opcional antes de guardar.

### Etiquetas obligatorias
| Grupo | Etiquetas | Regla |
|---|---|---|
| Open Graph | `og:title`, `og:description`, `og:url`, `og:type` (`website` o `product`), `og:site_name`, `og:locale` (p. ej. `es_AR`) | Siempre presentes |
| Imagen OG | `og:image`, `og:image:width` (1200), `og:image:height` (630), `og:image:alt` | Declarar dimensiones y texto alternativo |
| Twitter/X | `twitter:card` (`summary_large_image`), `twitter:title`, `twitter:description`, `twitter:image`, `twitter:site` (si hay usuario cargado) | `twitter:site` es la única opcional, y solo se omite si el comerciante no la cargó |
| Generales | `description`, `link rel="canonical"`, `theme-color` | Siempre presentes |
| Ficha de producto | `product:price:amount`, `product:price:currency` | Solo en la ficha; el precio sale del servidor (3.6) y respeta `venta.mostrarPrecios` |
| Íconos | favicon y `apple-touch-icon` | Derivados del logo o del ícono de la PWA (3.16) |

### HTML estático (diseño en 3.20)
- Las etiquetas van en un archivo HTML por URL, generado en la carpeta pública y servido por nginx sin pasar por Node. Nada de esto queda en memoria. Los rastreadores de redes sociales no ejecutan JavaScript, así que el front no las genera. La definición por tipo de página está en 3.20, D.
- El generador arma el `<head>` a partir de una **cadena explícita de valores**, en este orden: valor propio de la página (producto, categoría, página de contenido) → valor general de la tienda (`tienda_configuracion`) → valor de `tienda.config.js` → texto fijo mínimo. Si ninguno tiene contenido, la etiqueta no se emite con valor vacío: el último escalón nunca está vacío.
- Cada página indexable tiene su propia canónica, `og:url` y `og:type`. Las privadas, la búsqueda y el 404 llevan `noindex`, sin canónica ni `og:url`. Un producto inexistente no tiene archivo: responde 404 y no emite metatags de producto.

### Campos editables en el panel
- Nombre de la tienda, título SEO, descripción SEO.
- Imagen principal para compartir: 1200x630, con recorte opcional antes de guardar. El helper de redimensión y optimización sin pérdida visible es exportable (`express-greenborn-imagenes` y su par de front) y lo usan todas las imágenes de la tienda.
- Logo, redes sociales y usuario de Twitter/X (`@usuario`, validado).
- Campos declarados en `config/editable.js`; la API no acepta claves fuera de la lista.

### Seguridad y escapado
- Todos los valores se escapan para atributos HTML (`&`, `<`, `>`, `"`, `'`). Las URL se validan como HTTPS (o `localhost`) antes de emitirse.
- La descripción se recorta a un largo fijo (p. ej. 160 caracteres) sin cortar palabras, sin HTML.
- Nunca se emite JSON-LD ni metatags con datos personales o de pedidos.

### Pruebas
- Test que verifica la presencia y el valor de las etiquetas obligatorias en inicio, listado de productos, ficha y páginas de contenido, leyendo el HTML crudo (sin ejecutar JS).
- Test de escapado con valores que contienen comillas, `<script>` y `&`.
- Test de que ninguna etiqueta obligatoria queda con valor vacío, incluso con la configuración mínima.

### Fase y criterio de aceptación
- Fase: 4G (back: `express-greenborn-tienda/src/estatico/`, `src/config/editable.js`) y 5H (front: `ConfiguracionVista` en `vue-greenborn-tienda`), según 3.9.
- Aceptación: en la demo, compartir la URL de la ficha en un rastreador de prueba muestra título, descripción e imagen 1200x630 del producto; cambiar la imagen principal desde el panel se refleja en el HTML servido sin recompilar; ninguna etiqueta obligatoria aparece vacía.

## 3.19 Imágenes: recorte y optimización

### Paquetes (hecho el 25/12/2026, sin publicar ni commitear)
- `express-greenborn-imagenes` 0.3.0: `optimizarImagen` (también en el subpath `./optimizar`, sin Express ni base). `guardar` y `guardarDesdeUrl` la usan para todas las imágenes y miniaturas; aceptan `recorte` `{x,y,ancho,alto}` (píxeles del original ya orientado según EXIF) y `conservarOriginal`. PNG/GIF se guardan sin pérdida; las fotos, con calidad 90. Alcance de "sin pérdida de calidad": ver su README.
- `vue-greenborn-image-editor` 0.2.0: `GbImageCropper` (recorte opcional, táctil y teclado, relación configurable; no modifica la imagen, devuelve coordenadas).
- Referencia analizada: `profesionales.top` recorta en el navegador con canvas propio (arrastre y zoom, sin librerías) y sube un JPEG 0,9 que `sharp` reprocesa. Acá se envía el original y recorta el servidor, para no recomprimir dos veces.

### Integración en la tienda (pendiente)
- [ ] Subir el rango de `@greenborn/express-greenborn-imagenes` en `express-greenborn-tienda` a `^0.3.0` (`^0.2.0` no lo incluye) y correr sus pruebas.
- [ ] Rutas de subida (producto y `POST` de imagen de contenidos, ambas con `express.raw`): aceptar el recorte opcional en la query (`?x=&y=&ancho=&alto=`, los cuatro o ninguno; enteros) y pasarlo como `recorte` a `guardar`. `RECORTE_INVALIDO` debe llegar como 400 (hoy `guardarArchivo` ya conserva el código; la ruta de contenidos, verificar).
- [ ] Definir medidas y relación por destino (producto, categoría, marca, banner, banner móvil, logo, imagen principal de 3.18) y pasarlas por `medidas`.
- [ ] Panel: antes de subir, mostrar `GbImageCropper` (en un modal de `vue-greenborn-modal-manager`) con la relación del destino; enviar el archivo original y las coordenadas. Sumar `@greenborn/vue-greenborn-image-editor` `^0.2.0` a `vue-greenborn-tienda` e importar su `style.css`.
- [ ] Ajustar el límite de subida (8 MB hoy) a fotos de celular, ya que se envía el original.
- [ ] Decidir si se activa `conservarOriginal` (permite recortar de nuevo; ocupa disco y guarda EXIF/GPS, que nunca se sirve). Sin él, volver a recortar exige subir otra vez el archivo.
- [ ] Demo: subir una foto con y sin recorte y comprobar el resultado.

## 3.20 Tarjeta de producto en móvil y HTML estático con metatags

Pedido del usuario (25/12/2026): que un subagente Opus analice el diseño móvil de la tarjeta de producto y la correcta definición de los metatags. Nada referente a metatags debe estar en memoria: el sitio genera en una carpeta pública un HTML estático y ultraoptimizado, que nginx o el servidor de desarrollo sirven de la forma más directa posible.

Análisis hecho leyendo el código, sin navegador ni nginx: las medidas son cálculos sobre el CSS de Bootstrap y la configuración de nginx es una propuesta. Ambas se verifican al implementar.

### A. Tarjeta en móvil: estado actual
A 360 px, el listado usa dos columnas: `(360 - 24 de márgenes - 8 de separación) / 2` = 164 px por tarjeta y unos 146 px de texto.

| # | Hallazgo | Dónde | Consecuencia |
|---|---|---|---|
| T1 | La tarjeta no muestra transferencia, cuotas ni precio sin impuestos: dependen de `detalle`, que no se pasa. La API ya los envía en cada ítem | `TarjetaProducto`, `PrecioProducto` | Falta información de compra y, según el criterio legal (P17), puede faltar un dato exigido |
| T2 | "Agregar" (`btn-sm`) mide unos 31 px de alto y el enlace del nombre, una línea | `TarjetaProducto` | Áreas táctiles por debajo de los 44 px buscados |
| T3 | Nombre sin límite de líneas; tachado, precio y promoción en la misma línea | ambos | Precios desalineados entre vecinas; la etiqueta salta de línea según el importe |
| T4 | La imagen se ajusta con `cover` y `ImagenTienda` no permite cambiarlo | `ImagenTienda` | Se recortan productos altos o anchos |
| T5 | Al cargar, `EstadoCarga` reemplaza toda la grilla por un indicador bajo | `ListadoVista`, `InicioVista` | Salto de diseño al llegar los datos y al paginar. La imagen en sí ya reserva su lugar (`aspect-ratio`) |
| T6 | Ninguna imagen es prioritaria y `fraccion` es siempre 0,5 | ídem | Las primeras fotos esperan al observador; en escritorio se baja una miniatura mayor que la necesaria |
| T7 | "Agregar" no dice qué producto agrega; tachado sin texto para lectores de pantalla; el botón se deshabilita y pierde el foco | ambos | Accesibilidad |
| T8 | Al agregar se abre el carrito lateral | `TarjetaProducto` | En móvil tapa el listado en cada producto |

### B. Tarjeta en móvil: diseño
Orden vertical, de mayor a menor importancia para decidir:

1. **Imagen 1:1**, `contain` sobre fondo blanco. Encima, una sola etiqueta: "Sin stock" (con la foto atenuada) o, si hay, la promoción.
2. **Marca**, 12 px, una línea con puntos suspensivos.
3. **Nombre**, 14 px, máximo dos líneas y siempre dos líneas de alto. El texto completo queda en el DOM.
4. **Precio anterior** tachado, 12 px, en su propia línea.
5. **Precio final**, 18 a 20 px, negrita: es el elemento dominante. "Desde" va en la línea superior, no al lado.
6. **Mejor precio por medio**, 13 px: "$ X con Transferencia". Solo si es menor que el final; el nombre sale del medio, no es fijo.
7. **Cuotas**, 12 px: el primer `texto_cuotas` no vacío.
8. **Precio sin impuestos nacionales**, 12 px, si `precios.mostrarSinImpuestos`.
9. **"Últimas unidades"** como texto, no solo color.
10. **Botón** de ancho completo y 44 px de alto, alineado abajo.

| Archivo (`vue-greenborn-tienda/src/`) | Cambio |
|---|---|
| `componentes/PrecioProducto.vue` | `detalle` pasa a `variante`: `'simple'`, `'tarjeta'` o `'ficha'`. `'tarjeta'` muestra los puntos 4 a 8. Textos ocultos "Precio anterior" y "Precio actual" |
| `componentes/TarjetaProducto.vue` | Orden anterior; `stretched-link` en el nombre, para que toda la tarjeta sea tocable con **un solo enlace**, y el botón por encima (`position: relative; z-index: 2`); se quita el enlace duplicado de la imagen. Props nuevas `prioritaria`, `fraccion` y `nivel` (encabezado `h2` o `h3`). Botón con `aria-label="Agregar {nombre} al carrito"` y `aria-disabled` en lugar de `disabled` mientras agrega, ignorando otros toques |
| `componentes/ImagenTienda.vue` | Pasa `ajuste` y `prioritaria` a `GbImagen`, que ya los admite |
| `componentes/GrillaProductos.vue` (nuevo) | Lista (`role="list"`) usada por inicio y listado. Marca prioritarias las primeras 2 en móvil (4 en escritorio), solo en la primera grilla, y calcula `fraccion` según las columnas |
| `componentes/EsqueletoTarjeta.vue` (nuevo) | Mismo alto que la tarjeta. Durante la carga se muestran tantos como `por_pagina`; al paginar se conserva la grilla anterior atenuada con `aria-busy`. Sin animación si `prefers-reduced-motion` |
| `estilos/base.css` | Clases `tienda-grilla`, `tienda-tarjeta__*`. Sin estilos en línea |
| `tienda/vistas/{InicioVista,ListadoVista}.vue` | Usan `GrillaProductos` |

```css
.tienda-grilla { display: grid; gap: .5rem; grid-template-columns: repeat(auto-fill, minmax(min(100%, 9.5rem), 1fr)); }
@media (min-width: 768px) { .tienda-grilla { gap: 1rem; grid-template-columns: repeat(auto-fill, minmax(12.5rem, 1fr)); } }
.tienda-tarjeta__nombre { font-size: .875rem; line-height: 1.3; min-height: 2.6em; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; }
.tienda-tarjeta__precio { font-size: clamp(1.125rem, 5vw, 1.25rem); font-weight: 700; }
.tienda-tarjeta__accion { min-height: 2.75rem; position: relative; z-index: 2; }
```
La grilla da dos columnas a 360 px y pasa a una a 320 px o si el usuario agranda el texto, sin desplazamiento horizontal. El enlace extendido y `overflow: hidden` van en elementos distintos, o el recorte del nombre anularía el área tocable.

- **Al agregar:** desde la tarjeta no se abre el carrito en móvil. El botón muestra "Agregado" 2 s, un `role="status"` lo anuncia y el contador se actualiza. Desde la ficha sigue igual.
- **Con varias variantes:** "Elegir opciones" en lugar de "Ver detalle". Sin stock: "Ver detalle". Modo catálogo o consulta: "Consultar".
- Los `slots` `imagen` y `pie` se conservan.

### C. Metatags: estado actual
Defectos de `src/rutas/seo.js` (F3D), además de generar en cada petición:

| # | Hallazgo |
|---|---|
| M1 | El catálogo en memoria (3.17) guarda `seo_titulo`, `seo_descripcion` y alimenta `paraSeo` y el sitemap: contradice el pedido |
| M2 | `seo_titulo` se carga en el panel, pero `paraSeo` no lo devuelve: nunca llega al HTML |
| M3 | Una categoría o ruta inexistente responde **200** con metadatos generales y canónica propia. Solo productos y páginas dan 404 |
| M4 | Carrito, checkout, cuenta y panel salen indexables y con canónica |
| M5 | Faltan `og:site_name`, `og:locale`, medidas y alt de la imagen, Twitter, precio e imagen de respaldo |
| M6 | Con variantes de distinto precio, el JSON-LD publica el menor como precio único |
| M7 | `robots.txt` bloquea **`/api/`**. Un buscador que ejecuta JS no puede leer `/api/tienda/config`: la SPA muestra su pantalla de error **en lugar del contenido**. Hay que permitir las lecturas públicas |
| M8 | En el front, el plugin fija `document.title` con el nombre de la tienda al iniciar, y pisa el título correcto del HTML |
| M9 | La canónica no cambia al navegar dentro de la SPA. Algunos navegadores usan esa URL al compartir: se compartiría la página de entrada |

### D. Metatags: definición por página
Comunes a toda página indexable, en este orden y antes de scripts y estilos: `charset`, `viewport`, `title`, `description`, `robots` (`index, follow, max-image-preview:large`), `canonical`, Open Graph, Twitter, `theme-color`, íconos, etiquetas de PWA (3.16), `link rel="license"` (3.21) y JSON-LD. `<html lang>` sale de `region.locale`.

| Página | `title` | `description` | `og:type` | Imagen | JSON-LD |
|---|---|---|---|---|---|
| Inicio | `seo.titulo`; si no, marca | `seo.descripcion`; si no, `textos.inicio`; si no, "Tienda en línea de {marca}" | `website` | Principal de la tienda | `Organization` (logo, contacto, redes) y `WebSite` |
| `/productos` | "Productos \| marca" | General de la tienda | `website` | Principal | `BreadcrumbList` |
| Categoría | "{categoría} \| marca" | Su descripción; si no, "{categoría} en {marca}" | `website` | La de la categoría; si no, principal | `BreadcrumbList` |
| Producto | `seo_titulo` o nombre, y marca | `seo_descripcion`; si no, descripción sin Markdown; si no, nombre y marca | `product` | Principal del producto; si no, principal | `Product` y `BreadcrumbList` |
| Página de contenido | "{título} \| marca" | Comienzo del contenido | `article` | Principal | `BreadcrumbList` |
| `/arrepentimiento` | Texto propio | Texto propio | `website` | Principal | - |
| `/buscar`, privadas y 404 | Texto propio | General | `website` | Principal | Ninguno. `noindex`, sin canónica ni `og:url` |

- **`og:title`** va sin el sufijo de la marca, que ya está en `og:site_name`. `og:locale` usa guion bajo (`es_AR`).
- **Canónica:** `marca.urlPublica` + ruta, sin parámetros ni barra final. Filtros, orden y páginas del listado comparten la canónica de su listado; los productos se descubren por el sitemap.
- **Producto:** `product:price:amount` (punto decimal, sin separador de miles), `product:price:currency`, `product:availability` y `product:brand`. Sin precio (a consultar, o `mostrarPrecios: 'registrados'`) no se emite ningún dato de precio, ni en etiquetas ni en JSON-LD ni en el cuerpo.
- **Oferta del JSON-LD:** un solo precio, `Offer`; precios distintos, `AggregateOffer` con `lowPrice`, `highPrice` y `offerCount`. Con promoción con fin, `priceValidUntil`. Sin calificaciones ni reseñas: no existen en v1.
- `license`, `usageInfo` y `creditText` (3.21) son propiedades de obras creativas: van en el nodo `WebSite` o `WebPage`, **no** en `Product`.
- **Imagen para compartir:** JPEG de 1200x630 en `/compartir/<imagen_id>.jpg`, objetivo menor a 300 KB. JPEG y no WebP, por compatibilidad con los lectores de enlaces. La de la tienda sale del recorte de 3.18. La de producto entra **entera sobre fondo blanco**, porque recortar una foto cuadrada a esa relación corta el producto. Requiere sumar a `optimizarImagen` el ajuste `'rellenar'` con `fondo` (hoy solo tiene `contener` y `recortar`). Solo se publican imágenes de acceso público.
- Último respaldo: una imagen neutra incluida en el paquete. El panel avisa si la tienda la está usando.

### E. Generación: principios
1. **Un archivo por URL, igual para todos.** Sin detectar rastreadores ni datos de sesión.
2. **Node no participa al servir.** El pedido de una página no toca Express, la base ni la caché.
3. **Nada de metatags en memoria.** El generador lee la base por lotes, escribe y descarta. En memoria solo quedan ids pendientes y un indicador de pasada completa. No usa `ctx.cache`.
4. **La base es la única fuente.** La carpeta se puede borrar y regenerar entera.
5. **Comparar antes de escribir.** Si el contenido es idéntico no se toca el archivo: se conservan `ETag` y `Last-Modified`.

Para cumplir el punto 3 se quitan `seo_titulo` y `seo_descripcion` del catálogo en memoria y de la respuesta pública de la ficha, y `paraSeo` y `slugsPublicados` del servicio. Las claves `seo.*` editables no entran en `configuracion.publica()` ni en `GET /config`: solo las leen el generador y el panel.

### F. Archivos generados
Carpeta `publico/`, única raíz de nginx, exclusiva de la tienda y fuera de git:

| Archivo | URL |
|---|---|
| `index.html`, `productos.html`, `arrepentimiento.html` | `/`, `/productos`, `/arrepentimiento` |
| `producto/<slug>.html`, `categoria/<slug>.html`, `paginas/<slug>.html` | Ficha, categoría y contenido |
| `buscar.html` | `/buscar`, `noindex` |
| `_app.html` | Rutas privadas (`/carrito`, `/checkout`, `/pedido/*`, `/cuenta/*`, `/login*`, `/registro`, `/admin/*`), `noindex` |
| `404.html` | Lo que no existe, con código 404 |
| `compartir/<imagen_id>.jpg` | Imágenes para redes |
| `sitemap*.xml`, `robots.txt`, `llms.txt` | Ver 3.21 |
| `assets/*`, favicon | Copiados de la compilación de Vite |
| `<archivo>.gz` y `.br` | Copias precomprimidas de HTML, XML, TXT, JS y CSS, con `node:zlib` |

- No se copian `sw.js`, `manifest.webmanifest`, `offline.html` ni `/pwa/`: los atiende el back (3.16) y un archivo estático los taparía (R15).
- **Contenido del HTML:** etiquetas, JSON-LD, los `<script type="module">` y `<link>` de Vite y, dentro de `#app`, un cuerpo breve sin JS: migas, `h1`, imagen con `srcset`, precio, disponibilidad y descripción en la ficha; hasta 24 enlaces a productos (sin precio) en inicio, listado y categorías. Vue lo reemplaza al montar. Muestra algo antes de que cargue la app, sirve a lectores sin JS y respalda el JSON-LD con contenido visible.
- Sin estilos ni scripts en línea, para no aflojar la CSP. Objetivo: menos de 14 KB comprimido por página.
- **Plantilla:** el `index.html` del proyecto lleva las marcas `<!--tienda:head-->` y `<!--tienda:cuerpo-->`, en lugar de los reemplazos por expresión regular actuales. Si falta una marca, o la plantilla trae su propio `title` o descripción, la publicación falla con un mensaje claro.

### G. Cuándo se regenera
| Cambio | Aviso | Alcance |
|---|---|---|
| Producto, variante o imagen: alta, edición, publicación, baja | `catalogo.cambiado` con `producto_id` | Su ficha, sus categorías y ancestras, `/productos`, inicio y sitemap de productos |
| Categoría o marca | `catalogo.cambiado` | Completa: aparecen en migas y JSON-LD |
| Precio individual | `precios.cambiados` con `variante_ids` | Las fichas afectadas |
| Precio masivo, lista, promoción, importación | `precios.cambiados` | Completa |
| Inicio o fin de una promoción | Tarea periódica, cada minuto | Completa, si alguna fecha cayó desde la revisión anterior |
| Stock | `catalogo.cambiado` con `variante_ids` | La ficha. Solo se escribe si cambió entre disponible y agotado |
| Página de contenido | Evento nuevo `contenidos.cambiado` | La página y su sitemap |
| Configuración | `configuracion.cambiada` | Completa |
| Compilación nueva del front | Script de publicación | Completa |
| Arranque del back | - | Completa en segundo plano: recupera lo que faltó por una caída |

- Hoy `stock.js`, precios y promociones avisan con `{}`. Se agregan los ids donde se conocen; sin ids, la pasada es completa.
- El oyente **solo encola**: no demora la respuesta del panel ni del checkout. Los avisos se agrupan 1 s, con espera máxima de 10 s, y hay una sola pasada a la vez.
- La pasada va por lotes y cede el control entre ellos, porque `better-sqlite3` es sincrónico.
- **Obsoletos:** cada pasada compara los nombres de `producto/`, `categoria/` y `paginas/` con los slugs publicados y borra los que sobran con sus copias comprimidas. Cubre bajas, despublicaciones y cambios de slug sin guardar historial. Los borrados van **antes** que las escrituras. Si falla la lectura de la base, no se borra nada.
- Un cambio de slug deja la URL anterior en 404. La redirección 301 exige guardar los slugs viejos: fuera de v1.
- Ventana normal: unos segundos entre el cambio y el HTML. La SPA muestra el precio de la API y el checkout valida contra la base, así que nunca se cobra el valor del HTML.

### H. Escritura, seguridad y fallos
- **Atómica:** archivo temporal en la misma carpeta y `rename`. Primero `.gz` y `.br`, después el HTML; al borrar, al revés.
- **Rutas:** el slug debe cumplir `^[a-z0-9]+(-[a-z0-9]+)*$` y 210 caracteres como máximo, aunque venga de la base; el `imagen_id`, formato UUID. Además, la ruta resuelta debe quedar dentro de `publico/` y no atravesar enlaces simbólicos. Lo que no cumple se registra y se omite.
- **Carpeta equivocada:** el generador deja un archivo `.tienda-estatico` y se niega a trabajar en una carpeta con contenido que no lo tenga. Evita borrar datos ajenos por un error de configuración.
- **Escapado:** texto y atributos con `& < > " '`; en JSON-LD se escapa `<`; URL solo `https` (o `localhost`). La descripción se corta por palabra, sin partir caracteres.
- **Fallos:** se conserva el HTML anterior, se registra y se reintenta con espera creciente. Un producto con error no frena a los demás. `GET /admin/estatico` muestra la última pasada, los pendientes y los errores; `POST /admin/estatico/regenerar` la relanza (`tienda_configuracion.ver` y `.editar`).
- **Dos procesos a la vez** (script y servidor): archivo de bloqueo con PID, que se descarta si el proceso ya no existe.

### I. Compilación de Vite
`estatico.publicar({ compilado })`, que el proyecto expone como `npm run estatico:publicar`:

1. Verifica la plantilla y copia `assets/` a `publico/` **sin borrar los anteriores**.
2. Guarda la plantilla en una carpeta de trabajo no pública. El servidor usa siempre esa copia, nunca un `dist/` a medio compilar.
3. Regenera todo el HTML y precomprime.
4. Borra los assets sin uso con más de 30 días. Las pestañas y PWA abiertas siguen cargando sus módulos.

`npm run estatico:regenerar` hace solo el paso 3. La compilación de Vite no debe apuntar a `publico/`: `emptyOutDir` la vaciaría.

### J. nginx
```nginx
server {
  root /var/www/tienda/publico;
  gzip_static on;                 # y brotli_static on, si está el módulo
  error_page 404 /404.html;

  location ^~ /api/ { proxy_pass http://127.0.0.1:4310; include proxy_params; }
  location ~ ^/(sw\.js|manifest\.webmanifest|offline\.html|pwa/.*)$ { proxy_pass http://127.0.0.1:4310; include proxy_params; }

  location ^~ /assets/ {
    try_files $uri =404;
    include snippets/tienda-seguridad.conf;
    add_header Cache-Control "public, max-age=31536000, immutable";
  }
  location ^~ /compartir/ {
    try_files $uri =404;
    include snippets/tienda-seguridad.conf;
    add_header Cache-Control "public, max-age=2592000";
  }
  location ~ /\.(?!well-known) { return 404; }
  location = / { try_files /index.html =404; include snippets/tienda-html.conf; }
  location ~ ^/(carrito|checkout|pedido|cuenta|login|login-redirect|registro|admin)(/|$) {
    try_files /_app.html =404; include snippets/tienda-html.conf;
  }
  location ~ \.html$ { internal; include snippets/tienda-html.conf; }
  location / {
    rewrite ^/(.+)/$ /$1 permanent;
    try_files $uri.html $uri =404; include snippets/tienda-html.conf;
  }
}
```
- `tienda-html.conf`: las cabeceras de seguridad más `Cache-Control: no-cache`. El navegador revalida y recibe 304; una baja o un precio nuevo se ven enseguida.
- **Seguridad:** al no pasar por Express, el HTML pierde la CSP y demás cabeceras de `sso.securityMiddleware`. Hay que repetirlas en `tienda-seguridad.conf` (con `always`, para que también vayan en el 404), e incluirlo en cada `location` que use `add_header`, porque no se heredan. Sin esto se debilita 3.8.
- No hay respaldo a `index.html`: es lo que da 404 reales. `404.html` carga la SPA, que muestra "no encontrada".
- El usuario del back escribe en `publico/`; nginx solo lee.

### K. Desarrollo y demo
Un único middleware (`(req, res, next)`, solo `node:fs`) aplica las mismas reglas que nginx: resuelve la ruta, valida, usa la copia comprimida, envía por flujo y responde 404 con `404.html`.

- **Vite (5175):** `tiendaEstatico({ directorio })`, exportado en `@greenborn/express-greenborn-tienda/estatico/vite`. En desarrollo la plantilla es el `index.html` fuente, y el complemento pasa el archivo por `server.transformIndexHtml` para conservar la recarga en caliente. Es el único paso agregado.
- **Sin nginx** (`demo:pwa` u hosting simple): `app.use(estatico.middleware)`.

### L. Integración
- **`tienda.seo()` se elimina**, con `src/rutas/seo.js`: el paquete no está publicado ni tiene consumidores, así que no hace falta mantenerlo. Lo reemplaza `tienda.estatico({ directorio, trabajo, imagenesBase })`, que devuelve `{ iniciar, publicar, regenerar, estado, middleware, detener }`. Si las tareas arrancan sin él, se registra un aviso.
- **SPA:** no toca el título en la primera vista si el HTML es estático; al navegar actualiza `title` y `canonical` con nombre y ruta. No genera las demás etiquetas.
- **PWA (3.16):** el generador escribe sus etiquetas si está activa; encenderla o apagarla regenera todo. El service worker sigue sin guardar HTML, y `publicar` genera `version.json`.
- **Caché (3.17):** independiente. Los dos escuchan los mismos avisos y leen la base por separado.
- **`robots.txt` (3.21):** permitir `/api/tienda/` y `/api/imagenes/` salvo `/api/tienda/admin`, `/api/tienda/mi`, `/api/tienda/carrito`, `/api/tienda/checkout` y `/api/tienda/pedidos` (M7). La API responde `X-Robots-Tag: noindex`. Las rutas reales son `/pedido/` y `/admin`.
- Las redes guardan su propia copia de la vista previa: tras un cambio puede hacer falta pedirles que la actualicen. No depende de la tienda.

### M. Para decidir con el usuario
1. **Foto de producto al compartir:** entera sobre blanco (recomendado) o recortada.
2. **Agregar desde el listado en móvil:** sin abrir el carrito (recomendado) o como hoy.
3. **Precio sin impuestos en la tarjeta:** visible por defecto (recomendado) hasta que lo confirme el asesor (P17).
4. **Generador como paquete propio:** empezar en `src/estatico/`, sin que las piezas genéricas dependan de la tienda, y extraerlo cuando otro proyecto lo necesite (recomendado), o crear el paquete ahora.
5. **Redirección 301 al cambiar un slug:** v2 (recomendado) o v1.

**Adoptadas (25/12/2026):** se adoptan las recomendaciones anteriores, informadas al usuario ese día. Son reversibles: foto al compartir entera sobre blanco (1); agregar desde el listado móvil sin abrir el carrito (2); precio sin impuestos visible en la tarjeta hasta la confirmación legal (3); generador dentro de la tienda, en `src/estatico/` (4); redirección 301 en v2 (5).

Tareas en 3.9: 1E, 4G, 5H, 5J y 5K.

---

## 3.21 Sitemap, robots y uso por agentes

Requisito del usuario: un sitemap pensado para buscadores, navegación y agentes, y una política de robots amigable que condicione el uso de los datos a la atribución visible del origen.

### Sitemap
- **Archivo estático** en la carpeta pública, generado con la misma regla de 3.20 (nada en memoria, escritura atómica: se escribe un temporal y se renombra).
- **Índice de sitemaps** (`sitemap.xml`) cuando hay más de 50.000 URL o más de 50 MB; cada archivo hijo respeta ambos límites.
- **Separado por tipo**: `sitemap-productos.xml`, `sitemap-categorias.xml`, `sitemap-paginas.xml`. Así cada tipo se regenera por separado.
- **`lastmod` real**: la fecha de última modificación del registro (producto, categoría o página), no la fecha de generación.
- **Imágenes**: extensión `image` con la imagen principal de cada producto y categoría, y su título.
- **Solo URL canónicas publicadas**: nunca carrito, checkout, pedidos, cuenta, panel, búsquedas con parámetros ni páginas en borrador o dadas de baja.
- **Regeneración**: al cambiar catálogo, precios visibles, contenidos o páginas, se regeneran solo los archivos afectados (ver los puntos de actualización de 3.17).
- **Precompresión**: cada archivo se publica también como `.gz` para que nginx o el servidor de desarrollo lo sirvan con `Content-Encoding: gzip` sin comprimir en cada petición.
- Referencia en `robots.txt` y en `<link rel="sitemap">` del inicio.

### robots.txt
- Permite a los rastreadores de buscadores y a los agentes de IA el contenido público (inicio, listados, fichas, páginas).
- Bloquea las rutas privadas: `/carrito`, `/checkout`, `/pedido/`, `/cuenta`, `/admin` y las rutas privadas de la API. **No** bloquea `/api/` entero: impediría que un buscador ejecute la SPA (3.20, M7 y L).
- Declara `Sitemap:` con las URL absolutas de los sitemaps.
- Incluye como comentario la condición, con este texto base:
  `# Se permite el uso de este contenido SIEMPRE QUE se atribuya el origen en un lugar visible y legible para los usuarios que acceden a la información, con la mención cerca del enlace a la fuente.`
- Limitación explícita: robots.txt no puede obligar a atribuir. Es una condición declarada, no un control técnico. Quien rastrea puede ignorarla; por eso la condición se repite en los demás puntos de este apartado.

### llms.txt y atribución
- `/llms.txt` (en la raíz pública): descripción de la tienda, mapa de contenidos para agentes (enlaces a categorías, páginas de contenido, sitemaps y términos) y la misma condición de atribución.
- Texto de atribución sugerido: `Fuente: <nombre de la tienda> — <enlace>`. El comerciante puede editar el texto en el panel, con valor por defecto. La línea de condición de atribución se mantiene visible en todos los casos.
- **JSON-LD** en el inicio y en las fichas: `license`, `usageInfo` (enlace a la página de términos) y `creditText` (texto de atribución).
- **`<link rel="license">`** en el `<head>` apuntando a la página de términos.
- **Página legal de términos de uso de los datos** (`/terminos-de-uso-de-datos`): texto editable con valor por defecto, condición de atribución visible y fecha de última edición. Se publica como página de contenido de 3.7.
- **Aviso obligatorio**: el texto legal por defecto es un borrador técnico. Debe ser revisado por un asesor legal antes de publicarse.

### Tests
- Sitemap: no contiene URL de carrito, checkout, pedidos, cuenta ni panel; `lastmod` coincide con el registro; con más de 50.000 URL genera índice y archivos hijos dentro de los límites.
- Escritura atómica: si falla la escritura, el archivo anterior queda intacto.
- Precompresión: el `.gz` descomprimido es idéntico al archivo plano.
- robots.txt: declara `Sitemap` y tiene la condición de atribución; bloquea las rutas privadas.
- llms.txt, JSON-LD y `<link rel="license">` llevan la misma condición.
- Texto editable: un valor que intenta quitar la línea de atribución no se guarda, o la línea se vuelve a agregar.
- Escapado de los valores editables (comillas, `<script>`, `&`).

### Criterios de aceptación
- Un buscador o agente que lee `robots.txt` encuentra el sitemap y la condición de atribución sin ejecutar JavaScript.
- Cambiar el nombre de la tienda o un precio visible regenera solo el archivo afectado, sin reiniciar el servidor.
- El sitemap no expone rutas privadas ni datos de pedidos.

### Fase
- Tarea 4H (back, ver 3.9) y parte de front en 5I (editor del texto de atribución y de términos en el panel de configuración de `vue-greenborn-tienda`).

## 3.22 Nota: venta de productos, servicios o ambos

Pedido del usuario (25/12/2026): el plan actual debe poder operar con venta de servicios, con venta de productos, y con venta de servicios y productos juntos.

- **Estado:** PENDIENTE. Es una tarea de planificación; todavía no se ejecutó.
- **Qué hacer:** llamar a un subagente **Sonnet** para que elabore el plan de mejora que permita operar con los tres modos. Ese subagente redacta el plan; no lo redacta quien coordina.
- **Cuándo:** después de la demo (F6), salvo que el usuario la pida antes.

## 3.23 Privacidad, términos y derechos ARCO

Pedido del usuario (25/12/2026): política de privacidad, términos y condiciones y sección de derechos ARCO, con botón de atención de solicitudes ARCO, botón de arrepentimiento, solicitudes que llegan al comprador y al vendedor, y evento SGI.

> **Aviso obligatorio:** los textos, las plantillas y los plazos de esta sección no fueron verificados ni revisados por un abogado. Todo se publica como **BORRADOR** hasta que un asesor legal lo confirme. Los plazos indicados son orientativos y deben confirmarse con el asesor.

### Textos legales (editables por el comerciante)
- Tres páginas de contenido (3.7) con plantilla por defecto marcada **BORRADOR**, editables desde el panel: `/privacidad`, `/terminos-y-condiciones` y `/derechos-arco`. Cada una muestra fecha de última edición y número de versión.
- Enlazadas en el pie de toda página pública (`PieLegal`), junto a los dos botones de abajo.
- **Política de privacidad:** responsable y contacto (datos del comerciante); datos que se recolectan (nombre, email, teléfono, domicilio, datos fiscales cuando aplican, historial de pedidos, datos de navegación técnicos); finalidad de cada uno; base legal (ejecución del contrato y consentimiento para novedades); terceros que intervienen: Mercado Pago (pagos), Google (email, si está activo), SGI del comerciante (registro de eventos sin datos personales) y, cuando corresponda, el servicio de envío; plazos de conservación (a definir con asesor, conforme 3.8.8); medidas de seguridad; cookies y almacenamiento local (token de sesión en `localStorage`, carrito, preferencias de la PWA); derechos del titular y cómo ejercerlos; autoridad de control: Agencia de Acceso a la Información Pública (AAIP).
- **Términos y condiciones:** proceso de compra, precios en pesos con o sin impuestos según la leyenda configurada (3.11, R7), medios de pago, envíos, cambios y devoluciones, arrepentimiento (ver abajo), uso de datos con la atribución de 3.21, y condiciones del servicio.
- **Derechos ARCO (Ley 25.326, Argentina):** acceso, rectificación, cancelación y oposición, con explicación de cada uno, qué datos se pueden pedir y el botón de solicitud.
- **Aceptación:** el registro (4C) y el checkout (4A) muestran el enlace a términos y privacidad. Se guardan la versión aceptada y la fecha en el registro del cliente y en el pedido (`version_politica`, `aceptado_en`). Si el comerciante cambia el texto, se crea una versión nueva; no se vuelve a pedir la aceptación a quien compró antes, salvo que el comerciante lo configure.

### Botones visibles, sin iniciar sesión
- Dos botones en el pie de **toda** página pública: **"Solicitudes sobre mis datos (ARCO)"** y **"Botón de arrepentimiento"** (también en la ficha del pedido, para el comprador).
- Accesibles sin sesión, desde 360 px y con teclado. Las rutas son `/arco` y `/arrepentimiento` (ya existente en 3.7, ahora con formulario de arrepentimiento, no de contacto).

### Flujo de solicitudes
1. **Formulario:** tipo (acceso, rectificación, cancelación, oposición, o arrepentimiento), nombre, email, y número de pedido si corresponde. Para arrepentimiento, el pedido es obligatorio y el plazo se calcula desde la entrega o la confirmación, según la configuración.
2. **Código de seguimiento:** se devuelve una sola vez y se envía por email. Consultar el estado requiere el código y el email.
3. **Verificación de identidad sin pedir datos de más:** se envía un código de un solo uso al email de la cuenta o del pedido. No se piden documento, fotos ni datos adicionales. Sin verificar, la solicitud no pasa de `en_verificacion`.
4. **Estados:** `recibida` → `en_verificacion` → `en_proceso` → `respondida` o `rechazada`; `vencida` si pasa el plazo sin respuesta. Cada cambio queda en `tienda_auditoria`.
5. **Plazos visibles en el panel:** la fecha de alta, la fecha límite y los días restantes. Referencia orientativa de Ley 25.326: 10 días corridos para acceso (art. 14) y 5 días hábiles para rectificación y supresión (art. 16). **A confirmar por asesor.** El arrepentimiento sigue el plazo del art. 34 de la Ley 24.240 (10 días corridos desde la entrega, a confirmar).
6. **Respuesta:** el panel registra un resumen sin datos personales. La respuesta al titular sale por email.

### Avisos por email (comprador y vendedor)
- **Alta:** el comprador recibe el código de seguimiento; el vendedor recibe el aviso de nueva solicitud con tipo, código y fecha límite.
- **Cada cambio de estado:** el comprador recibe el nuevo estado; el vendedor recibe el mismo aviso. Ambos llegan por `tienda_avisos` (4C), con reintentos.
- El cuerpo del aviso no incluye el mensaje escrito por el titular ni datos fiscales. Solo enlaza al panel o al seguimiento.
- Si el comerciante no tiene `enviarEmail`, el panel lo advierte y la solicitud se crea igual.

### Evento SGI (3.15)
Se suman a la tabla de 3.15, emitidos **después del commit** por el adaptador `crearAvisosSgi`:

| `tipo` en el SGI | Se emite desde | Lleva | No debe llevar |
|---|---|---|---|
| `solicitud_arco` | alta de una solicitud de acceso, rectificación, cancelación u oposición (`solicitud.arco`) | solicitud_id, código, derecho, fecha de alta, vence_en | nombre, email, teléfono, documento, número de pedido, mensaje, IP |
| `solicitud_arrepentimiento` | alta de una solicitud de arrepentimiento (`solicitud.arrepentimiento`) | solicitud_id, código, pedido_id, total_cent, moneda, fecha de alta | nombre, email, domicilio, motivo escrito, mensaje, datos de MP |

- Si el SGI falla, la solicitud queda creada y el fallo se registra en el log.
- Límite antiabuso: como máximo un evento por solicitud, y un tope de altas por email normalizado y por IP en una ventana (por proceso), para que un mismo titular no inunde el SGI.

### Modelo de datos (ampliación de 3.3)
`tienda_solicitudes` gana: `derecho` (`acceso`, `rectificacion`, `cancelacion`, `oposicion`, `arrepentimiento`, `contacto`), `verificada_en`, `vence_en`, `cerrada_en`, `respuesta_resumen` (sin datos personales) y `version_politica`. Estados: `recibida`, `en_verificacion`, `en_proceso`, `respondida`, `rechazada`, `vencida`. Las filas existentes se conservan. Se agregan los campos de aceptación a `tienda_clientes` y `tienda_pedidos` (versión y fecha).

### Tareas
- **4I** (back, en `express-greenborn-tienda/`): solicitudes, avisos y eventos. Tarea detallada en 3.9.
- **5L** (front, en `vue-greenborn-tienda/`): botones, formularios, páginas legales y panel. Tarea detallada en 3.9.
- Depende de 3D, 4C y 4D.

### Criterios de aceptación
- Los dos botones están en el pie de toda página pública, sin sesión, y funcionan desde 360 px y con teclado.
- Una solicitud se crea sin sesión, devuelve código de seguimiento y no pide datos de más.
- Cada alta y cada cambio de estado produce un aviso al comprador **y** al vendedor, sin datos personales ni el mensaje en el cuerpo.
- El plazo se calcula desde la fecha de alta y se muestra con su vencimiento en el panel.
- El evento SGI no contiene datos personales ni el mensaje; si el SGI falla, la operación no se rompe.
- Los textos por defecto contienen **BORRADOR** y el aviso de revisión legal.

### Tests
- Por cada tipo de solicitud, cada estado y cada aviso (comprador y vendedor).
- Plazos: cálculo en días corridos y hábiles, con fines de semana y feriados.
- Evento SGI: un caso por tipo, lista exacta de campos, SGI caído, lento o sin configurar.
- Límite antiabuso: por email normalizado y por IP.
- Ausencia de datos personales en eventos, avisos a terceros y respuestas públicas.
- Botones presentes en todas las rutas públicas; textos por defecto con BORRADOR.
- Registro y checkout guardan versión y fecha de aceptación.

---

**Nota para quien coordina:** no se modificó ningún archivo. Al incorporar este texto conviene actualizar la sección 1.5: los dos riesgos quedaron comprobados y se suma H3. Fuentes de MP: [Checkout Pro](https://www.mercadopago.com.ar/developers/es/docs/checkout-pro/overview), [crear orden](https://www.mercadopago.com.ar/developers/es/docs/checkout-pro-orders/create-order), [notificaciones de Orders](https://www.mercadopago.com.ar/developers/es/docs/checkout-pro-orders/notifications), [webhooks](https://www.mercadopago.com.ar/developers/es/docs/your-integrations/notifications/webhooks), [Preferences](https://www.mercadopago.com.ar/developers/es/docs/checkout-pro-preferences/overview). Normativa: [Resolución 4/2025](https://www.boletinoficial.gob.ar/detalleAviso/primera/319787/1).
