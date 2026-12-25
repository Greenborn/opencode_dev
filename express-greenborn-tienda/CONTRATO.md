# Contrato interno de `@greenborn/express-greenborn-tienda`

Base común lista (F2). Los dominios se completan en paralelo. Diseño: `docs/PLAN_TIENDA_GENERICA.md`, sección 3.

## Reglas para todos los agentes

- Cada agente edita **solo sus archivos** (tabla de abajo). No tocar `src/index.js`, `migrations/`, `package.json`, `src/config/`, `src/middlewares/`, `src/util/`, `src/rutas/registro.js`, `src/permisos.js`, `src/eventos.js`, `test/util/`. Si falta algo ahí, informarlo al coordinador.
- Se puede agregar archivos nuevos dentro de la carpeta propia (`src/<dominio>/`) y tests `test/<dominio>*.test.js`.
- Sin `||` como valor por defecto, sin `catch` silencioso, sin `NOW()`, sin TypeScript (lo verifica `test/convenciones.test.js`).
- Dentro de una transacción usar **siempre `trx`**: SQLite tiene una sola conexión y usar `ctx.knex` ahí se bloquea. Pasar `{ trx }` a todo servicio que se llame desde una transacción. Nunca HTTP ni email dentro de una transacción.
- Eventos: se emiten **después** del commit.
- `npm test` corre `test/*.test.js`. Instalación: `npm install` (usa `.npmrc` con `legacy-peer-deps`). Los paquetes `file:` con `dist/` deben estar compilados.

## Dueños de archivos

| Agente | Rutas (`src/rutas/`) | Servicios y otros (`src/`) | Carpeta libre |
|---|---|---|---|
| 3A Catálogo | `catalogo.js` | `servicios/catalogo.js`, `servicios/importacion.js` | `catalogo/` |
| 3B Precios | `precios.js` | `servicios/precios.js`, `dominio/precios.js`, `dominio/promociones.js` | `precios/` |
| 3C Clientes | `clientes.js` | `servicios/clientes.js`, `servicios/facturacion.js`, `servicios/sso.js`, `dominio/fiscal.js` | `clientes/` |
| 3D Envíos y contenidos | `envios.js`, `contenidos.js`, `configuracion.js`, `seo.js` | `servicios/envios.js`, `servicios/mediosPago.js`, `servicios/contenidos.js`, `servicios/configuracion.js`, `dominio/envios.js` | `envios/`, `contenidos/` |
| 4A Compra | `carrito.js`, `checkout.js`, `pedidos.js`, `tablero.js`, `stock.js` | `servicios/carrito.js`, `checkout.js`, `pedidos.js`, `tablero.js`, `stock.js`, `tareas/expirarPedidos.js`, `tareas/purgar.js` | `compra/` |
| 4B Pagos | `pagos.js`, `webhooks.js` | `servicios/pagos.js`, `pagos/` | `pagos/` |
| 4C Avisos | - | `servicios/notificaciones.js`, `tareas/procesarBandeja.js` | `notificaciones/` |

Ya implementados en F2: `servicios/stock.js` y `rutas/stock.js` (4A puede ampliarlos), `servicios/auditoria.js`, `rutas/auditoria.js`, `dominio/dinero.js`, `dominio/estados.js`.

## Convención de datos

- Todo objeto de **datos** (filas, cuerpos HTTP, respuestas, argumentos de servicios, cotización) usa `snake_case`, igual que las columnas. `camelCase` solo en nombres de funciones, `ctx`, `config` y la opción `{ trx }`.
- Firma de servicios: `metodo(datos, { trx } = {})`.
- Dinero: enteros en centavos (`_cent`); porcentajes en puntos básicos (`_bp`). Fechas: ISO-8601 UTC (`ahoraIso(ctx)`).
- Toda inserción y edición pone `creado_en` / `actualizado_en` (`sellar(ctx, datos, { nuevo })`); las columnas son obligatorias y no tienen valor por defecto. En ABM con `crud`, usar `hooks: hooksSellado(ctx, { alCambiar })`.
- Listados paginados: `{ items, total, pagina, por_pagina }` (`paginar`, `reglasPaginacion`). Excepción: el `GET /list` de `crud` devuelve su propio formato.

