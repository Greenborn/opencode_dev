# @greenborn/express-greenborn-flujos

Motor genérico de flujos para Express. Permite definir flujos como grafo (nodos de **comando** y **espera**), ejecutarlos a mano, ver el historial, activarlos o desactivarlos, cancelar una ejecución en curso y seguir el progreso en vivo por socket.

El paquete **no depende de SSO**: recibe `requirePermission` (middleware factory de `@greenborn/express-greenborn-sso-back`) y el emisor de socket por inyección. La tabla de definiciones `flujos` la posee el proyecto anfitrión; el paquete crea sus propias tablas de ejecuciones.

- Versión: 0.3.0
- Node: >= 20
- Peers: `express` ^4.21 o ^5, `knex` ^3

## Instalación

```bash
npm install @greenborn/express-greenborn-flujos@^0.3.0
```

Siempre con npm y versión (`^`), nunca `file:` ni `link:`.

## Uso

```js
import express from 'express';
import { crearMotorFlujos } from '@greenborn/express-greenborn-flujos';

const app = express();
app.use(express.json());

const motor = crearMotorFlujos({
  db,                                  // instancia knex
  tabla: 'flujos',                     // tabla de definiciones (la posee el host)
  recurso: 'flujos',                   // prefijo de permisos: flujos.listar, flujos.ejecutar, ...
  requirePermission,                   // sso.requirePermission(...permisos)
  socket: {                            // o null para no emitir progreso
    emitToRoom(sala, evento, payload) { /* io.to(sala).emit(evento, payload) */ },
  },
  salaProgreso: 'perm:flujos.ver',     // sala que recibe el progreso (por defecto)
  comandosPermitidos: null,            // null = sin lista blanca (ver Riesgos)
  maxEjecucionesConcurrentes: 2,
  logger: console,
});

app.use('/api/flujos', motor.router);
await motor.iniciar();                 // migración idempotente + marca huérfanas como error
```

`iniciar()` es asíncrono: esperarlo antes de atender requests.

### Opciones

| Opción | Default | Descripción |
|--------|---------|-------------|
| `db` | (obligatoria) | Instancia de knex. |
| `tabla` | (obligatoria) | Tabla de definiciones de flujos (columnas `id`, `nombre`, `descripcion`, `grafo`, `activo`, `updated_at`). |
| `recurso` | (obligatoria) | Prefijo de permisos `<recurso>.<accion>`. |
| `requirePermission` | (obligatoria) | Middleware factory del SSO: recibe permisos y devuelve middleware. |
| `socket` | (obligatoria, puede ser `null`) | Objeto con `emitToRoom(sala, evento, payload)`. `null` desactiva el progreso en vivo. |
| `salaProgreso` | `perm:flujos.ver` | Sala de permiso que recibe los eventos de progreso. |
| `comandosPermitidos` | `null` | Lista de ejecutables permitidos. `null` no exige lista. |
| `prefijo` | `flujos` | Prefijo de las tablas `<prefijo>_ejecuciones` y `<prefijo>_ejecucion_pasos`. |
| `timeoutPasoMs` | `600000` | Tiempo máximo por paso de comando (10 min). |
| `maxSalidaBytes` | `65536` | Salida máxima guardada por paso; lo que excede se corta con la marca `[salida truncada]`. |
| `intervaloSalidaMs` | `250` | Throttle de los eventos de salida en vivo. |
| `maxEjecucionesConcurrentes` | `2` | Ejecuciones simultáneas de flujos distintos. |
| `logger` | `console` | Objeto con `info`, `warn` y `error`. |

Las opciones numéricas deben ser enteros mayores a 0; si no, `crearMotorFlujos` lanza error.

## Modelo de grafo

Se usa el formato de `@greenborn/vue-greenborn-node-editor` (`version: 1`, `nodos` y `conexiones`). Los nodos son:

- **comando**: `datos: { ejecutable: string, argumentos: string[] }`. Se ejecuta con `child_process.spawn` **sin shell** (`shell: false`). Nada de concatenar strings.
- **espera**: `datos: { segundos: number }`, entre 0 y 3600.

Límites: 500 nodos y 1000 conexiones. El grafo no puede tener aristas que formen ciclos ni ids repetidos. La ejecución es secuencial en orden topológico; si un paso falla o se cancela, los siguientes quedan `omitido`.

## Ciclos, variables y nodos del host (0.3.0)

- **para** (`datos: { modo: 'lista', lista, variable } | { modo: 'veces', veces, variable }`) y **mientras** (`datos: { izquierda, operador, derecha, maxIteraciones, variable? }`). Tienen dos salidas: el puerto `cuerpo` se repite y `salida` sigue al terminar. El grafo sigue sin aristas hacia atrás y el cuerpo no puede recibir conexiones desde fuera. Máximo 1000 iteraciones; en `mientras`, superar `maxIteraciones` es error. Cada nodo es un solo paso que acumula la salida de sus iteraciones.
- **Variables**: `datos.variable` guarda el resultado del nodo. Se usan con `{{nombre.campo}}` en argumentos, prompts y condiciones. Una variable inexistente se deja como está en argumentos y prompts, y se vacía en condiciones. Ojo: el valor puede venir de datos externos; no lo pases a un shell ni a un agente sin evaluarlo.
- **nodosPersonalizados**: `{ tipo: { validar?(datos), ejecutar(datos, { signal, interpolar }), disparador? } }`. El paquete no chequea permisos por nodo.
- **Disparadores**: `motor.servicio.disparar(flujoId, nodoId, { variables, disparo })` ejecuta desde un nodo disparador; si el flujo está ocupado queda en una cola en memoria (hasta 100).

