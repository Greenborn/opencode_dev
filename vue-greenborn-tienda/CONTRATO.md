# Contrato interno de `@greenborn/vue-greenborn-tienda`

Base lista (5A). Diseño: `docs/PLAN_TIENDA_GENERICA.md` 3.7. API: `express-greenborn-tienda/CONTRATO.md` y su código (`src/rutas/`), que es la fuente de verdad.

## Reglas para todos los agentes

- Cada agente edita **solo sus archivos**. No tocar `package.json`, `vite.config.js`, `src/index.js`, `src/*/index.js`, `src/*/rutas.js`, `src/admin/menu.js`, los `Layout*.vue`, `src/core/`, `src/componentes/*.vue` (los comunes) ni los tests de base. Si falta algo ahí, informarlo al coordinador.
- Se pueden agregar archivos en la carpeta propia y tests `test/<area>*.test.js`.
- No cambiar nombres de archivo ni los `props`/eventos de los stubs que usan otros.
- JavaScript puro, `<script setup>`. Sin `alert()`, sin `v-html`, sin `||` como valor por defecto, sin `catch` vacío (todo `catch` registra y muestra un estado). `test/convenciones.test.js` lo verifica.
- Desde 360 px, con teclado, etiquetas y foco visible. Bootstrap 5 solo CSS (sin su JavaScript).
- **Tablas del panel:** toda vista de `admin/vistas/` con datos tabulares (listados, grillas, líneas de pedido, variantes, historial, auditoría, vista previa de importación) usa `TableEditor` de `@greenborn/vue-table-editor`, directo o vía `CrudModulo`. **Prohibido `<table>` a mano.** Excepción: el árbol de categorías (`tree-view`).
- **Escape en tablas:** todo `<TableEditor>` lleva el atributo `escapar-html` (sin él las celdas se insertan como HTML: XSS). `CrudModulo` ya lo activa. Con `escapar-html`, los datos y los `valueFormatters` van en texto plano: no escaparlos a mano (se vería doble escape). `test/convenciones.test.js` lo verifica.
- Modales: `useModal()` de `vue-greenborn-modal-manager` o `useAvisos()`; siempre `texto_plano: true` con datos. `ModalContainer` ya está montado.
- `npm test` y `npm run build`. Varios agentes comparten la carpeta: no correr `npm install`.

## Dueños de archivos

| Agente | Vistas | Componentes y otros |
|---|---|---|
| **5B** catálogo y ficha | `tienda/vistas/`: `InicioVista`, `ListadoVista` (rutas `productos`, `categoria`, `buscar`; filtros en la URL), `ProductoVista`, `PaginaVista` | `componentes/catalogo/`: `BuscadorTienda`, `FiltrosCatalogo`, `SelectorVariante`, `CotizadorEnvio`; puede ampliar `stores/catalogo.js` |
| **5C** carrito, checkout, pedido | `tienda/vistas/`: `CarritoVista`, `CheckoutVista`, `PedidoVista` | `componentes/compra/`: `MiniCarrito`, `ResumenCompra`, `SelectorMedioPago`; `stores/carrito.js`, `stores/checkout.js` (mantener `agregar`, `cargar`, `fusionar`, `olvidar`, `cantidadTotal`, `abierto`) |
| **5D** cuenta | `tienda/vistas/cuenta/*`, `tienda/vistas/LoginRedirectVista.vue` (ya funciona) | `componentes/cuenta/`: `FormularioDomicilio`, `FormularioFacturacion` (los usa también 5C) |
| **5E** panel: catálogo, precios, stock | `admin/vistas/`: `ProductosVista`, `ProductoEditorVista` (`/admin/productos/:id`), `CategoriasVista`, `MarcasVista`, `AtributosVista`, `StockVista`, `PreciosVista`, `ListasPreciosVista` (`/admin/listas-precios`; `tienda_precios.ver`, `.editar`), `PromocionesVista`, `CuponesVista`, `ImportarVista` | `admin/componentes/catalogo/` |
| **5F** panel: pedidos, clientes, configuración, contenidos | `admin/vistas/`: `TableroVista`, `PedidosVista`, `PedidoAdminVista`, `ClientesVista`, `ClienteVista`, `SolicitudesVista`, `ConfiguracionVista`, `AuditoriaVista`, `EnviosVista`, `MediosPagoVista`, `PaginasVista`, `BannersVista` | `admin/componentes/gestion/` |
| **5L** ARCO, arrepentimiento y legales | `tienda/vistas/`: `ArcoVista`, `ArrepentimientoVista`, `SeguimientoSolicitudVista`, `LegalVista` | `componentes/solicitudes/`, `componentes/BotonArco`, `componentes/BotonArrepentimiento`, `admin/componentes/gestion/TextosLegales`, `test/legal.test.js` |