## Contexto (`ctx`)

| Clave | Contenido |
|---|---|
| `knex` | Instancia inyectada |
| `config` | Configuración validada y congelada (`src/config/esquema.js`) |
| `sso` | Objeto de `createSsoAuth` (con `rbac`) |
| `auth.requerido`, `auth.opcional` | Middlewares de sesión (el registrador ya los aplica) |
| `servicios.<nombre>` | Los de este documento; usarlos en tiempo de ejecución, no al construir |
| `imagenes` | Gestor de `express-greenborn-imagenes` o `null` |
| `mercadoPago` | `{ cliente, secretoWebhook }` o `null` |
| `receptorMp` | `null`; 4B asigna el receptor de `crearReceptorNotificaciones` (las tareas lo inician y detienen) |
| `enviarEmail` | `async ({ para, asunto, texto, html })` o `null` |
| `eventos` | `en(evento, fn)`, `emitir(evento, datos)` |
| `cache` | `MemoryCache` (TTL 60 s): `get/set/delete/clear` |
| `limite(nombre)` | Middleware; nombres: `checkout, registro, recuperacion, cupon, solicitud, consultaPedido` |
| `idempotencia(ambito, { paraGuardar, restaurar })` | Middleware |
| `tokens.derivarPedido(codigo)` | Token de acceso del pedido (HMAC); guardar `hashToken(token)` |
| `logger` | `log, info, warn, error` |
| `reloj()` | `Date` actual (inyectable en tests) |

## Rutas

Cada archivo exporta `registrarX({ publica, cliente, admin }, ctx)`:

```js
publica.get('/productos', validar({ query }), async (req, res) => ok(res, data));   // sesión opcional
cliente.get('/mi/perfil', handler);                                                 // sesión obligatoria
admin.get('/productos', 'tienda_productos.listar', handler);                        // /admin + permiso obligatorio
admin.crud('/marcas', { recurso: 'tienda_marcas', tabla: 'tienda_marcas', campos, hooks }); // express-greenborn-crud
```

- Base `/api/tienda`. Los errores se lanzan como `ErrorTienda` (los handlers pueden ser async); no hace falta `try`.
- Respuesta: `ok(res, data, http)` → `{ status: true, data }`; error `{ status: false, codigo, message, errors?, data? }`.
- `validar({ body, query, params })` deja el resultado en `req.datos.*`; clave desconocida = 400. Reglas: `{ tipo: texto|email|entero|booleano|opcion|lista|objeto, requerido, nulo, porDefecto, min, max, patron, valores, elemento, campos }`.
- El registrador verifica que el permiso exista en `permisos.js`. `test/base.test.js` recorre todas las rutas del panel y exige 401/403.
- Módulos: cada registrador consulta `ctx.config.modulos` (`promociones`, `cupones`, `paginas`, `banners`). `index.js` ya omite carrito, checkout y pedidos en modo `catalogo`, y tablero si está apagado.
- `express.json()` lo monta el proyecto. Imágenes: `express.raw` en la propia ruta.
- `req.user.id` es el `usuario_id`. Lo ajeno responde 404. El carrito de invitado llega en `X-Carrito-Token`; el pedido de invitado en `X-Pedido-Token`.
- Webhooks (4B): en `registrarWebhooks(router, ctx)`, si `ctx.mercadoPago`, crear el receptor (`crearReceptorNotificaciones({ knex, secreto, procesar, logger })`, que ya verifica la firma y parsea el cuerpo), `router.use('/api/tienda/webhooks/mercadopago', receptor.router)` y `ctx.receptorMp = receptor`. La tabla `mp_notificaciones` sale de `MIGRACIONES_NOTIFICACIONES` del paquete MP.
- SEO (3D): `crearSeo(ctx, { indexHtml })` devuelve un router que el proyecto monta en la raíz.

## Rutas de compra, pagos y avisos

