# tienda-demo

Demo de `@greenborn/express-greenborn-tienda` + `@greenborn/vue-greenborn-tienda` con tres configuraciones. Todo es local y de ejemplo: no cobra, no envía correo ni habla con Mercado Pago, el SGI o el SSO reales.

| `TIENDA_PERFIL` | Comercio | Venta | PWA al inicio |
|---|---|---|---|
| `indumentaria` | Hilo Austral | Mercado Pago (simulado) y transferencia, envío por zona y retiro, promoción y cupón `BIENVENIDA` | apagada |
| `ferreteria` | Ferretería El Tornillo Curvo | Transferencia y retiro | encendida |
| `whatsapp` | Almacén La Tranquera | Pedido por WhatsApp (número ficticio), retiro o a convenir | apagada |

Cada perfil tiene su base (`datos/<perfil>/`) y su HTML público (`publico/<perfil>/`), ambos fuera de git.

## Instalación (una vez)

Requiere Node >= 20.9 y que los paquetes `file:` del monorepo tengan su `node_modules` y su `dist/`.

```bash
cd tienda-demo/backend && npm install && npm run preparar   # crea .env con secretos al azar
cd ../frontend && npm install
```

El administrador es `ADMIN_EMAIL` / `ADMIN_PASSWORD` de `backend/.env`. El panel está en `/admin`.

## Desarrollo (`vite dev`)

El perfil sale de `TIENDA_PERFIL` en `backend/.env`; se puede anteponer `TIENDA_PERFIL=ferreteria` a cada comando (al seed, al back y al front por igual).

```bash
cd tienda-demo/backend
npm run seed                           # migra y carga datos (desde cero: npm run seed -- --reiniciar)
npm run estatico:publicar -- --plantilla
npm run dev                            # back en http://127.0.0.1:4310
```

En otras terminales:

```bash
cd tienda-demo/backend && npm run simulador:sgi   # 4311; eventos en http://127.0.0.1:4311/eventos
cd tienda-demo/backend && npm run simulador:mp    # 4312; solo perfil indumentaria
cd tienda-demo/frontend && npm run dev            # abrir http://localhost:5175
```

Los correos (verificación, avisos de pedido) se imprimen en la consola del back.

## Aviso de pedidos por Telegram (apagado por defecto)

1. En `backend/.env`: `TELEGRAM_AVISOS=1`, `TELEGRAM_API_BASE`, `TELEGRAM_BOT_TOKEN` (de @BotFather) y `TELEGRAM_CHAT_IDS`.
2. Reiniciar el back.

La dependencia `@greenborn/express-greenborn-telegram` ya está en `backend/package.json`; apagado, no se importa.

El bot del `.env` se guarda en la tabla `telegram_bot` de la base del perfil. A diferencia del resto de la demo, con `TELEGRAM_API_BASE=https://api.telegram.org` los mensajes son reales. No incluye la pantalla de `vue-greenborn-telegram`: necesita los permisos `telegram.*` en el SSO y una sección propia en el panel.

## HTML estático y compilación

```bash
cd tienda-demo/frontend && npm run build
cd ../backend && npm run estatico:publicar     # publica frontend/dist
npm run estatico:regenerar                     # rehace solo el HTML
```

Después de publicar la compilación, para volver a `vite dev` hay que repetir `npm run estatico:publicar -- --plantilla`.

## PWA (`demo:pwa`)

`vite dev` no registra el service worker. Este comando compila, publica y levanta el back en el 5175 (un solo origen). Sin `TIENDA_PERFIL` en la línea de comandos usa `ferreteria` (ignora el del `.env`). Cortar antes `vite dev`.

```bash
cd tienda-demo/backend
npm run seed                # con el mismo perfil
TIENDA_PERFIL=ferreteria npm run demo:pwa
```

- En `ferreteria` la PWA arranca encendida; en las otras se enciende en `/admin` → Configuración.
- Pago simulado con `demo:pwa` (perfil indumentaria): el back queda en el 5175, así que el simulador se levanta con `PORT=5175 npm run simulador:mp`.
- Push: apagado sin `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` y `VAPID_SUBJECT` (`npx web-push generate-vapid-keys`).
- Fuera de `localhost` la instalación y el push exigen HTTPS.

## Recorrido de los eventos del SGI

Con `simulador:sgi` levantado: arrancar el back (`servidor_iniciado`), ingresar mal una vez (`login_invalido`), crear o editar categoría y producto, cambiar un precio, hacer un cambio masivo, importar un CSV y confirmar el pago de un pedido (`compra_efectuada`). Con el simulador apagado se puede seguir comprando y administrando.

## Pruebas

```bash
cd tienda-demo/backend && npm test
```

Recorre la API de los tres perfiles con datos temporales y puertos efímeros, y cierra todo al terminar. Usa `frontend/dist` si existe; si no, la plantilla fuente.

## Detalles

- La demo admite comprobantes en PDF; se guardan en `datos/<perfil>/comprobantes/`.

- `indumentaria` declara `urlPublica: https://localhost:5175` porque Mercado Pago exige HTTPS; las canónicas salen con `https`. El simulador y los correos devuelven a `http://localhost:5175`.
- El simulador de Mercado Pago es el export `@greenborn/express-greenborn-tienda/simulador/mercadoPago`.
- Sin verificar: navegador (diseño, instalación, sin conexión, actualización, push) y nginx (`express-greenborn-tienda/nginx/`, con `root` en `publico/<perfil>`).
