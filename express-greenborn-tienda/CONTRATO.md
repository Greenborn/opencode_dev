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
| 3D Envíos y contenidos | `envios.js`, `contenidos.js`, `configuracion.js` | `servicios/envios.js`, `servicios/mediosPago.js`, `servicios/contenidos.js`, `servicios/configuracion.js`, `dominio/envios.js` | `envios/`, `contenidos/` |
| 4A Compra | `carrito.js`, `checkout.js`, `pedidos.js`, `tablero.js`, `stock.js` | `servicios/carrito.js`, `checkout.js`, `pedidos.js`, `tablero.js`, `stock.js`, `tareas/expirarPedidos.js`, `tareas/purgar.js` | `compra/` |
| 4B Pagos | `pagos.js`, `webhooks.js` | `servicios/pagos.js`, `pagos/` | `pagos/` |
| 4C Avisos | - | `servicios/notificaciones.js`, `tareas/procesarBandeja.js` | `notificaciones/` |

Agregados después: `rutas/avisos.js` con `servicios/avisosFallidos.js`, `rutas/exportaciones.js`, `servicios/cambioMedio.js`, `tareas/conciliarPagos.js`, `pagos/comprobantes.js` e `integraciones/telegram.js`.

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
| `comprobantes` | Almacén de PDF (`pagos/comprobantes.js`) o `null` |
| `receptorMp` | `null`; 4B asigna el receptor de `crearReceptorNotificaciones` (las tareas lo inician y detienen) |
| `enviarEmail` | `async ({ para, asunto, texto, html })` o `null` |
| `eventos` | `en(evento, fn)`, `emitir(evento, datos)` |
| `cache` | `MemoryCache` (TTL 60 s): `get/set/delete/clear` |
| `limite(nombre)` | Middleware; nombres: `checkout, registro, recuperacion, cambioPassword, cupon, solicitud, consultaPedido, consultaSolicitud, carrito, cotizacion, cotizacionEnvio, cambioMedio` |
| `idempotencia(ambito, { paraGuardar, restaurar })` | Middleware |
| `tokens.derivarPedido(codigo)` | Token de acceso del pedido (HMAC); guardar `hashToken(token)` |
| `tokens.codigoVerificacion(codigo, emitido_en)` | Código de 6 dígitos de una solicitud (HMAC, no se guarda) |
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
- Metatags, sitemap y robots: HTML estático, ver "HTML estático".

## Exportación CSV (panel)

| Ruta | Permiso | Filtros (los del listado, sin paginación) |
|---|---|---|
| `GET /admin/exportaciones/pedidos` | `tienda_pedidos.ver` | `estado, estado_pago, q, desde, hasta`; no existe en modo `catalogo` |
| `GET /admin/exportaciones/clientes` | `tienda_clientes.ver` | `q` |
| `GET /admin/exportaciones/productos` | `tienda_productos.ver` | `q, estado, marca_id, categoria_id`; una fila por variante |