Base `/api/tienda`. Carrito, checkout y pedidos no se montan con `venta.modo = 'catalogo'`. Grupo: `pública` (sesión opcional), `cliente` (sesión), o el permiso del panel.

| Método y ruta | Grupo | Entrada y notas |
|---|---|---|
| `POST /carrito` | pública | Crea el carrito (201) |
| `GET /carrito` | pública | Query `medio_pago_codigo?`. Invitado: `X-Carrito-Token` |
| `POST /carrito/items` | pública | `{ variante_id, cantidad }` |
| `PUT /carrito/items/:id` | pública | `{ cantidad }` |
| `DELETE /carrito/items/:id` | pública | |
| `PUT /carrito/cupon` | pública | `{ codigo }`; límite `cupon`; solo con `modulos.cupones` |
| `DELETE /carrito/cupon` | pública | Solo con `modulos.cupones` |
| `POST /mi/carrito/fusionar` | cliente | Une el carrito de invitado con el del usuario |
| `POST /checkout/cotizar` | pública | `{ medio_pago_codigo?, envio?: { metodo_codigo, codigo_postal? } }` |
| `POST /checkout` | pública | Límite `checkout`, idempotente. `{ comprador, medio_pago_codigo, total_esperado_cent, envio?, domicilio_id?, facturacion?, perfil_facturacion_id?, notas? }` |
| `GET /pedidos/:codigo` | pública | Dueño o `X-Pedido-Token`; límite `consultaPedido` |
| `GET /mi/pedidos` | cliente | Paginado |
| `GET /mi/pedidos/:codigo` | cliente | |
| `POST /mi/pedidos/:codigo/cancelar` | cliente | |
| `GET /admin/pedidos` | `tienda_pedidos.ver` | Filtros `estado, estado_pago, q, desde, hasta` |
| `GET /admin/pedidos/:id` | `tienda_pedidos.ver` | |
| `POST /admin/pedidos/:id/transicion` | `tienda_pedidos.gestionar` | `{ hacia, detalle?, reponer_stock?, seguimiento_codigo?, seguimiento_url? }` |
| `POST /admin/pedidos/:id/notas` | `tienda_pedidos.gestionar` | `{ nota, visible_cliente? }` |
| `POST /pedidos/:codigo/pago` | pública | Crea o reanuda el pago en línea; idempotente; responde `{ url_pago }` |
| `POST /pedidos/:codigo/comprobante` | pública | Cuerpo binario de imagen (hasta 5 MB); requiere `imagenes` |
| `POST /admin/pedidos/:id/confirmar-pago` | `tienda_pagos.confirmar` | Pago manual |
| `POST /admin/pedidos/:id/reembolsos` | `tienda_pagos.reembolsar` | `{ monto_cent, motivo }`; idempotente |
| `POST /webhooks/mercadopago` | router `tienda.webhooks` (antes de `express.json()`) | Aviso firmado de Mercado Pago; solo con `mercadoPago` |

Los avisos por email al comprador y al comercio no tienen rutas: salen de la bandeja `tienda_avisos` con `tienda.tareas`.

## PWA, subida de imágenes y push

Base `/api/tienda`, salvo las rutas de `tienda.pwa()`, que van en la raíz.

