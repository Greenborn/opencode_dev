# @greenborn/express-greenborn-tienda

Backend de tienda online genérica y configurable (Express + Knex): catálogo, precios y listas de precios, carrito, checkout, pedidos, pagos, clientes, envíos, contenidos, solicitudes y panel. Contrato HTTP y de servicios en [CONTRATO.md](CONTRATO.md). Contraparte: `@greenborn/vue-greenborn-tienda`.

Requiere Node >= 20.9, `@greenborn/express-greenborn-sso-back` >= 1.17.1 (con `rbac: true`) y `@greenborn/express-greenborn-mercado-pago` >= 1.1.0.

## Montaje

```js
import { crearTienda, TIENDA_MIGRATIONS_DIR } from '@greenborn/express-greenborn-tienda';
import { MIGRACIONES_NOTIFICACIONES } from '@greenborn/express-greenborn-mercado-pago';
import { SSO_MIGRATIONS_DIR } from '@greenborn/express-greenborn-sso-back/migrations';

await knex.migrate.latest({ directory: [SSO_MIGRATIONS_DIR, MIGRACIONES_NOTIFICACIONES, TIENDA_MIGRATIONS_DIR] });

const tienda = crearTienda({
  knex, sso, config,
  secretoPedidos: process.env.TIENDA_SECRETO_PEDIDOS, // mínimo 32 caracteres
  imagenes,                                           // opcional
  comprobantes: { directorio: 'datos/comprobantes' }, // opcional: admite comprobantes en PDF (ver "Comprobantes de pago")
  mercadoPago: { cliente, secretoWebhook },           // opcional
  enviarEmail,                                        // obligatorio con clientes.registroLocal
  alEvento,                                           // opcional
  logger: console,
});
await tienda.listo;

app.use(tienda.webhooks);                 // antes de express.json()
app.use(express.json({ limit: '200kb' }));
app.use('/api/user', sso.router);
app.use('/api/tienda', tienda.router);
tienda.estatico({ directorio: 'publico', trabajo: 'trabajo', imagenesBase: '/api/imagenes' }); // antes de iniciar las tareas
tienda.tareas.iniciar(); // incluye la pasada completa del HTML estático
```

SQLite: activar en cada conexión `foreign_keys = ON` (obligatorio), `journal_mode = WAL` y `busy_timeout = 5000`, con un solo proceso.

La configuración (`tienda.config.js`), sus valores por defecto y los límites están en `src/config/esquema.js`. Los secretos van solo en `.env`.

### Actualización desde 0.1.0

Volver a correr `knex.migrate.latest` con `TIENDA_MIGRATIONS_DIR`. Migraciones nuevas: `20270101000010` (columna `tienda_pagos.comprobante_archivo`) y `20270101000011` (permisos `tienda_avisos.ver` y `tienda_avisos.reintentar`, asignados al rol `TIENDA_ADMIN`). Cambian además estos comportamientos: las reservas sin pago previo vencen, `transicion` ya no confirma un pedido `pendiente_pago` y un ajuste no puede dejar el stock por debajo de lo reservado.

### Configuración vigente

Lo guardado desde el panel (`tienda_configuracion`) reemplaza a la configuración fija, también en los correos y en las plantillas legales (nombre y email de contacto). En el código se lee con `configuracion.vigente({ trx })`.

## Stock, reservas y pagos

- Un ajuste o una importación que dejaría el stock físico por debajo del reservado se rechaza (`STOCK_RESERVADO`, con los pedidos afectados), salvo en productos con `permite_sin_stock`.
- Toda reserva vence: `horas_reserva` del medio de pago o, si no tiene, `venta.reservaMinutos` (60 minutos, pago en línea y transferencia) o `venta.reservaAConfirmarHoras` (168 h: efectivo, WhatsApp). Al informar un comprobante se extiende a `venta.comprobanteRevisionHoras` (336 h) y `venta.avisoVencimientoHoras` (48 h) antes de vencer se avisa al comercio. Tope por pedido: `venta.maximoUnidadesPedido` (500). Salvo `reservaMinutos`, estas claves se editan desde el panel.
- Un pedido `pendiente_pago` solo se confirma desde el panel con `POST /admin/pedidos/:id/confirmar-pago` (permiso `tienda_pagos.confirmar`).
- Conciliación con Mercado Pago: la tarea `conciliarPagos` (cada 10 minutos) y `POST /admin/pedidos/:id/consultar-pago` recuperan pagos, reembolsos y contracargos cuyo aviso no llegó, hasta `venta.conciliacionDias` (30) días.
- El comprador puede cambiar el medio de pago de un pedido sin pago (`POST /pedidos/:codigo/medio-pago`), como máximo 10 veces.