- Responden `text/csv` (UTF-8 con BOM, separador `;`, CRLF) como adjunto; los errores siguen en JSON. Más de 10000 filas: 400 `EXPORTACION_DEMASIADO_GRANDE`.
- Todo texto que empiece con `=`, `+`, `-`, `@`, tabulador o salto de línea sale precedido de `'`; la importación quita ese prefijo.
- El CSV de productos usa las columnas de la importación (precios de la lista predeterminada) y se puede reimportar, con los límites de la importación (2000 filas, 2 MB). Quedan vacíos (la importación no cambia nada) el stock negativo, las categorías con `>` en el nombre y los atributos con `=` o `|`.
- Cada descarga queda en la auditoría (`accion: 'exportar'`, sin los valores de los filtros).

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
| `POST /checkout/cotizar` | pública | Límite `cotizacion`. `{ medio_pago_codigo?, envio?: { metodo_codigo, codigo_postal? } }` |
| `POST /checkout` | pública | Límite `checkout`, idempotente. `{ comprador, medio_pago_codigo, total_esperado_cent, envio?, domicilio_id?, facturacion?, perfil_facturacion_id?, notas? }` |
| `GET /pedidos/:codigo` | pública | Dueño o `X-Pedido-Token`; límite `consultaPedido` |
| `GET /mi/pedidos` | cliente | Paginado |
| `GET /mi/pedidos/:codigo` | cliente | |
| `POST /mi/pedidos/:codigo/cancelar` | cliente | |
| `GET /admin/pedidos` | `tienda_pedidos.ver` | Filtros `estado, estado_pago, q, desde, hasta` |
| `GET /admin/pedidos/:id` | `tienda_pedidos.ver` | |
| `POST /admin/pedidos/:id/transicion` | `tienda_pedidos.gestionar` | `{ hacia, detalle?, reponer_stock?, seguimiento_codigo?, seguimiento_url? }`. No confirma un pedido `pendiente_pago` (409 `TRANSICION_INVALIDA`): se usa `confirmar-pago`. `reponer_stock` devuelve lo vendido y aún no devuelto |
| `POST /admin/pedidos/:id/notas` | `tienda_pedidos.gestionar` | `{ nota, visible_cliente? }` |
| `POST /pedidos/:codigo/pago` | pública | Crea o reanuda el pago en línea; idempotente; responde `{ url_pago }` |
| `POST /pedidos/:codigo/medio-pago/cotizar` | pública | Dueño o `X-Pedido-Token`; `{ medio_pago_codigo }` → totales nuevos, `total_actual_cent` y `medio_pago`; límite `cambioMedio` |
| `POST /pedidos/:codigo/medio-pago` | pública | `{ medio_pago_codigo, total_esperado_cent }`, idempotente → `{ pedido, pago: { url_pago } }`; 409 `TOTAL_CAMBIO` con la vista nueva; límite `cambioMedio` y 10 cambios por pedido |
| `POST /pedidos/:codigo/comprobante` | pública | Cuerpo binario de imagen o PDF (hasta 5 MB), se decide por el contenido; imagen requiere `imagenes`, PDF requiere `comprobantes: { directorio }` (carpeta privada) |
| `GET /admin/pedidos/:id/pagos/:pago_id/comprobante` | `tienda_pagos.confirmar` | PDF como adjunto; en el detalle del pedido cada pago trae `comprobante_pdf` |
| `POST /admin/pedidos/:id/confirmar-pago` | `tienda_pagos.confirmar` | Pago manual; única vía del panel para confirmar un pedido `pendiente_pago` |
| `POST /admin/pedidos/:id/reembolsos` | `tienda_pagos.reembolsar` | `{ monto_cent, motivo }`; idempotente |
| `POST /admin/pedidos/:id/consultar-pago` | `tienda_pagos.confirmar` | Consulta las órdenes de Mercado Pago del pedido y aplica lo que informen (misma lógica que el webhook). `{ consultados }`; 409 `PAGO_NO_EN_LINEA`, 502 `PAGO_SIN_RESPUESTA` |
| `POST /webhooks/mercadopago` | router `tienda.webhooks` (antes de `express.json()`) | Aviso firmado de Mercado Pago; solo con `mercadoPago` |

| `GET /admin/stock` | `tienda_stock.ver` | `q?, bajo_minimo?`, paginado: `{ variante_id, producto_id, nombre, sku, stock_fisico, stock_reservado, stock_minimo, controla_stock }` |
| `POST /admin/stock/ajustes` | `tienda_stock.ajustar` | `{ variante_id, motivo, cantidad | nuevo_fisico }` |
| `GET /admin/stock/:variante_id/movimientos` | `tienda_stock.ver` | |
| `GET /admin/tablero` | `tienda_tablero.ver` | Solo con `modulos.tablero`: `{ moneda, ventas: { ultimas_24h, ultimos_7_dias, ultimos_30_dias }` (cada período: `{ cantidad, total_cent }`: cobros netos de reembolsos por fecha de cobro, sin contracargos ni pedidos cancelados, expirados o en revisión), `pedidos_por_estado, comprobantes_por_revisar, stock_bajo, solicitudes_nuevas (abiertas: recibida, en_verificacion, en_proceso), avisos_fallidos, notificaciones_mp_fallidas, ultimos_pedidos }` |
| `GET /admin/avisos` | `tienda_avisos.ver` | `?tipo=email\|mercado_pago&pagina&por_pagina`: avisos que agotaron sus reintentos: `{ items: [{ id, evento, referencia, destino (enmascarado; `null` en Mercado Pago), intentos, error (depurado), fecha }], total, pagina, por_pagina, puede_reintentar }` |
| `POST /admin/avisos/reintentar` | `tienda_avisos.reintentar` | `{ tipo, ids }` (1 a 100): devuelve a la cola solo los que siguen fallidos y queda en auditoría: `{ reintentados, omitidos }`. 409 `REINTENTO_NO_DISPONIBLE` sin proveedor |