| Método y ruta | Grupo | Entrada y respuesta |
|---|---|---|
| `GET /config` | pública | `data.pwa = { activa, ofrecerInstalacion, diasSinReofrecer, push }` (`activa` y `push` son efectivos) |
| `GET /admin/configuracion/pwa` | `tienda_configuracion.ver` | `{ disponible, encendida, activa, motivo, mensaje, push }`; `motivo`: `null`, `modulo_deshabilitado`, `apagada`, `sin_https`, `sin_imagenes`, `sin_icono`, `icono_no_disponible` |
| `PUT /admin/configuracion/pwa.*` | `tienda_configuracion.editar` | `{ valor }`; claves `pwa.activa`, `pwa.ofrecerInstalacion`, `pwa.nombreCorto` (o `null`), `pwa.iconoImagenId` (o `null`), `pwa.colorFondo` |
| `POST /admin/configuracion/imagen` | `tienda_configuracion.editar` | Cuerpo binario (8 MB) → 201 `{ imagen_id }`; después guardar `marca.logoImagenId` o `pwa.iconoImagenId` |
| `POST /admin/imagenes` (marcas y categorías) | `tienda_productos.editar` | Cuerpo binario (10 MB), `?nombre` → 201 `{ imagen_id }` |
| `POST /admin/productos/:id/imagenes` | `tienda_productos.editar` | Cuerpo binario (10 MB), `?nombre&variante_id&alt&orden` → 201 `{ id, imagen_id, variante_id, alt, orden }` |
| `POST /admin/banners/imagen` | `tienda_contenidos.crear` | Cuerpo binario (8 MB) → 201 `{ imagen_id }` |
| `GET /mi/push/vapid-public-key` | cliente | `{ status, data: { publicKey, configurado } }` |
| `POST /mi/push/suscripcion` | cliente | `{ endpoint, keys: { p256dh, auth } }` (endpoint HTTPS público) → `{ status, data: { message } }` |
| `DELETE /mi/push/suscripcion` | cliente | `{ endpoint }`; disponible aun con la PWA apagada |
| `GET /manifest.webmanifest`, `/offline.html`, `/pwa/icono-{192,512,192-maskable,512-maskable,apple-180}.png` | raíz | 404 si la PWA está inactiva; los íconos llevan `?v=` |
| `GET /sw.js` | raíz | El `swFile` del proyecto, o el de baja si está inactiva |

- Las cuatro subidas aceptan `?x=&y=&ancho=&alto=` (enteros, los cuatro o ninguno) sobre el original ya orientado. Errores: `VALIDACION` 400, `RECORTE_INVALIDO` 400, `IMAGEN_ILEGIBLE`/`FORMATO_NO_PERMITIDO` 415, `IMAGENES_NO_DISPONIBLES` 501.
- Las rutas `/mi/push` responden con el formato de `express-greenborn-notificaciones` (errores propios: HTTP 200 con `{ status: false, error }`). Solo existen con `pwa.push`.
- Front (`vue-greenborn-notificaciones`): `vapidKeyEndpoint`, `subscribeEndpoint` y `unsubscribeEndpoint` apuntan a `/mi/push/...`; en el `sw.js`, `registrarPushListener(sw, { icon: '/pwa/icono-192.png', badge: '/pwa/icono-192.png', urlAlEnfocar: '/cuenta/pedidos' })`.
- Generador de HTML estático: `etiquetasPwa(await ctx.servicios.pwa.estado())` (exportada por el paquete, `src/pwa/etiquetas.js`, pura) devuelve las etiquetas ya escapadas: `manifest`, `apple-mobile-web-app-title` y `apple-touch-icon`; `[]` si está inactiva. Con la PWA activa, ese `apple-touch-icon` reemplaza al del generador; `theme-color` y el ícono con la PWA apagada son del generador. Regenerar con `configuracion.cambiada`.

## Firmas entre dominios

Los que todavía son stub lanzan `ErrorTienda('NO_IMPLEMENTADO', 501)`. Un dueño puede agregar métodos; no cambiar estas firmas sin avisar. Para probar contra un servicio ajeno sin implementar, reemplazarlo en el test: `entorno.ctx.servicios.precios.cotizar = async () => ({...})`.

### `stock` (implementado)
- `ajustar({ variante_id, cantidad | nuevo_fisico, tipo?, motivo?, usuario_id? }, { trx })` → `{ variante_id, stock_fisico, stock_reservado }`. `tipo`: `ajuste|importacion|devolucion`.
- `reservar({ pedido_id, items: [{ variante_id, cantidad }], usuario_id? }, { trx })` → `SIN_STOCK` 409 con `errors: [{ variante_id, pedido, disponible }]`. No repite si el pedido ya tiene reserva.
- `liberar({ pedido_id }, { trx })`, `consumir({ pedido_id }, { trx })`: idempotentes.
- `movimientos({ variante_id?, pedido_id? }, { trx })`.