## Comprobantes de pago

Imagen (requiere `imagenes`) o PDF (requiere `comprobantes: { directorio }`), hasta 5 MB. Los PDF se guardan en esa carpeta, que no puede ser pública (`estatico()` rechaza que una contenga a la otra) y **debe incluirse en los respaldos** junto con la base y las imágenes. Se descargan desde el panel con `tienda_pagos.confirmar`.

## Avisos fallidos

Los emails y las notificaciones de Mercado Pago que agotaron sus reintentos se ven y reencolan en `/admin/avisos` (`tienda_avisos.ver` y `tienda_avisos.reintentar`).

## Cuenta del cliente y límites de uso

Cambio de contraseña con sesión (`POST /api/tienda/mi/password`): pide la actual, cierra las demás sesiones locales y avisa por email. Las cuentas creadas con Google no tienen contraseña: la definen con "recuperar contraseña" (con `clientes.registroLocal`).

Los límites de uso se configuran con `limites.<nombre>: { maximo, ventanaMs }`; al superarlos se responde 429 `DEMASIADAS_PETICIONES` con `Retry-After`. Son por IP (requieren `trust proxy` detrás de un proxy), salvo `cambioPassword` (5 cada 15 min, por usuario). Entre ellos: `carrito` (60 cada 10 min), `cotizacion` y `cotizacionEnvio` (120 cada 10 min) y `cambioMedio` (30 cada 10 min). La lista completa está en `src/config/esquema.js`.

## Listas de precios

El panel las administra (`tienda_precios.ver` y `tienda_precios.editar`). Cada cliente puede tener asignada una; sin ella usa la predeterminada.

## Exportación CSV

El panel descarga pedidos, clientes y catálogo (`GET /admin/exportaciones/{pedidos,clientes,productos}`) con el permiso de lectura de cada recurso y los filtros del listado. Las celdas que Excel tomaría como fórmula salen precedidas de `'`; el catálogo se puede volver a importar. Detalle en `CONTRATO.md`.

## Rutas de compra, pagos y avisos

Bajo `/api/tienda` (detalle de cuerpos y permisos en [CONTRATO.md](CONTRATO.md)):

- Carrito: `POST|GET /carrito`, `POST /carrito/items`, `PUT|DELETE /carrito/items/:id`, `PUT|DELETE /carrito/cupon`, `POST /mi/carrito/fusionar`.
- Checkout: `POST /checkout/cotizar`, `POST /checkout` (idempotente).
- Pedidos: `GET /pedidos/:codigo`, `GET /mi/pedidos`, `GET /mi/pedidos/:codigo`, `POST /mi/pedidos/:codigo/cancelar`; panel: `GET /admin/pedidos`, `GET /admin/pedidos/:id`, `POST /admin/pedidos/:id/transicion`, `POST /admin/pedidos/:id/notas`.
- Pagos: `POST /pedidos/:codigo/pago`, `POST /pedidos/:codigo/comprobante`, `POST /pedidos/:codigo/medio-pago[/cotizar]`, `GET /admin/pedidos/:id/pagos/:pago_id/comprobante`, `POST /admin/pedidos/:id/confirmar-pago`, `POST /admin/pedidos/:id/consultar-pago`, `POST /admin/pedidos/:id/reembolsos`.
- Avisos fallidos: `GET /admin/avisos`, `POST /admin/avisos/reintentar`.
- Avisos de Mercado Pago: `POST /api/tienda/webhooks/mercadopago` (`tienda.webhooks`). Los emails de aviso no tienen rutas: salen con `tienda.tareas`.