### Cuerpos y respuestas de la compra

- Cabeceras: `X-Carrito-Token` (carrito de invitado), `X-Pedido-Token` (pedido de invitado) e `Idempotency-Key` (8 a 128 caracteres; obligatoria en `POST /checkout`, el pago y los reembolsos).
- `POST /carrito` → `{ token?, carrito }` (`token` solo sin sesión, se entrega una vez).
- Carrito (`GET` y toda escritura): `{ items: [{ id, variante_id, producto_id, slug, sku, nombre, variante_texto, imagen_id, cantidad, cantidad_minima, cantidad_maxima, multiplo, disponible, promocion_nombre, precio_lista_cent, precio_unitario_cent, descuento_cent, ajuste_cent, total_cent }], unidades, cupon, cupon_codigo, totales, avisos: [{ codigo, mensaje, variante_id? }] }`. Con `mostrarPrecios: 'registrados'` y sin sesión, los importes y `totales` son `null`.
- `POST /checkout/cotizar` → la `Cotizacion` de más abajo sin `lista_id`, sin el id del cupón y con `medio_pago` reducido a `{ codigo, proveedor, nombre, ajuste_bp, texto_cuotas }`.
- `POST /checkout`: `comprador = { email?, nombre, apellido?, telefono? }` (con sesión vale el email de la cuenta); `envio = { metodo_codigo, codigo_postal?, destinatario?, telefono?, calle?, numero?, piso?, depto?, localidad?, provincia?, referencias? }`; `facturacion = { tipo_persona?, razon_social?, tipo_documento?, numero_documento?, condicion_iva?, domicilio_fiscal?, codigo_postal?, localidad?, provincia?, email? }`. Responde 201 (detalle en "Respuesta de `POST /checkout`").
- Pedido público: `codigo, estado, estado_pago, medio_pago_nombre, email, nombre, apellido, telefono, cupon_codigo, notas_cliente, reserva_vence_en, confirmado_en, cancelado_en, creado_en`, los totales, `items, entrega, facturacion, medio_pago: { codigo, proveedor, instrucciones_md }, eventos, puede_cancelar`. El del panel suma las columnas internas, `pagos` y `transiciones`.
### Respuesta de `POST /checkout`

```json
{ "status": true, "data": {
  "pedido": { "codigo": "P…", "estado": "pendiente_pago", "…": "pedido público" },
  "token": "…",
  "pago": { "url_pago": "https://…" },
  "whatsapp_url": null
} }
```

- `token`: acceso al pedido de invitado. Se envía como `X-Pedido-Token` (`GET /pedidos/:codigo`, pago y comprobante). Viene siempre, también con sesión, y es el mismo al repetir la petición.
- `pago.url_pago`: a dónde redirigir para pagar. `null` con medios manuales o WhatsApp, si el pedido no quedó `pendiente_pago` y si el proveedor de pago falló (el pedido ya está creado: reintentar con `POST /pedidos/:codigo/pago`, que responde `{ url_pago }`).
- `whatsapp_url`: enlace `https://wa.me/…` con código, productos y total, solo si el medio es de proveedor `whatsapp` y la tienda tiene número; si no, `null`.
- Repetir con la misma `Idempotency-Key` devuelve 201 con el mismo pedido.