### `auditoria` (implementado)
- `registrar({ usuario_id, accion, recurso, recurso_id, cambios, ip }, { trx })`; `desdeReq(req, { accion, recurso, recurso_id, cambios }, { trx })`. No registrar documentos, domicilios ni tokens.

### `catalogo` (3A)
- `obtenerVariantes({ ids }, { trx })` → `VarianteVenta[]` (las inexistentes no vienen):
  `{ variante_id, producto_id, sku, nombre, slug, variante_texto, activa, producto_estado, modo_venta, vendible, controla_stock, permite_sin_stock, cantidad_minima, cantidad_maxima, multiplo, stock_fisico, stock_reservado, iva_bp, otros_impuestos_bp, peso_g, marca_id, categoria_ids, imagen_id }`.
  `vendible` = producto `publicado`, variante `activa` y `modo_venta = 'online'`. `categoria_ids` incluye las ancestras. `peso_g` es el de la variante o, si falta, el del producto (puede ser `null`).
- `buscarVariantes({ q?, categoria_id?, marca_id?, producto_ids? }, { trx })` → `[{ variante_id, producto_id, sku, nombre, variante_texto }]` (todas, sin paginar; para precios masivos).
- `slugsPublicados()` → `[{ slug, actualizado_en }]`.
- `paraSeo({ slug })` → `{ nombre, slug, descripcion, imagen_id, sku, precio_cent, disponible }` o `null` (no publicado).
- Emite `catalogo.cambiado`. Las consultas públicas (`publico.*`, `paraSeo`, `slugsPublicados`) se responden desde un snapshot en `ctx.cache` que se recarga después de cada `catalogo.cambiado` y `precios.cambiados` (ver docs/PLAN_TIENDA_GENERICA.md, 3.17).
- Disponibilidad pública: `disponible | ultimas_unidades | sin_stock`; nunca el stock exacto.

### `importacion` (3A)
- `previsualizar({ csv })`, `aplicar({ csv, usuario_id })`. Precios con `precios.fijarPrecio`, stock con `stock.ajustar` (`tipo: 'importacion'`).

### `precios` (3B)
- `cotizar(entrada, { trx })`, único lugar donde se calculan totales:
  - `entrada`: `{ items: [{ variante_id, cantidad, precio_visto_cent? }], usuario_id?, email?, cupon_codigo?, medio_pago_codigo?, envio?: { metodo_codigo, codigo_postal? }, estricto }`.
  - `estricto: true` (checkout): variante no vendible, sin precio o cupón inválido lanzan 409 (`NO_VENDIBLE`, `SIN_PRECIO`, `CUPON_INVALIDO`). `false` (carrito): la línea o el cupón se excluyen y se informan en `avisos`.
  - No valida stock ni mínimos/múltiplos (lo hace 4A).
  - La lista sale de `clientes.listaPrecioDe`; el medio de `mediosPago.obtenerActivo`; el envío de `envios.resolver`.
- Devuelve `Cotizacion`:

```
{ moneda, lista_id,
  lineas: [{ variante_id, producto_id, sku, nombre, variante_texto, cantidad,
             precio_lista_cent, precio_unitario_cent, descuento_cent, ajuste_cent, total_cent,
             iva_bp, iva_cent, otros_impuestos_bp, otros_impuestos_cent, sin_impuestos_cent, promocion_nombre }],
  subtotal_cent, descuento_promos_cent, descuento_cupon_cent, ajuste_pago_cent, envio_cent, total_cent,
  iva_cent, sin_impuestos_cent,
  cupon: { id, codigo, tipo } | null,
  medio_pago: <medio de mediosPago> | null,
  envio: <opción de envios> & { peso_g } | null,
  avisos: [{ codigo, mensaje, variante_id? }] }
```

  Invariantes: `linea.total_cent = precio_lista_cent * cantidad - descuento_cent + ajuste_cent` (`descuento_cent` >= 0 es la promoción; `ajuste_cent`, con signo, es la parte de cupón y medio de pago, repartida con `repartir`). `precio_unitario_cent = dividirRedondeando(precio_lista_cent * cantidad - descuento_cent, cantidad)`. `total_cent = subtotal - descuento_promos - descuento_cupon + ajuste_pago + envio = Σ lineas.total_cent + envio_cent`. `subtotal_cent` es a precio de lista; `descuento_cupon_cent` es positivo; `ajuste_pago_cent` tiene signo. IVA y sin impuestos son la suma de las líneas (el envío no se desglosa). Cupón `envio_gratis` deja `envio_cent = 0`; envío "a convenir" también. El monto para envío gratis se compara con los productos ya descontados.
  - Valores de promociones: `porcentaje` y `cantidad` en bp (`cantidad` aplica desde `cantidad_minima`), `monto` en centavos por unidad. Cupones: `porcentaje` en bp, `monto` en centavos.