## Disponible en la base

Importar con rutas relativas (no desde el nombre del paquete).

| Qué | Dónde | Uso |
|---|---|---|
| `useTienda()` | `core/contexto.js` | `{ http, sso, config, imagenes }`; `config` es reactivo |
| `http` | `core/http.js` | `get(ruta, { params, cabeceras, signal })`, `post(ruta, body, opciones)`, `put`, `delete`. Ruta relativa a `/api/tienda`. Devuelve `data`; lanza `ErrorApi { codigo, message, http, errores, datos }`. Un `body` `Blob`/`string`/`ArrayBuffer` se envía tal cual (poner `Content-Type` en `cabeceras`). Con `{ archivo: true }` devuelve el `Blob` de la respuesta |
| `TableEditor` | `@greenborn/vue-table-editor` (import desde el paquete) | Obligatorio para toda tabla del panel; importar también `@greenborn/vue-table-editor/style.css` en la vista |
| `http.crud` | idem | Para `<CrudModulo :http="http.crud" endpoint="/admin/marcas" :permisos="sso.permisos.value" recurso="tienda_marcas">` |
| `useAvisos()` | `core/avisos.js` | `info, exito, advertencia, error(e, contexto), confirmar({ titulo, texto, alConfirmar, peligro })` |
| `formatearPrecio(cent, config.region)`, `formatearFecha`, `cantidadInicial` | `core/formato.js` | Importes en centavos |
| Stores | `stores/` | `useTiendaConfigStore` (`config, mediosPago, conCarrito, recargar`), `useCatalogoStore` (`categorias` en árbol con `hijas`, `marcas, atributos, cargarBase, buscar, resultado, cargando, error, listar, producto(slug), sugerencias, banners, pagina`), `useCarritoStore`, `useCheckoutStore` |
| `PrecioProducto` (`precio, desde, variante`: `simple`, `tarjeta`, `ficha`), `TarjetaProducto` (`producto, prioritaria, fraccion, nivel`; slots `imagen`, `pie`) | `componentes/` | Toda la tarjeta lleva a la ficha; `pie` queda por encima del enlace. Desde la tarjeta el carrito lateral no se abre por debajo de 768 px |
| `GrillaProductos` (`productos, cargando, esperados, prioritaria, conFiltros, nivel`), `EsqueletoTarjeta` | `componentes/` | Listados de productos |
| `ImagenTienda` (`imagenId, alt, proporcion, fraccion, ajuste, prioritaria`), `SelectorCantidad` (`v-model, min, max, paso`) | `componentes/` | |
| `EstadoCarga` (`cargando, error`, evento `reintentar`), `EstadoPedido` (`estado`, `tipo="pago"`; exporta `ETIQUETAS_ESTADO`, `ETIQUETAS_PAGO`) | `componentes/` | |
| `BotonWhatsapp` (`texto`), `PieLegal`, `AvisoCookies` | `componentes/` | Ya montados en el marco |

## Solicitudes y textos legales (3.23)

API en el contrato del back, sección "Textos legales y solicitudes".

- `FormularioSolicitud` (`arrepentimiento`, `pedido`) es el alta de `/arco` y `/arrepentimiento`: `POST /solicitudes`. `contacto` no se ofrece.
- Seguimiento: el email va en `X-Solicitud-Email` o en el cuerpo, nunca en la URL. El código de 6 dígitos se pide solo en `en_verificacion` o `vencida` sin verificar.
- `LegalVista` toma el documento de `route.meta.documento`: `GET /legal/:documento`.
- Los enlaces legales se escriben por ruta (`to="/privacidad"`), para que funcionen en routers reducidos.
- `/terminos-de-uso-de-datos` es un `<a href>`, nunca `RouterLink`.
- Panel: los estados salen de `transiciones`; con `email_disponible: false` la verificación manual agrega `en_proceso` y `rechazada` (`respondida` y `rechazada` desde `vencida`), que el back no lista.

## PWA, recorte y contraste

- El precache excluye el panel con `excluirPanelDelPrecache` (`vite/index.js`, export `./vite`).
- `useTienda().pwa` es `null` sin adaptador (`crearTiendaVue({ pwa })`). Antes de `sso.logout()` llamar a `await pwa?.anularPush()`.
- Todo botón que compre o pague se deshabilita con `useSinConexion()` (`pwa/ciclo.js`).
- Subidas del panel: `SubidorImagen` llama a `subir(archivo, recorte?)`; pasar `recorte` como `params` de `subirBinario` y declarar `:relacion` (y `:maximo-mb="8"` en configuración y banners).
- La configuración no guarda `tema.colorPrimario` ni `colorSecundario` con contraste menor que 4,5:1 sobre blanco (validación solo del panel).