- `GET /mi/pedidos` → paginado `{ codigo, estado, estado_pago, medio_pago_nombre, moneda, total_cent, creado_en }`.
- Errores: `SESION_REQUERIDA` 401; `CARRITO_VACIO`, `CARRITO_LLENO`, `NO_VENDIBLE`, `SIN_PRECIO`, `SIN_STOCK`, `CANTIDAD_INVALIDA`, `CUPON_INVALIDO`, `CUPON_AGOTADO`, `MEDIO_PAGO_INVALIDO`, `ENVIO_NO_DISPONIBLE`, `TOTAL_CAMBIO` (trae la cotización nueva en `data`), `IDEMPOTENCIA_CONFLICTO`, `IDEMPOTENCIA_EN_CURSO` (con `Retry-After`), `CONFLICTO_VERSION` y `PEDIDO_NO_ADMITE_PAGO` 409.

### Avisos por email

No tienen rutas: salen de la bandeja `tienda_avisos` con `tienda.tareas` (reintentos a 1, 5, 30, 120 y 360 minutos; después `fallido`). Sin `enviarEmail` no se guarda nada.

| Destino | Eventos |
|---|---|
| Comprador | `pedido.creado`, `confirmado`, `en_preparacion`, `enviado`, `listo_para_retirar`, `cancelado`, `expirado`; `pago.rechazado`, `pago.reembolsado` |
| Comercio (`marca.contacto.email` vigente) | `pedido.creado`, `pedido.en_revision`, `pedido.por_vencer`, `pago.informado`, `pago.contracargo` |
| Titular y comercio | `solicitud.creada`, `solicitud.estado` (`solicitud.codigo`: solo titular) |

## Textos legales y solicitudes (ARCO y arrepentimiento)

**BORRADOR:** los textos por defecto y los plazos no fueron revisados por un abogado.

Base `/api/tienda`. Sin sesión. Disponible en todos los modos de venta.

### Textos

| Método y ruta | Respuesta (`data`) |
|---|---|
| `GET /legal` | `[{ documento, titulo, version, actualizado_en, borrador }]` |
| `GET /legal/:documento` | lo mismo más `contenido_md`; `documento`: `privacidad`, `terminos-y-condiciones`, `derechos-arco` (otro: 404) |

- `version` (entero) crece con cada guardado del texto, de los datos del responsable o de `marca.nombre` y `marca.contacto.email`, que las plantillas toman de la configuración vigente. `borrador: true` = plantilla por defecto.
- Claves del panel (`PUT /admin/configuracion/:clave`, `{ valor }`, `null` vuelve al respaldo): `legal.privacidad`, `legal.terminos`, `legal.arco` (Markdown, hasta 50000), `legal.responsable.nombre`, `.documento`, `.domicilio`, `.email`. No salen en `GET /config`.
- Solo en configuración fija: `legal.plazos = { accesoDiasCorridos: 10, rectificacionDiasHabiles: 5, arrepentimientoDiasCorridos: 10 }`, `legal.arrepentimientoDesde: 'entrega' | 'confirmacion'`, `legal.feriados: ['AAAA-MM-DD']` (vacío por defecto).
- Aceptación: el registro (`tienda_clientes`) y el checkout (`tienda_pedidos`) guardan solos `version_politica` (texto) y `aceptado_en`. No hay campo en el cuerpo: el front debe mostrar los enlaces a términos y privacidad.

### Solicitudes públicas

| Método y ruta | Entrada | Respuesta (`data`) |
|---|---|---|
| `POST /solicitudes` | `{ tipo, nombre, email, pedido_codigo?, mensaje? }` | 201 `{ codigo, estado, vence_en, verificacion_requerida }` |
| `GET /solicitudes/:codigo` | cabecera `X-Solicitud-Email` | Seguimiento |
| `POST /solicitudes/:codigo/verificar` | `{ email, codigo_verificacion }` (6 dígitos) | Seguimiento |
| `POST /solicitudes/:codigo/reenviar` | `{ email }` | `{ enviado: true }` |