## Textos legales, ARCO y arrepentimiento

> **BORRADOR:** las plantillas y los plazos no fueron revisados por un abogado. Validarlos antes de publicar la tienda.

- Política de privacidad, términos y condiciones y derechos ARCO: `GET /legal` y `GET /legal/:documento`, editables desde el panel (`legal.*`).
- Solicitudes sin sesión: `POST /solicitudes`, `GET /solicitudes/:codigo` (cabecera `X-Solicitud-Email`), `POST /solicitudes/:codigo/verificar` y `/reenviar`; panel en `/admin/solicitudes`.
- Avisan por email al titular y al comercio y registran en el SGI sin datos personales.
- Configurar `legal.feriados` cada año (sin ellos, los días hábiles solo excluyen sábados y domingos) y `trust proxy` para que el límite por IP funcione detrás de nginx.
- nginx: agregar `solicitudes` a las rutas privadas si se usa una configuración propia.

Contrato HTTP completo en [CONTRATO.md](CONTRATO.md).

## Simulador de Mercado Pago

`import { crearSimuladorMercadoPago } from '@greenborn/express-greenborn-tienda/simulador/mercadoPago';` Solo para demos y pruebas locales.

## HTML estático, metatags y sitemap

Cada URL pública es un archivo HTML en una carpeta que sirve nginx (o `estatico.middleware`) sin pasar por Node ni por la base, con metatags, JSON-LD, copias `.gz` y `.br`, `sitemap*.xml`, `robots.txt` y `llms.txt`. Se regenera solo al cambiar catálogo, precios, contenidos, vigencias o configuración, y entero al arrancar.

```js
const estatico = tienda.estatico({ directorio, trabajo, imagenesBase: '/api/imagenes' }); // basePanel: '/admin'
await estatico.publicar({ compilado: 'dist' });        // tras cada compilación (npm run estatico:publicar)
await estatico.publicar({ plantilla: 'index.html' });  // en desarrollo, con la plantilla fuente
await estatico.regenerar();                            // rehace todo (npm run estatico:regenerar)
app.use(estatico.middleware);                          // solo sin nginx; antes de otros estáticos
```

- `directorio` debe estar vacía o haber sido generada por la tienda; `trabajo` no puede estar dentro ni al revés. Ambas fuera de git.
- La plantilla (`index.html`) lleva `<!--tienda:head-->` y `<!--tienda:cuerpo-->` y no trae `<title>`, description, robots, theme-color, canonical ni Open Graph.
- Vite no debe compilar sobre `directorio` (`emptyOutDir` la vaciaría). En desarrollo:

```js
import { tiendaEstatico } from '@greenborn/express-greenborn-tienda/estatico/vite';
export default { plugins: [tiendaEstatico({ directorio: '../backend/publico' })] };
```

- nginx: ejemplo en `nginx/tienda.conf`; copiar `nginx/snippets/` a `/etc/nginx/snippets/`. Sin pasar por Express, las cabeceras de seguridad las pone el snippet. El HSTS del snippet no incluye `includeSubDomains` ni `preload` (opt-in, ver el comentario del archivo). En cambio, `sso.securityMiddleware` (lo que responde Express) activa ambos por defecto: para que coincidan, `createSsoAuth({ security: { hstsIncludeSubDomains: false, hstsPreload: false } })`. Con otra base del panel, cambiar `admin` en la lista de rutas privadas y pasar `basePanel`.
- Sin `marca.urlPublica` HTTPS (o `localhost`) no se emiten canónicas, sitemap ni `llms.txt`.
- El texto de términos por defecto es un borrador: debe revisarlo un asesor legal.
- Estado y regeneración desde el panel, claves `seo.*` y límites para el front: [CONTRATO.md](CONTRATO.md).

## PWA, imágenes y push

