# Plan: motor de flujos genérico (back + front)

Fecha: 2026-12-22
Origen de necesidad: `sistema-gestion-interno` → `#/admin/flujos` (hoy solo CRUD del grafo, sin ejecución).

## 1. Objetivo

Crear dos paquetes nuevos del monorepo, con scope `@greenborn`, versión inicial `0.1.0`:

| Paquete | Carpeta | Rol |
|---------|---------|-----|
| `@greenborn/express-greenborn-flujos` | `express-greenborn-flujos/` | Motor de ejecución de flujos en el server: definiciones persistidas, ejecución de comandos, historial, activar/desactivar, progreso en vivo por socket. |
| `@greenborn/vue-greenborn-flujos` | `vue-greenborn-flujos/` | Componentes Vue: panel de administración de flujos (lista, editor de grafo, historial, progreso de ejecución en curso). |

Requisitos del pedido original:
- Definir **comandos** que ejecuta el server (nodos de tipo `comando`, ejecutados en orden del grafo).
- **Historial de ejecuciones** (quién, cuándo, estado, salida por paso).
- Cada flujo se puede **activar / desactivar**.
- Mientras un flujo corre, la vista muestra el **progreso actual** (paso activo, n/m, estado por nodo, salida en vivo).
- **RBAC** con el paquete SSO propio (`express-greenborn-sso-back` / `vue-greenborn-sso-front`), permisos granulares `<recurso>.<accion>`.
- Se instala en `sistema-gestion-interno` **con npm** (`^0.1.0`), nunca `file:`/`link:`.
- **No se publica en npm** hasta que el usuario lo confirme explícitamente: al terminar la implementación se avisa.

## 2. Decisiones por defecto (cambiarlas antes de implementar si no sirven)

1. Grafo: se reutiliza el formato JSON de `vue-greenborn-node-editor` (`version: 1`, `nodos`, `conexiones`), el mismo que ya guarda `sgi-backend` en `flujos.grafo`. Así el CRUD existente no cambia de formato.
2. Ejecución **secuencial** por orden topológico del grafo (un nodo a la vez). Sin paralelismo en 0.1.0.
3. Tipos de nodo en 0.1.0: `comando` (ejecuta un comando de shell o `spawn` de lista de argumentos) y `espera` (pausa en segundos). Un nodo desconocido falla la ejecución con mensaje claro.
4. **Seguridad de comandos**: el comando se guarda como `{ ejecutable, argumentos: [] }` y se ejecuta con `child_process.spawn` **sin shell** (`shell: false`). Nada de concatenar strings. Lista blanca opcional por configuración del host (`comandosPermitidos`); si se configura, comandos fuera de la lista se rechazan al guardar y al ejecutar.
5. Permisos (se definen en el SSO del proyecto anfitrión, el paquete solo los exige):
   - `flujos.listar`, `flujos.ver`, `flujos.crear`, `flujos.editar`, `flujos.eliminar`
   - `flujos.activar` (activar/desactivar)
   - `flujos.ejecutar` (lanzar una ejecución manual)
   - `flujos.historial` (ver historial y salidas)
   - Los nombres se parametrizan con `recurso: 'flujos'` por si el host quiere otro prefijo.
6. Un flujo desactivado no se puede ejecutar (ni manual ni programado). Rechazo 409 con mensaje.
7. Una sola ejecución en curso por flujo (si ya corre, 409). Varios flujos distintos pueden correr a la vez, con un límite global configurable (`maxEjecucionesConcurrentes`, default 2).
8. Cancelación: `flujos.ejecutar` permite cancelar la ejecución en curso (SIGTERM al proceso del paso actual, estado `cancelado`).
9. Persistencia: tablas propias del paquete con prefijo configurable (`flujos_ejecuciones`, `flujos_ejecucion_pasos`), creadas por migración idempotente que expone el paquete (`hasTable`/`hasColumn`, según AGENTS.md del proyecto). La tabla `flujos` la sigue poseyendo el host; el paquete recibe `tabla: 'flujos'` por parámetro.
10. Sin TypeScript, sin librerías nuevas más allá de `knex` (inyectado), `express` (inyectado) y el socket del host (inyectado).
11. Ningún `||` como fallback silencioso de parámetros requeridos; argumentos obligatorios se validan y lanzan error explícito. Ningún `catch` vacío.
12. Demos en puerto **5175** (regla de `opencode_dev/greenborn_1/AGENTS.md`).