- `tipo`: `acceso`, `rectificacion`, `cancelacion`, `oposicion`, `arrepentimiento`, `contacto`. `pedido_codigo` es obligatorio en `arrepentimiento` (no se informa si existe). Otros campos: 400.
- Límites: `solicitud` (5 por hora) por IP y por email normalizado en el alta y el reenvío; `consultaSolicitud` (20 cada 10 min) por IP en seguimiento y verificación. 429 `DEMASIADAS_PETICIONES` con `Retry-After`.
- Seguimiento: `{ codigo, tipo: 'arco'|'arrepentimiento'|'contacto', derecho, estado, creado_en, vence_en, cerrada_en, respuesta_resumen, verificada }`. Código o email incorrectos: 404 idéntico.
- El código de verificación llega con el email de alta, vale 24 h y admite 5 intentos. Errores 409: `CODIGO_INVALIDO`, `CODIGO_VENCIDO`, `CODIGO_BLOQUEADO` (reenviar en ambos), `SOLICITUD_NO_ADMITE_VERIFICACION`, `EMAIL_NO_DISPONIBLE`.
- `contacto` no se verifica ni tiene plazo. Sin `enviarEmail`, ninguna pide código (`verificacion_requerida: false`, estado `recibida`).
- El email al titular enlaza a `<urlPublica>/solicitudes/:codigo`: el front debe tener esa ruta (pide el email y el código).

### Estados

`recibida` → `en_verificacion` → `en_proceso` → `respondida` | `rechazada`; `vencida` al pasar `vence_en` (tarea `vencerSolicitudes`, cada 10 min). Al verificar pasa a `en_proceso` (una `vencida` sigue `vencida`). Sin verificar no se pasa de `en_verificacion`. Desde `vencida` se puede responder o rechazar. `respondida` y `rechazada` son finales.

`vence_en` es el plazo de respuesta, desde el alta (fin del día en `region.zonaHoraria`): acceso, días corridos; rectificación, cancelación y oposición, hábiles; arrepentimiento, `arrepentimientoDiasCorridos`.

### Panel

| Método y ruta | Permiso | Entrada y respuesta |
|---|---|---|
| `GET /admin/solicitudes` | `tienda_solicitudes.listar` | Query `estado?, tipo? (arco\|arrepentimiento\|contacto), derecho?, pagina?, por_pagina?` → `{ items, total, pagina, por_pagina, email_disponible }` |
| `GET /admin/solicitudes/:id` | `tienda_solicitudes.ver` | Ítem más `{ transiciones, arrepentimiento, email_disponible }` |
| `PUT /admin/solicitudes/:id` | `tienda_solicitudes.editar` | `{ estado, respuesta_resumen?, verificada_manualmente? }` → como el detalle |

- Ítem: `{ id, codigo, tipo, derecho, estado, nombre, email, pedido_codigo, pedido_id, mensaje, creado_en, actualizado_en, vence_en, dias_restantes, verificada_en, cerrada_en, respuesta_resumen, version_politica }`. `dias_restantes`: negativo si venció; `null` sin plazo o cerrada.
- `arrepentimiento` (`null` en otros): `{ pedido_coincide, plazo_hasta, dentro_de_plazo }`. `pedido_coincide`: el pedido existe y su email es el de la solicitud. Sin entregar todavía: `plazo_hasta: null`, `dentro_de_plazo: true`. Es informativo: nada se rechaza solo.
- `respuesta_resumen` (hasta 1000): sin datos personales; el titular lo ve en el seguimiento. La respuesta completa la envía el comercio desde su email.
- `verificada_manualmente: true` solo sin `enviarEmail` (con email, 400). Las `transiciones` no la contemplan: con `email_disponible: false` se puede pasar a `en_proceso` o `rechazada` marcándola.
- Errores 409: `TRANSICION_INVALIDA`, `SOLICITUD_SIN_VERIFICAR`, `CONFLICTO_VERSION`.
- Cada alta y cambio queda en `tienda_auditoria` (`recurso: 'solicitudes'`).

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

## HTML estático, metatags y sitemap

```js
const estatico = tienda.estatico({
  directorio,       // carpeta pública, exclusiva de la tienda (raíz de nginx)
  trabajo,          // carpeta NO pública: plantilla y bloqueo
  imagenesBase,     // '/api/imagenes' (o URL HTTPS) donde está express-greenborn-imagenes; null sin él
  basePanel,        // '/admin' por defecto; la misma `base` que `crearRutasAdmin` en el front
});                 // → { iniciar, publicar, regenerar, esperar, revisarVigencias, estado, middleware, detener }
```