```js
const tienda = crearTienda({ /* ... */ imagenes, notificaciones }); // notificaciones: solo con pwa.push
app.use(tienda.pwa({ swFile: 'dist/sw.js' }));                       // antes de los estáticos
```

`tienda.pwa()` requiere `@greenborn/vue-greenborn-pwa` ^0.3.0 (y `sharp`, que ya trae `imagenes`). Se enciende con `pwa.activa` (configuración o panel) y necesita logo o ícono público y HTTPS o `localhost`. Inactiva: manifest, íconos y `offline.html` responden 404 y `/sw.js` entrega el service worker de baja. nginx debe derivar `/sw.js`, `/manifest.webmanifest`, `/offline.html` y `/pwa/` a Node.

Push (`pwa.push: true`, apagado por defecto): pasar `notificaciones = createNotificaciones({ knex, authMiddleware: sso.authMiddleware, userField: 'user', vapid })` y migrar su tabla con `createPushSubscriptionsMigration({ userTable: 'user' })`. La tienda monta el router en `/api/tienda/mi/push`; no montarlo aparte.

## Aviso de pedidos por Telegram

Opcional, con `@greenborn/express-greenborn-telegram` (se inyecta su servicio de bots; la tienda no lo importa). La tabla de bots y su administración son las del paquete (ver su README).

```js
import { crearServicioBots } from '@greenborn/express-greenborn-telegram';
import { crearAvisosTelegram } from '@greenborn/express-greenborn-tienda';

const bots = crearServicioBots({ knex, logger });
const telegram = crearAvisosTelegram({ bots, urlPanel: 'https://tienda.example/admin', logger }); // urlPanel, eventos y locale opcionales
const tienda = crearTienda({ /* ... */ alEvento: telegram.alEvento });
```

Avisa a todos los bots activos en `pedido.creado`, `pedido.confirmado`, `pedido.en_revision`, `pago.informado` y `pago.contracargo` (se puede acotar con `eventos`). El mensaje lleva código o número de pedido, importe y unidades, sin datos del comprador. El envío no demora la compra; un fallo se registra y no la afecta. No hay reintento persistente: un aviso fallido tras los reintentos del paquete se pierde.

## Registro de eventos en el SGI

Opcional, con `@greenborn/express-greenborn-sgi-eventos` (se inyecta; usa `SGI_EVENTOS_URL` y `SGI_EVENTOS_API_KEY`, y sin ellas no envía nada).

```js
import sgiEventos from '@greenborn/express-greenborn-sgi-eventos';
import { crearAvisosSgi } from '@greenborn/express-greenborn-tienda';

const avisos = crearAvisosSgi({ sgi: sgiEventos.crear({ app: 'tienda' }), logger: console }); // ventanaLoginMs: 5 min
const tienda = crearTienda({ /* ... */ alEvento: avisos.alEvento }); // con otro alEvento, componer ambas funciones
app.post('/api/user/login', avisos.observarLogin);                   // antes de sso.router
app.use('/api/user', sso.router);
app.listen(puerto, () => avisos.servidorIniciado({ modo_venta: tienda.config.venta.modo, entorno: process.env.NODE_ENV, puerto }));
```

| `tipo` en el SGI | Cuándo |
|---|---|
| `servidor_iniciado` | Arranque del back |
| `categoria_creada`, `categoria_actualizada` | Alta o edición de categoría |
| `producto_creado`, `producto_actualizado` | Alta o edición de producto o variante |
| `precio_modificado` | Cambio o baja de un precio |
| `precios_masivos` | Lote aplicado o revertido, o precios cambiados por importación |
| `importacion_catalogo` | Importación CSV aplicada |
| `compra_efectuada` | Pedido confirmado (después del commit) |
| `login_invalido` | Ingreso local rechazado (401 o 429): uno al instante y un resumen por ventana |
| `solicitud_arco`, `solicitud_arrepentimiento` | Alta de una solicitud |

No se envían datos personales, contraseñas ni textos escritos por clientes. No hay reintentos: si el SGI no responde, se registra un aviso y la operación sigue.

## Tests

`npm install && npm test`