## Título, canónica y HTML estático (3.20)

- `useTienda().documento` (`core/documento.js`): `navegar(route)` lo llama cada marco con `useDocumentoDeRutas()` (también un marco propio; exportado desde `index.js`). Las vistas que conocen un nombre llaman `documento.nombrar(ruta, nombre)` o `documento.noEncontrada(ruta)` con la ruta capturada al pedir los datos. **No asignar `document.title` en las vistas.**
- La primera vista conserva `title` y `canonical` del HTML si traía título. Al navegar: `"{nombre} | {marca}"`, canónica `marca.urlPublica` + ruta sin query ni barra final; sin canónica en rutas privadas, `buscar`, no encontrada o sin HTTPS/`localhost`.
- El cuerpo estático (`.tienda-estatico`, estilos en `base.css`) lo reemplaza `app.mount`; el proyecto debe esperar `router.isReady()` antes de montar.

## Panel: SEO y HTML estático (3.18)

- `ConfiguracionVista` agrupa `seo.*` y `marca.redes.*` en "SEO y redes sociales", con `VistaPreviaCompartir` (`admin/componentes/gestion/`). `seo.imagenId` se recorta a 1200/630, se sube a `POST /admin/configuracion/imagen` y se guarda con `PUT /admin/configuracion/seo.imagenId`. Los valores salen de `GET /admin/configuracion`, nunca de `GET /config`.
- `EstadoEstatico`: `GET /admin/estatico` (`disponible, publicado, en_curso, pendientes, ultima { fin, escritos, borrados, errores, avisos }`) y `POST /admin/estatico/regenerar` (permiso `tienda_configuracion.editar`). Mientras hay trabajo consulta cada 2 s, hasta 30 veces.

## Notas de integración

- **Sesión:** `useTienda().sso` (no crear otro `useSsoAuth`). Tras `await sso.loginLocal(email, password)` llamar a `await sso.fetchMe()` (la respuesta del login no trae los permisos) y a `carrito.fusionar()`; luego ir a `route.query.volver` solo si es una ruta interna (empieza con `/` y no con `//`). Google: `sso.login()` si `config.clientes.ingresoGoogle`.
- Las rutas de `sso-back` responden `{ success }` (no `status`); no pasan por `http`.
- **Enlaces por email:** `/cuenta/verificar#t=...` y `/cuenta/restablecer#t=...` (token en `route.hash`). El acceso del pedido de invitado va igual (`/pedido/:codigo#t=...`) y se manda en `X-Pedido-Token`.
- **Carrito:** cabecera `X-Carrito-Token` (`carrito.token`). El checkout necesita esa cabecera para invitados e `Idempotency-Key` (`checkout.claveIdempotencia()`; `renovarClave()` cuando cambia el cuerpo, `limpiar()` al terminar).
- **Checkout:** `borrador` solo guarda contacto, entrega, medio, notas y paso. Los datos fiscales van en `checkout.facturacion` (memoria); no copiarlos a otro almacenamiento.
- **Rutas con nombre:** `inicio, productos, categoria, buscar, producto, carrito, checkout, pedido, pagina, arrepentimiento, arco, solicitud, privacidad, terminos, derechos-arco, ingresar, registro, verificar, recuperar, restablecer, cuenta, cuenta-pedidos, cuenta-pedido, cuenta-domicilios, cuenta-facturacion, cuenta-password`; panel `admin-<sección>` (ver `admin/menu.js`), `admin-producto`, `admin-pedido`, `admin-cliente`. Según configuración pueden no existir `carrito/checkout/pedido`, `pagina` y las de registro: comprobar antes de enlazarlas.
- **Panel:** el permiso de la sección ya lo controla el marco; ocultar además las acciones sin permiso con `sso.tienePermiso('tienda_x.accion')`.
- **CSS de terceros:** importarlo en la vista que usa el paquete (`import '@greenborn/vue-table-editor/style.css'`); así solo se descarga con esa vista.
- Nueva dependencia: no agregar; pedirla al coordinador. Ya declaradas: `sso-front, modal-manager, crud, table-editor, imagenes, image-viewer, markdown-viewer, money-input, cuit-input, side-menu, tree-view, dashboard-cards, line-chart, image-editor, pwa (opcional), notificaciones (opcional)`. La tienda pública no puede importar nada de `admin/` ni `crud, side-menu, tree-view, dashboard-cards, line-chart`. `table-editor` sí, pero solo con carga diferida (desde vistas o componentes que se cargan con `import()`, nunca alcanzable por imports estáticos desde `index.js` o `tienda/index.js`).
- Tests: `test/util.js` ofrece `montar(componente, { props, config, sso, http })`, `configPrueba()`, `ssoFalso()`.