| Método y ruta (`/api/tienda`) | Permiso | Respuesta |
|---|---|---|
| `GET /admin/estatico` | `tienda_configuracion.ver` | Sin `tienda.estatico()`: `{ disponible: false }`. Si no, `{ disponible: true, publicado, en_curso, pendientes, ultima }` |
| `POST /admin/estatico/regenerar` | `tienda_configuracion.editar` | 202 `{ encolado: true }` (no espera); sin `tienda.estatico()`, 501 `ESTATICO_NO_DISPONIBLE` |

- `pendientes`: `null` o `{ completo, productos, variantes }` (cantidades). `ultima`: `null` o `{ inicio, fin, completa, escritos, borrados, errores: [{ archivo, mensaje }], avisos, reintentar }`.
- `avisos`: `sin_https` (no hay canónicas, sitemap ni llms), `imagen_predeterminada`, `terminos_predeterminados`.
- Claves editables (`PUT /admin/configuracion/:clave`, `{ valor }`, `null` vuelve al respaldo): `seo.titulo`, `seo.descripcion`, `seo.imagenId`, `seo.twitter` (`@usuario`), `seo.atribucion` (una línea), `seo.terminos` (Markdown). Se leen con `GET /admin/configuracion`; no salen en `GET /config`. La línea de condición de atribución es fija.
- El front lleva en `index.html` las marcas `<!--tienda:head-->` y `<!--tienda:cuerpo-->`, sin `<title>` ni metatags propios.
- También se generan `/arco`, `/privacidad`, `/terminos-y-condiciones` y `/derechos-arco` (el front debe tener esas rutas); `/solicitudes/:codigo` es privada (`_app.html`).
- `/terminos-de-uso-de-datos` se genera sin scripts: es un enlace normal, no una ruta de la SPA.

### Límites para el front

- `seo_titulo`, `seo_descripcion` y `seo.titulo` van solo al HTML estático: no salen en la ficha pública ni en `GET /config` (3.20 E prohíbe datos SEO en el catálogo y la configuración en memoria). Al navegar, la SPA titula con nombre y ruta (3.20 L), así que su título puede diferir del de la primera carga, que el front no debe pisar. Formato del generador: `<nombre> | <marca>`; en inicio, `seo.titulo` o la marca.

## Firmas entre dominios

Los que todavía son stub lanzan `ErrorTienda('NO_IMPLEMENTADO', 501)`. Un dueño puede agregar métodos; no cambiar estas firmas sin avisar. Para probar contra un servicio ajeno sin implementar, reemplazarlo en el test: `entorno.ctx.servicios.precios.cotizar = async () => ({...})`.

### `stock` (implementado)
- `ajustar({ variante_id, cantidad | nuevo_fisico, tipo?, motivo?, usuario_id?, pedido_id? }, { trx })` → `{ variante_id, stock_fisico, stock_reservado }`. `tipo`: `ajuste|importacion|devolucion`.
  - Errores 409: `STOCK_NEGATIVO`; `STOCK_RESERVADO` si una baja deja el físico por debajo de `stock_reservado` (no aplica con `permite_sin_stock`). El `message` lista los pedidos y `data = { stock_reservado, pedidos: [{ pedido_id, codigo, cantidad }] }`. En la importación CSV se informa en la fila.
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
- Emite `catalogo.cambiado`. Las consultas públicas (`publico.*`) se responden desde un snapshot en `ctx.cache` que se recarga después de cada `catalogo.cambiado` y `precios.cambiados`; un `catalogo.cambiado` con `variante_id`/`variante_ids` y sin `producto_id` significa que solo cambió el stock y actualiza únicamente esas variantes (ver docs/PLAN_TIENDA_GENERICA.md, 3.17).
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
- `cambiarPassword({ usuario_id, token, password_actual, password })` → `POST /mi/password` `{ password_actual, password }` (sesión obligatoria; límite `cambioPassword`, por usuario). Misma política que el registro (8 a 128) y distinta de la actual. Errores: `PASSWORD_INCORRECTA` 400 (no 401, para no cerrar la sesión), `SIN_PASSWORD` 409. Conserva la sesión local de la petición, revoca las demás, anula los enlaces de recuperación y avisa por email. No puede cerrar sesiones de Google (las maneja el SSO). `GET /mi/perfil` incluye `tiene_password`.
- Cuentas sin contraseña (creadas con Google): no la definen desde la cuenta; la crean con "recuperar contraseña", que prueba que el email es suyo (requiere `clientes.registroLocal`; sin él siguen ingresando solo con Google).
- Los emails de verificación y recuperación salen directo con `ctx.enviarEmail` (no por `notificaciones`, para no persistir tokens). Contraseñas: `hashPassword` / `verificarPassword` (`util/password.js`). Emite `cuenta.registrada`, `cuenta.verificada`.