- `precioParaMostrar({ variante_ids, usuario_id? }, { trx })` → `Map<variante_id, { precio_cent, precio_tachado_cent, precio_lista_cent, promocion_nombre, sin_impuestos_cent, por_medio: [{ codigo, nombre, precio_cent, texto_cuotas }] }>`. `precio_cent` ya incluye la promoción; las variantes sin precio no vienen.
- `listaPredeterminada({}, { trx })` → fila (la migración crea `general`).
- `fijarPrecio({ variante_id, lista_id?, precio_cent, precio_tachado_cent?, origen, lote_id?, usuario_id? }, { trx })` (sin `lista_id`: la predeterminada; escribe historial).
- `reservarCupon({ cupon_id, pedido_id, usuario_id, email }, { trx })` → `CUPON_AGOTADO` 409, con actualización condicional. `confirmarCupon({ pedido_id }, { trx })`, `liberarCupon({ pedido_id }, { trx })`: idempotentes.
- Emite `precios.cambiados`.

### `clientes`, `facturacion`, `sso` (3C)
- `obtenerPorUsuario({ usuario_id }, { trx })` → fila o `null`.
- `asegurarCliente({ usuario_id, nombre?, apellido?, telefono? }, { trx })` → fila.
- `listaPrecioDe({ usuario_id }, { trx })` → `lista_id` o `null` (acepta `usuario_id` ausente).
- `obtenerDomicilio({ usuario_id, id }, { trx })`, `obtenerPerfilFacturacion({ usuario_id, id }, { trx })` → fila o 404.
- `estaVerificado({ usuario_id }, { trx })` → boolean.
- `emailDeUsuario({ usuario_id }, { trx })` → string o `null`.
- `facturacion.validar({ datos, total_cent })` → objeto con las columnas de `tienda_pedido_facturacion` (sin `pedido_id`, `estado`, `comprobante_numero`) o `null` si no corresponde; lanza `VALIDACION` con errores por campo. Respeta `config.facturacion`.
- Exportados por el paquete (antes de crear la tienda): `opcionesSsoTienda({ knex, tokenTtlMs })` → opciones para `createSsoAuth` (`rbac: true`, `localLogin` por email con `verificarPassword` y email verificado, `createUserFromSso` que asigna el rol `CLIENTE` por nombre y, si la cuenta local no estaba verificada, anula contraseña y sesiones); `crearAdministrador({ knex, email, password })`.
- Los emails de verificación y recuperación salen directo con `ctx.enviarEmail` (no por `notificaciones`, para no persistir tokens). Contraseñas: `hashPassword` / `verificarPassword` (`util/password.js`). Emite `cuenta.registrada`, `cuenta.verificada`.