## 3. Contrato del paquete back (`express-greenborn-flujos`)

### 3.1 Inicialización (inyección, sin importar SSO)

```js
import { crearMotorFlujos } from '@greenborn/express-greenborn-flujos';

const motor = crearMotorFlujos({
  db,                               // instancia knex
  tabla: 'flujos',                  // tabla de definiciones (la posee el host)
  recurso: 'flujos',                // prefijo de permisos
  requirePermission,                // sso.requirePermission (middleware factory)
  socket,                           // emisor: { emitToRoom(sala, evento, payload) } o similar
  comandosPermitidos: null,         // null = sin lista blanca; array de ejecutables si se configura
  maxEjecucionesConcurrentes: 2,
  logger: console,
});
app.use('/api/flujos', motor.router);
motor.iniciar();                    // migración idempotente + limpieza de ejecuciones huérfanas
```

`iniciar()` marca como `error` (motivo: "interrumpida por reinicio") las ejecuciones que quedaron en `en_curso` de una corrida anterior del server.

### 3.2 Modelo de datos

**Tabla `flujos` (host):** `id`, `nombre`, `descripcion`, `grafo` (JSON texto), `activo` (bool), `updated_at`. Igual a la actual en `sgi-backend`, sin cambios.

**Tabla `flujos_ejecuciones`:**

| Columna | Tipo | Notas |
|---------|------|-------|
| id | increments | PK |
| flujo_id | integer | FK lógica a `flujos.id` |
| estado | string(20) | `en_curso` · `completado` · `error` · `cancelado` |
| disparo | string(20) | `manual` (0.1.0) |
| usuario_id | integer nullable | quien la lanzó |
| iniciado_en / terminado_en | datetime | |
| paso_actual | integer nullable | índice de nodo en curso (para el progreso) |
| total_pasos | integer | cantidad de nodos ejecutables |
| error | text nullable | mensaje final |

**Tabla `flujos_ejecucion_pasos`:** `id`, `ejecucion_id` (FK, borrado en cascada), `nodo_id`, `orden`, `tipo`, `estado` (`pendiente` · `en_curso` · `ok` · `error` · `omitido` · `cancelado`), `salida` (text, truncada a 64 KB con marca de truncado), `codigo_salida` (int nullable), `iniciado_en`, `terminado_en`.

### 3.3 Endpoints REST

| Método | Ruta | Permiso | Descripción |
|--------|------|---------|-------------|
| GET | `/` | `flujos.listar` | Lista paginada (mismo contrato que `crud`: `page`, `pageSize`, `sortField`, `sortOrder`, `search`). |
| GET | `/:id` | `flujos.ver` | Definición completa con grafo. |
| POST | `/` | `flujos.crear` | Crea flujo. Valida grafo (límites actuales: 500 nodos, 1000 conexiones) y tipos de nodo. |
| PUT | `/:id` | `flujos.editar` | Edita. Rechaza si hay ejecución en curso de ese flujo (409). |
| DELETE | `/:id` | `flujos.eliminar` | Borra flujo; rechaza si hay ejecución en curso. El historial se conserva con `flujo_id` y nombre snapshot. |
| PATCH | `/:id/activo` | `flujos.activar` | Body `{ activo: boolean }`. Desactivar **no** cancela una ejecución en curso (se documenta; cancelar es acción aparte). |
| POST | `/:id/ejecuciones` | `flujos.ejecutar` | Lanza ejecución. 201 con `{ ejecucion_id }`. 409 si inactivo o ya corre. |
| POST | `/ejecuciones/:ejecucionId/cancelar` | `flujos.ejecutar` | Cancela la ejecución en curso. |
| GET | `/:id/ejecuciones` | `flujos.historial` | Historial paginado del flujo. |
| GET | `/ejecuciones` | `flujos.historial` | Historial global (filtros: `flujo_id`, `estado`). |
| GET | `/ejecuciones/:ejecucionId` | `flujos.historial` | Detalle con pasos y salidas. |
| GET | `/ejecuciones/en-curso` | `flujos.ver` | Estado actual de todas las ejecuciones en curso (para pintar progreso al abrir la vista). |

Errores: `{ status: false, message, errors? }` con 400, 404, 409, 403 (lo da `requirePermission`), 500.