## Endpoints

Todas las rutas exigen su permiso. Sin permiso responden 403 (lo hace `requirePermission`).

| Método | Ruta | Permiso | Descripción |
|--------|------|---------|-------------|
| GET | `/` | `flujos.listar` | Lista paginada (`page`, `pageSize`, `search`, `sortField`, `sortOrder`). Devuelve resumen con `cantidad_nodos`, sin grafo. |
| GET | `/:id` | `flujos.ver` | Definición completa con grafo. |
| POST | `/` | `flujos.crear` | Crea un flujo. 400 con `errors` si el grafo no es válido. |
| PUT | `/:id` | `flujos.editar` | Edita. 409 si el flujo tiene una ejecución en curso. |
| DELETE | `/:id` | `flujos.eliminar` | Elimina. 409 si hay ejecución en curso. El historial se conserva. |
| PATCH | `/:id/activo` | `flujos.activar` | Body `{ activo: boolean }`. Desactivar no cancela una ejecución en curso. |
| POST | `/:id/ejecuciones` | `flujos.ejecutar` | Lanza una ejecución manual. 201 con `{ ejecucion_id }`. 409 si está desactivado, si ya corre o si se superó el límite global. |
| POST | `/ejecuciones/:ejecucionId/cancelar` | `flujos.ejecutar` | Cancela la ejecución (SIGTERM al proceso del paso actual). 404 si no está en curso. |
| GET | `/ejecuciones/en-curso` | `flujos.ver` | Estado actual de las ejecuciones en curso, con pasos y salida en memoria. |
| GET | `/ejecuciones` | `flujos.historial` | Historial global (`flujo_id`, `estado`, paginado). |
| GET | `/ejecuciones/:ejecucionId` | `flujos.historial` | Detalle con pasos y salidas. |
| GET | `/:id/ejecuciones` | `flujos.historial` | Historial de un flujo. |

Errores: `{ status: false, message, errors? }` con 400, 404, 409 o 500.

Nota: `/ejecuciones/...` se declara antes de `/:id`, así no lo captura el parámetro.

## Progreso en vivo (socket)

Los eventos se emiten **solo a la sala de permiso** (`perm:flujos.ver` por defecto). Nunca por broadcast. El host debe sincronizar las salas por permiso (en SSO, `sincronizarSalasSocket`).

| Evento | Payload |
|--------|---------|
| `flujos:ejecucion:inicio` | `{ ejecucion_id, flujo_id, flujo_nombre, total_pasos }` |
| `flujos:ejecucion:paso` | `{ ejecucion_id, orden, nodo_id, estado }` (`pendiente`, `en_curso`, `ok`, `error`, `omitido`, `cancelado`) |
| `flujos:ejecucion:salida` | `{ ejecucion_id, nodo_id, orden, fragmento }` (con throttle) |
| `flujos:ejecucion:fin` | `{ ejecucion_id, estado, error }` (`completado`, `error`, `cancelado`) |

## Tablas

- `flujos` (la posee el host, sin cambios).
- `flujos_ejecuciones`: `id`, `flujo_id`, `flujo_nombre` (snapshot), `estado` (`en_curso`, `completado`, `error`, `cancelado`), `disparo` (`manual`), `usuario_id`, `iniciado_en`, `terminado_en`, `paso_actual`, `total_pasos`, `error`.
- `flujos_ejecucion_pasos`: `id`, `ejecucion_id` (FK con borrado en cascada), `nodo_id`, `orden`, `tipo`, `estado`, `salida`, `codigo_salida`, `iniciado_en`, `terminado_en`.

La migración usa `hasTable` y `hasColumn`: se puede correr varias veces sin romper el esquema.

## Permisos sugeridos

| Permiso | Uso |
|---------|-----|
| `flujos.listar`, `flujos.ver`, `flujos.crear`, `flujos.editar`, `flujos.eliminar` | ABM de definiciones. |
| `flujos.activar` | Activar y desactivar. |
| `flujos.ejecutar` | Lanzar y cancelar ejecuciones. Separado de `flujos.editar` a propósito. |
| `flujos.historial` | Historial completo y salidas persistidas. |

El paquete solo exige los permisos; los asigna el proyecto anfitrión.

## Ciclo de vida

- `iniciar()` marca como `error` (motivo `interrumpida por reinicio`) las ejecuciones que quedaron en curso por un reinicio del server. No se reanudan.
- Una sola ejecución por flujo a la vez (409 si ya corre).
- Hasta `maxEjecucionesConcurrentes` flujos distintos en paralelo (409 si se supera). No hay cola.
- Desactivar un flujo no afecta a una ejecución ya lanzada.

## Riesgos (leer antes de usar)

- **Ejecutar comandos en el server es de alto riesgo.** Por eso se usa `spawn` sin shell y permisos separados (`flujos.ejecutar`).
- **Sin lista blanca por defecto** (`comandosPermitidos: null`). Esto se aceptó para la versión 0.1.0 porque el acceso queda restringido al rol ADMIN. Antes de abrir el panel a otros roles, configurar una lista blanca.
- Solo ejecución manual en 0.1.0. No hay programación (cron) ni reanudación tras reinicio.

## Desarrollo

```bash
npm install
npm test
```

Los tests usan `node --test` con SQLite en memoria (`better-sqlite3`) y `supertest`. Los comandos de prueba son el propio binario de node (`process.execPath`), así no dependen de utilidades del sistema.

## Licencia

MIT