### `envios`, `mediosPago`, `contenidos`, `configuracion` (3D)
- `envios.cotizar({ codigo_postal, subtotal_cent, peso_g }, { trx })` → `[{ metodo_codigo, metodo_nombre, tipo, zona_nombre, costo_cent, plazo_texto, direccion_retiro, instrucciones }]` (`costo_cent` `null` en `convenir`; respeta `config.envios`).
- `envios.resolver({ metodo_codigo, codigo_postal?, subtotal_cent, peso_g }, { trx })` → una opción o `ENVIO_NO_DISPONIBLE` 409.
- `mediosPago.listarActivos({ total_cent? }, { trx })` → filas de `tienda_medios_pago` activas y utilizables (excluye `mercado_pago` sin `ctx.mercadoPago`; respeta mínimo y máximo).
- `mediosPago.obtenerActivo({ codigo, total_cent? }, { trx })` → fila o `MEDIO_PAGO_INVALIDO` 409.
- `contenidos.crearSolicitud({ tipo, pedido_codigo?, nombre, email, mensaje? })` → `{ codigo }`; emite `solicitud.creada`.
- `configuracion.publica()` → `configPublica(config)` + claves editables guardadas + `medios_pago` (`codigo, proveedor, nombre, ajuste_bp, texto_cuotas`). `obtener({ clave })`, `guardar({ clave, valor, usuario_id })` usando `validarEditable`/`aplicarClave` (`config/editable.js`); emite `configuracion.cambiada`.
- Alta de medios: `proveedor = 'mercado_pago'` exige `ctx.mercadoPago` y `requiere_pago_previo = true`. Transferencia: `manual` con `requiere_pago_previo`; efectivo y WhatsApp: sin él.

### `carrito`, `checkout`, `pedidos`, `tablero` (4A)
Lo interno de carrito y checkout lo define 4A (métodos stub: `crear, obtener, agregarItem, cambiarItem, quitarItem, ponerCupon, quitarCupon, fusionar, convertir`; `cotizar, confirmar`). Lo que usan otros:
- `pedidos.obtener({ id }, { trx })`, `pedidos.obtenerPorCodigo({ codigo }, { trx })` → fila o 404.
- `pedidos.autorizar({ codigo, usuario_id?, token? }, { trx })` → fila si es del usuario o `hashToken(token)` coincide; si no, 404.
- `pedidos.aplicarPago({ pedido_id, pago_id, resultado, monto_cent, moneda, actor }, { trx })`, **idempotente**. `resultado`: `aprobado|rechazado|reembolso_parcial|reembolsado|contracargo`. Cambia `estado_pago`/`estado`, consume o vuelve a reservar stock, confirma el cupón; monto o moneda distintos, o pago tardío sin stock, dejan `en_revision`.
- `pedidos.informarPago({ pedido_id }, { trx })` (comprobante de transferencia: `estado_pago = informado`).
- `pedidos.transicionar({ pedido_id, hacia, actor, usuario_id?, detalle? }, { trx })` con `validarTransicion`, evento en `tienda_pedido_eventos` y control de `version`.
- `pedidos.expirarVencidos()` (lo usa la tarea; consulta `pagos.consultar` antes de expirar).
- Checkout idempotente: `req.idempotencia.clave` debe usarse para la `clave_idempotencia` del primer pago (`checkout:<clave>`); si ya existe, devolver ese pedido (recuperación tras caída). Guardar la respuesta sin el token (`paraGuardar`) y regenerarlo con `ctx.tokens.derivarPedido` (`restaurar`).
- El estado inicial es `estadoInicial(medio)` (`dominio/estados.js`). Vencimiento: `horas_reserva` del medio o `config.venta.reservaMinutos`.

### `pagos` (4B)
- `crearIntento({ pedido_id, medio_pago, monto_cent, moneda, clave_idempotencia, vence_en }, { trx })` → fila de `tienda_pagos` (`intento` correlativo, estado `creando` en MP o `pendiente` en manual). Dentro de la transacción del checkout, sin HTTP.
- `iniciar({ pago_id })` → `{ url_pago }` (`null` en manual/WhatsApp). Fuera de transacción; reintentar usa la misma clave; si MP no responde, no lanza: `url_pago: null`.
- `consultar({ pedido_id })` → `{ estado: 'aprobado'|'pendiente'|'rechazado'|'sin_respuesta' }`; si está aprobado, llama a `pedidos.aplicarPago`.
- `cancelarPendientes({ pedido_id })` → cancela las órdenes abiertas en MP (fuera de transacción).
- `confirmarManual({ pedido_id, usuario_id })`, `reembolsar({ pedido_id, monto_cent, motivo, usuario_id, clave_idempotencia })`, `procesarNotificacion(aviso)` (el `procesar` del receptor).
- Rutas propias: `POST /pedidos/:codigo/pago`, `/pedidos/:codigo/comprobante`, `/admin/pedidos/:id/confirmar-pago`, `/admin/pedidos/:id/reembolsos`.
- Proveedor (`pagos/proveedor*.js`): `{ iniciar(pedido, pago), consultar(pago), cancelar(pago), reembolsar(pago, { monto_cent, clave_idempotencia }) }`.