### 3.4 Ejecución y progreso en vivo

- Motor en memoria: `Map<ejecucionId, estado>`; la BD guarda el historial, la memoria guía la ejecución.
- Eventos por socket, emitidos **solo a la sala de permiso** (`perm:flujos.historial`, o el equivalente que indique el host). Nunca `broadcast` (AGENTS.md del proyecto lo prohíbe para datos restringidos):
  - `flujos:ejecucion:inicio` `{ ejecucion_id, flujo_id, total_pasos }`
  - `flujos:ejecucion:paso` `{ ejecucion_id, orden, nodo_id, estado }`
  - `flujos:ejecucion:salida` `{ ejecucion_id, nodo_id, fragmento }` (salida en vivo, con throttle de ~250 ms)
  - `flujos:ejecucion:fin` `{ ejecucion_id, estado, error? }`
- El progreso se calcula como `pasos terminados / total_pasos` y `paso_actual`.
- Cada evento recibido por socket se valida por permiso en el servidor (el emisor de sala ya lo garantiza; el host debe sincronizar salas con `sincronizarSalasSocket`).

## 4. Contrato del paquete front (`vue-greenborn-flujos`)

Sin dependencia directa de SSO ni de Pinia: todo se inyecta por props o `provide`, igual que `vue-greenborn-dashboard-cards`.

Componentes exportados:

| Componente | Uso |
|-----------|-----|
| `FlujosAdmin` | Vista completa: `TableEditor` con los flujos (id `flujos`, kebab-case según AGENTS.md del proyecto), toggle activo, botones ejecutar/historial/editar según permisos. |
| `FlujoEditor` | Editor de grafo con `vue-greenborn-node-editor`; paleta de nodos `comando` y `espera`. Se abre en modal (`useModal` de `vue-greenborn-modal-manager`, cuerpo + footer con `_modalState`). |
| `EjecucionProgreso` | Barra de progreso, paso actual, lista de pasos con estado y salida en vivo. Escucha los eventos `flujos:ejecucion:*`. |
| `HistorialEjecuciones` | `TableEditor` del historial, doble clic abre el detalle con `EjecucionProgreso` en modo solo lectura. |

Props / inyección de `FlujosAdmin`:
- `api` (cliente HTTP con base `/api/flujos`), `socket`, `tienePermiso(permiso)` (función), `abrirModal`/`confirmar`/`mostrarAlerta` opcionales (si no se pasan, usa `vue-greenborn-modal-manager` directamente — es peer dependency, no del SSO).
- Recomendación: el host pasa `tienePermiso` desde `sso.tienePermiso` (regla RBAC del AGENTS.md del proyecto).

Progreso al abrir la vista: se pide `GET /ejecuciones/en-curso` y luego se suscribe a eventos; así el progreso aparece aunque la ejecución haya empezado antes de entrar.

Convenciones de UI (AGENTS.md de sgi): `TableEditor` con `id` estable; acciones de guardar/crear/eliminar en el footer del modal; botones con la paleta (`btn-success` ejecutar/activar, `btn-danger` eliminar/cancelar, `btn-warning` editar, `btn-info` historial, `btn-secondary` cerrar).

## 5. Integración en `sistema-gestion-interno` (solo después de publicar)

1. `sgi-backend`: reemplazar `controllers/flujosController.js` + `routes/flujos.js` por `crearMotorFlujos`. Migración de datos: ninguna en `flujos` (mismo esquema); las tablas nuevas las crea el paquete.
2. Permisos: agregar `flujos.activar`, `flujos.ejecutar`, `flujos.historial` a `sgi-backend/src/seeds/rbac.js` (ADMIN; la vista es solo ADMIN hoy, confirmar si USUARIO debe ver historial).
3. Socket: `flujos:*` pasa a salas `perm:flujos.historial`; documentar en AGENTS.md el mapeo nuevo.
4. `sgi-frontend`: `FlujosView.vue` se reduce a `<FlujosAdmin />`; el `FlujoEditorModal.vue` actual se elimina a favor de `FlujoEditor`.
5. Instalar con npm: `npm install @greenborn/express-greenborn-flujos@^0.1.0` en `sgi-backend` y `@greenborn/vue-greenborn-flujos@^0.1.0` en `sgi-frontend`. Nunca `file:`.
6. Ayuda contextual: `ayuda_flujos.js` se actualiza con las nuevas acciones (activar, ejecutar, historial, progreso), y se registra el diccionario del componente de progreso.
7. Documentación: `documentacion/endpoints-api.md` y `documentacion/backend.md` del proyecto.