### `envios`, `mediosPago`, `contenidos`, `configuracion` (3D)
- `envios.cotizar({ codigo_postal, subtotal_cent, peso_g }, { trx })` → `[{ metodo_codigo, metodo_nombre, tipo, zona_nombre, costo_cent, plazo_texto, direccion_retiro, instrucciones }]` (`costo_cent` `null` en `convenir`; respeta `config.envios`).
- `envios.resolver({ metodo_codigo, codigo_postal?, subtotal_cent, peso_g }, { trx })` → una opción o `ENVIO_NO_DISPONIBLE` 409.
- `mediosPago.listarActivos({ total_cent? }, { trx })` → filas de `tienda_medios_pago` activas y utilizables (excluye `mercado_pago` sin `ctx.mercadoPago`; respeta mínimo y máximo).
- `mediosPago.obtenerActivo({ codigo, total_cent? }, { trx })` → fila o `MEDIO_PAGO_INVALIDO` 409.
- `solicitudes.crear({ tipo, pedido_codigo?, nombre, email, mensaje? })`, `seguimiento`, `verificar`, `reenviarCodigo`, `listar`, `detalle`, `cambiarEstado`, `vencer` (`servicios/solicitudes.js`; reemplaza a `contenidos.crearSolicitud`).
- `legal.documento({ documento }, { trx })`, `legal.listar()`, `legal.versionPolitica({ trx })` (`legal/versiones.js`).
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
- El estado inicial es `estadoInicial(medio)` (`dominio/estados.js`). Vencimiento: `horas_reserva` del medio o, por defecto, `venta.reservaMinutos` (60 minutos) si es `pendiente_pago` y `venta.reservaAConfirmarHoras` (168 horas) si es `a_confirmar`.
- Cambio de medio (`servicios/cambioMedio.js`): solo en `pendiente_pago` o `a_confirmar` con `estado_pago` `pendiente` o `rechazado` y reserva vigente (`puede_cambiar_medio` en la vista pública). Precios, promociones y cupón no se recalculan; sí el ajuste del medio y, si mueve el subtotal de tramo, el envío. El estado pasa al inicial del medio nuevo, se crea un intento nuevo y se anula el anterior. Un pago tardío sobre la orden vieja confirma solo si el importe coincide con el total vigente y el medio nuevo es con pago previo; si no, queda para revisar. El vencimiento se cuenta desde el alta del pedido (si ya pasó, hasta el plazo del medio desde ahora sin superar la reserva vigente).
- Al informar un comprobante la reserva se extiende a `venta.comprobanteRevisionHoras` (336). `venta.avisoVencimientoHoras` (48) antes de vencer se avisa al comercio (`pedido.por_vencer`). Los pedidos anteriores sin plazo reciben uno completo en la primera pasada de `expirarPedidos`.
- Un pedido admite hasta `venta.maximoUnidadesPedido` (500) unidades: 409 `MAXIMO_UNIDADES`.
- La tarea `conciliarPagos` (cada 10 minutos, hasta 50 órdenes, cada orden como mucho cada 6 horas; el registro de la última consulta vive en memoria) vuelve a consultar las de los últimos `venta.conciliacionDias` (30) días, salvo las reembolsadas por completo o con contracargo. Las claves `venta.*` de esta lista, salvo `reservaMinutos`, se editan desde el panel.