### `notificaciones` (4C)
- `encolar({ evento, destino, datos }, { trx })`: inserta en `tienda_avisos` dentro de la transacción del llamador. `datos` sin tokens ni documentos.
- `procesar()`: envía los pendientes con reintentos (lo llama `tareas/procesarBandeja.js`).
- 4C puede engancharse con `ctx.eventos.en(...)` al construir el servicio.

## Eventos

`emitir` acepta solo los declarados en `src/eventos.js`; también llegan al `alEvento` del proyecto.

| Evento | `datos` | Emite |
|---|---|---|
| `pedido.creado`, `pedido.confirmado`, `pedido.en_preparacion`, `pedido.enviado`, `pedido.listo_para_retirar`, `pedido.entregado`, `pedido.cancelado`, `pedido.expirado`, `pedido.en_revision` | `{ pedido_id, codigo }` | 4A |
| `pago.informado`, `pago.aprobado`, `pago.rechazado`, `pago.reembolsado`, `pago.contracargo` | `{ pedido_id, pago_id, monto_cent }` | 4B |
| `cuenta.registrada`, `cuenta.verificada` | `{ usuario_id }` | 3C |
| `solicitud.creada` | `{ codigo, tipo }` | 3D |
| `catalogo.cambiado` | `{ producto_id? , variante_id? }` | 3A, stock |
| `precios.cambiados` | `{ lote_id? }` | 3B |
| `configuracion.cambiada` | `{ clave }` | 3D |
| `categoria.creada`, `categoria.actualizada` | `{ categoria_id, nombre, slug, padre_id \| activa }` | 3A |
| `producto.creado` | `{ producto_id, nombre, slug, estado, variantes }` | 3A |
| `producto.actualizado` | `{ producto_id, nombre, estado, campos, variante_id? }` | 3A |
| `precio.modificado` | `{ variante_id, sku, lista_id, anterior_cent, nuevo_cent }` | 3B |
| `precios.lote_aplicado`, `precios.lote_revertido` | `{ lote_id?, lista_id?, accion, tipo?, valor?, total }` | 3B, importación |
| `importacion.aplicada` | `{ filas, altas, variantes, actualizaciones }` | 3A |

`pedido.confirmado` lleva además `{ total_cent, moneda, medio_pago, estado_pago, unidades }`.

## Caché del catálogo

Toda escritura que cambie algo público debe terminar en `catalogo.cambiado` o `precios.cambiados` **después del commit**, antes de cualquier otro paso que pueda fallar (auditoría). `stock.ajustar/reservar/liberar/consumir` y `precios.fijarPrecio` lo hacen solos, también dentro de una transacción ajena (avisan cuando confirma la de nivel superior); con `{ sinAviso: true }` el llamador se hace cargo.

## Utilidades de test

`test/util/app.js`: `crearEntorno({ config, archivo, mercadoPago, imagenes, reloj })` → `{ knex, app, tienda, ctx, sso, emails, eventos, crearUsuario({ roles }), cerrar() }`; `mercadoPagoFalso(respuestas)`. `crearUsuario` devuelve `{ id, email, token, cabeceras }`. Para concurrencia con archivo, usar un directorio temporal. Los límites se ajustan con `config.limites`.

`test/util/fabricas.js`: `crearMarca`, `crearCategoria`, `crearProducto` (con variantes, stock y precio), `listaPredeterminada`, `crearMedioPago`, `crearEnvio`, `crearCupon`, `crearPromocion`, `crearCliente`, `crearPedido`.