## 6. Pasos de implementación

| # | Tarea | Salida verificable |
|---|-------|--------------------|
| 1 | Crear `express-greenborn-flujos/` (estructura de `express-greenborn-sso-back`): `src/`, `test/`, `demo/`, `README.md`, `LICENSE`, `package.json`. | Estructura creada. |
| 2 | Migración idempotente de `flujos_ejecuciones` y `flujos_ejecucion_pasos`. | Test: correr 2 veces sin error. |
| 3 | Validador de grafo y de nodos (`comando`, `espera`), con lista blanca de ejecutables. | Tests unitarios de casos válidos e inválidos. |
| 4 | Ejecutor secuencial con `spawn` sin shell, timeout por paso (default 10 min), truncado de salida, cancelación. | Tests con comandos reales inofensivos (`echo`, `sleep`). |
| 5 | Router Express con permisos y endpoints de §3.3. | Tests de permisos: sin permiso → 403. |
| 6 | Emisión de eventos por sala y throttle de salida. | Test con socket simulado. |
| 7 | Activar/desactivar y regla de 409. | Tests de transición. |
| 8 | `iniciar()`: recuperación de ejecuciones huérfanas. | Test: fila `en_curso` pasa a `error` al iniciar. |
| 9 | Paquete front: `FlujosAdmin`, `FlujoEditor`, `EjecucionProgreso`, `HistorialEjecuciones`. | Demo en puerto 5175 con backend de ejemplo. |
| 10 | README de ambos paquetes con contrato completo. | README revisable. |
| 11 | `npm run build` en ambos paquetes y verificación de demo en navegador. | Build sin errores; captura del progreso en vivo. |
| 12 | **Aviso al usuario: paquetes listos para publicar.** Se espera confirmación explícita antes de `npm publish --access public` y antes de tocar `PROYECTOS_PAQUETES_GREENBORN.md`. | Mensaje de aviso. |
| 13 | Integración en sistema-gestion-interno (§5), solo tras la publicación y confirmación. | `npm install` con `^0.1.0`, tests del módulo. |

## 7. Riesgos y puntos a confirmar

- **Ejecutar comandos en el server es alto riesgo.** Por eso: sin shell, lista blanca opcional, permiso `flujos.ejecutar` separado de `flujos.editar`. Recomiendo que en sgi la lista blanca sea obligatoria; confirmar qué comandos se necesitan.
- **Reinicio del server**: las ejecuciones en curso se marcan como `error` (no se reanudan) en 0.1.0.
- **Comandos programados (cron)**: fuera de alcance de 0.1.0; el disparo queda preparado (`disparo`) para agregarlo después.
- **Historial de cambios de la definición**: no incluido; el historial guarda el nombre del flujo al momento de ejecutarlo.

## 8. Decisiones confirmadas por el usuario (2026-12-22)

1. **Solo ADMIN** puede usar el panel de flujos en esta etapa. Los permisos `flujos.*` se asignan únicamente al rol ADMIN en el host; no se asignan a USUARIO.
2. **Sin lista blanca de comandos por ahora.** `comandosPermitidos` queda en `null` por defecto y el paquete no la exige. Se mantiene la ejecución sin shell (`spawn`) y el permiso `flujos.ejecutar` separado de `flujos.editar`. La lista blanca queda como opción de configuración para una versión posterior.

## 9. Pendiente

1. ¿Hace falta programación (cron) en 0.1.0 o alcanza con ejecución manual? Por defecto: solo ejecución manual.

## 10. Cambios respecto de §2 y §5 por la decisión 1 y 2

- §2 punto 4: la lista blanca queda opcional y desactivada.
- §5 punto 2: `flujos.activar`, `flujos.ejecutar` y `flujos.historial` se asignan solo a ADMIN.
- §7 primer riesgo: sin lista blanca, cualquier usuario con `flujos.ejecutar` puede ejecutar comandos del server. Como el acceso queda restringido a ADMIN, se acepta por ahora; revisar antes de abrir el panel a otros roles.