### `pagos` (4B)
- `crearIntento({ pedido_id, medio_pago, monto_cent, moneda, clave_idempotencia, vence_en }, { trx })` → fila de `tienda_pagos` (`intento` correlativo, estado `creando` en MP o `pendiente` en manual). Dentro de la transacción del checkout, sin HTTP.
- `iniciar({ pago_id })` → `{ url_pago }` (`null` en manual/WhatsApp). Fuera de transacción; reintentar usa la misma clave; si MP no responde, no lanza: `url_pago: null`.
- `consultar({ pedido_id })` → `{ estado: 'aprobado'|'pendiente'|'rechazado'|'sin_respuesta' }`; si está aprobado, llama a `pedidos.aplicarPago`.
- `cancelarPendientes({ pedido_id })` → cancela las órdenes abiertas en MP (fuera de transacción).
- `confirmarManual({ pedido_id, usuario_id })`, `reembolsar({ pedido_id, monto_cent, motivo, usuario_id, clave_idempotencia })`, `procesarNotificacion(aviso)` (el `procesar` del receptor).
- `conciliarRecientes()` (tarea `conciliarPagos`) y `conciliar({ pedido_id })` (`consultar-pago` del panel): aplican la orden de Mercado Pago con la misma lógica del webhook.
- Rutas propias: `POST /pedidos/:codigo/pago`, `/pedidos/:codigo/comprobante`, `/pedidos/:codigo/medio-pago[/cotizar]`, `GET /admin/pedidos/:id/pagos/:pago_id/comprobante`, `POST /admin/pedidos/:id/confirmar-pago`, `/admin/pedidos/:id/consultar-pago`, `/admin/pedidos/:id/reembolsos`.
- Proveedor (`pagos/proveedor*.js`): `{ iniciar(pedido, pago), consultar(pago), cancelar(pago), reembolsar(pago, { monto_cent, clave_idempotencia }) }`.

### `notificaciones` (4C)
- `encolar({ evento, destino, datos }, { trx })`: inserta en `tienda_avisos` dentro de la transacción del llamador. `datos` sin tokens ni documentos.
- `procesar()`: envía los pendientes con reintentos (lo llama `tareas/procesarBandeja.js`).
- 4C puede engancharse con `ctx.eventos.en(...)` al construir el servicio.

## Eventos

`emitir` acepta solo los declarados en `src/eventos.js`; también llegan al `alEvento` del proyecto.

| Evento | `datos` | Emite |
|---|---|---|
| `pedido.creado`, `pedido.confirmado`, `pedido.en_preparacion`, `pedido.enviado`, `pedido.listo_para_retirar`, `pedido.entregado`, `pedido.cancelado`, `pedido.expirado`, `pedido.en_revision`, `pedido.por_vencer` | `{ pedido_id, codigo }` | 4A |
| `pago.informado`, `pago.aprobado`, `pago.rechazado`, `pago.reembolsado`, `pago.contracargo` | `{ pedido_id, pago_id, monto_cent }` | 4B |
| `cuenta.registrada`, `cuenta.verificada` | `{ usuario_id }` | 3C |
| `solicitud.creada` | `{ codigo, tipo: 'arco'\|'arrepentimiento'\|'contacto' }` | solicitudes |
| `solicitud.arco` | `{ solicitud_id, codigo, derecho, creado_en, vence_en }` | solicitudes (SGI `solicitud_arco`) |
| `solicitud.arrepentimiento` | `{ solicitud_id, codigo, pedido_id, total_cent, moneda, creado_en }` (los tres del medio `null` si el pedido no coincide) | solicitudes (SGI `solicitud_arrepentimiento`) |
| `solicitud.cambiada` | `{ solicitud_id, codigo, estado }` | solicitudes |
| `catalogo.cambiado` | `{ producto_id?, variante_id?, variante_ids? }` (sin ids: todo) | 3A, stock |
| `precios.cambiados` | `{ lote_id?, variante_ids? }` (sin ids: todo) | 3B |
| `contenidos.cambiado` | `{ pagina_id }` | 3D |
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
