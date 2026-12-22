# Planificación detallada: express-greenborn-flujos y vue-greenborn-flujos

Fecha: 2026-12-22
Base: `PLAN_MOTOR_FLUJOS.md` (plan general y decisiones confirmadas: solo ADMIN, sin lista blanca por ahora, solo ejecución manual, versión 0.1.0, npm con scope `@greenborn`, nunca `file:`/`link:`).

## Decisiones tomadas para resolver huecos del plan general

1. **Montaje**: el paquete expone `/api/flujos` (plan). La migración del front de SGI desde `/admin/flujos` se hace en la fase 7, no antes.
2. **Permiso de progreso**: el progreso en vivo y la salida van a la sala `perm:flujos.ver`. El historial completo (detalle con salidas persistidas) exige `flujos.historial`. Así un usuario con `ver` ve el progreso que el endpoint `en-curso` le permite ver.
3. **Snapshot del nombre**: `flujos_ejecuciones.flujo_nombre` (string, 150) guardado al lanzar la ejecución.
4. **Concurrencia**: si se supera `maxEjecucionesConcurrentes`, responde **409** con mensaje "Hay demasiadas ejecuciones en curso". No hay cola.
5. **Lista blanca**: `comandosPermitidos` por defecto `null` (no se exige). Queda documentado en el README como riesgo aceptado.
6. **Inicialización**: `await motor.iniciar()` (async, hace la migración).
7. **Orden de rutas**: `/ejecuciones/en-curso` y `/ejecuciones/:ejecucionId` antes de `/:id`.
8. **Opciones explícitas** de `crearMotorFlujos`: `timeoutPasoMs` (default 600000), `maxSalidaBytes` (default 65536), `intervaloSalidaMs` (default 250), `maxEjecucionesConcurrentes` (default 2).
9. **Emisor de socket**: el paquete recibe un objeto `{ emitToRoom(sala, evento, payload) }`. En SGI se adapta sobre `socketApi` y las salas `perm:*` de `sgi-backend/src/middleware/socketAuth.js` (fase 7).
10. **Desactivar mientras corre**: no cancela la ejecución en curso. El progreso sigue hasta el final. El flag `activo` no afecta a ejecuciones ya lanzadas.
11. **Documentación**: AGENTS.md de `greenborn_1` dice que el node-editor Vue está pendiente, pero el componente existe (`GrafoLienzo`, `ControlesLienzo`). Corregir al cerrar la fase 6.

## Hechos verificados

- `express-greenborn-sso-back` exporta `requirePermission(...permisos)` (`src/middleware.js`). El paquete lo recibe por inyección.
- `vue-table-editor` lazy envía `{ page, pageSize, search }`; `express-greenborn-crud` lee `sortField`/`sortOrder`. Confirmar en `TableEditor.vue` antes de cerrar el contrato de `/list`.
- `vue-greenborn-node-editor` exporta `GrafoLienzo`/`ControlesLienzo` (`/vue`) y `crearGrafo`/`crearHistorial` (raíz).
- SGI usa salas por permiso con `sincronizarSalasSocket` y `SALA_PERM_DESARROLLO` en `sgi-backend/src/middleware/socketAuth.js`.
- `sgi-backend/src/seeds/rbac.js` define permisos; ADMIN recibe todos.
- Migraciones: `hasTable`/`hasColumn` obligatorios (AGENTS.md de SGI).

## Fase 1: esqueleto

- **T1.1** (paso 1). Crear `express-greenborn-flujos/` con `package.json` (`@greenborn/express-greenborn-flujos`, `0.1.0`, `type: module`, `test: node --test`), `src/index.js`, `test/`, `demo/`, `README.md`, `LICENSE`. Crear `vue-greenborn-flujos/` con `package.json` (`0.1.0`, peers `vue`, `@greenborn/vue-table-editor`, `@greenborn/vue-greenborn-modal-manager`, `@greenborn/vue-greenborn-node-editor`), `vite.config.js`, `src/index.js`, `demo/`, `README.md`, `LICENSE`.
  - Aceptación: `npm test` del back sin fallos; `npm run build` del front genera `dist/`.
- **T1.2** (paso 2). `src/migraciones.js`: `migrarFlujos(db, { tabla, prefijo })` con `hasTable`/`hasColumn`. Tablas `flujos_ejecuciones` (incluye `flujo_nombre`) y `flujos_ejecucion_pasos` (FK con cascada).
  - Test: knex sobre SQLite en memoria; correr dos veces sin error; verificar columnas y cascada.

## Fase 2: núcleo puro (T2.1 y T2.2 en paralelo tras la fase 1)

- **T2.1** (paso 3). `src/validador.js`: `validarGrafo(grafo, { comandosPermitidos })` y `validarNodo(nodo, opciones)`, devuelven `{ ok, errores[] }` sin lanzar. Reglas: `version === 1`; máximo 500 nodos y 1000 conexiones; tipos `comando` y `espera`; `ejecutable` no vacío y sin NUL; `argumentos` array de strings; `espera.segundos` entre 0 y 3600; ciclos detectados (Kahn); tipo desconocido rechazado.
  - Tests: válido, ciclo, conexión huérfana, versión incorrecta, límite excedido, tipo desconocido, argumentos no string, lista blanca `null` (no se exige) y lista definida.
- **T2.2** (paso 4). `src/ejecutor.js`: `ejecutarGrafo({ grafo, timeoutPasoMs, maxSalidaBytes, signal, onEvento })`, con `spawn(ejecutable, argumentos, { shell: false })`, timeout por paso, salida truncada con marca, cancelación con `AbortSignal` y SIGTERM.
  - Tests con `echo`, `sleep` y `node -e`: ok; exit distinto de 0 → error; timeout → error; cancelación → `cancelado` y pasos restantes `omitido`; ejecutable desconocido → error explícito; truncado.
  - Depende de T2.1 (orden).

## Fase 3: servicio y router

- **T3.1** (pasos 5 y 7). `src/servicio.js`: `crearServicioEjecuciones({ db, tabla, logger, maxEjecucionesConcurrentes })`. Maneja `Map<ejecucionId, estado>`, reglas de 409, límite global y `cambiarActivo(id, activo)`.
- **T3.2** (paso 5). `src/router.js`: `crearRouter(deps)` con los endpoints del plan §3.3, orden de rutas según decisión 7.
  - Tests (supertest): 403 sin permiso en cada ruta; 409 inactivo; 409 ya corre; 409 por concurrencia; 404 cancelar inexistente; 400 grafo inválido.
  - Depende de T3.1.
- **T3.3** (paso 6). `src/eventos.js`: `crearEmisorProgreso({ socket, intervaloSalidaMs })`. Emite a `perm:flujos.ver`, nunca `broadcast`. Throttle de `salida`.
  - Test con socket simulado.
- **T3.4** (paso 8). `iniciar()`: migración y limpieza de huérfanas (`en_curso` → `error`, motivo "interrumpida por reinicio").
  - Test: insertar fila `en_curso`, `await iniciar()`, verificar `error`.
- T3.3 y T3.4 son independientes entre sí.

## Fase 4: front (T4.1 en paralelo con la fase 3, usando mocks de API)

- **T4.1** (paso 9). `src/FlujosAdmin.vue`, `src/FlujoEditor.vue`, `src/EjecucionProgreso.vue`, `src/HistorialEjecuciones.vue`, `src/useProgreso.js` (`crearProgreso(api, socket)`: pide `GET /ejecuciones/en-curso` y escucha `flujos:ejecucion:*`), `src/index.js`.
  - Props de `FlujosAdmin`: `api`, `socket`, `tienePermiso`; opcionales `abrirModal`, `confirmar`, `mostrarAlerta`. Ids de `TableEditor`: `flujos` y `flujos-historial`.
  - Tests (vitest): Ejecutar deshabilitado sin `flujos.ejecutar`; Ejecutar deshabilitado si el flujo está inactivo; el progreso aparece al abrir si hay ejecuciones en curso.
- **T4.2** (paso 9). Demo en puerto **5175** con backend falso.

## Fase 5: documentación y verificación

- **T5.1** (paso 10). README de ambos paquetes con el contrato completo, incluido el riesgo aceptado de comandos sin lista blanca.
- **T5.2** (paso 11). `npm test` y `npm run build` en ambos; captura del progreso con la demo.

## Fase 6: aviso y publicación

- Actualizar `PAQUETES.md` y la tabla "Necesidad → paquete" de `greenborn_1/AGENTS.md`.
- **Aviso al usuario.** Publicar solo con confirmación explícita: `npm publish --access public` en cada paquete.

## Fase 7: integración en SGI (después de publicar)

- `npm install @greenborn/express-greenborn-flujos@^0.1.0` en `sgi-backend` y `@greenborn/vue-greenborn-flujos@^0.1.0` en `sgi-frontend`.
- Reemplazar `sgi-backend/src/controllers/flujosController.js` y `routes/flujos.js`. Agregar `flujos.listar|ver|crear|editar|eliminar|activar|ejecutar|historial` a `seeds/rbac.js`, solo ADMIN.
- Reducir `FlujosView.vue` a `<FlujosAdmin />`; borrar `FlujoEditorModal.vue` y `FlujoEditorModalFooter.vue`; actualizar `ayuda_flujos.js` y `documentacion/`.
- Backend y front de SGI son independientes entre sí.

## Paralelización resumida

- Paralelos: T2.1 y T2.2 (tras fase 1); T3.3 y T3.4; T4.1 con la fase 3 (mocks); READMEs de ambos paquetes.
- Secuenciales: fase 1 → fase 2 → T3.1 → T3.2 → fase 5 → publicación → fase 7.

## Tests requeridos (resumen)

- Ejecutor: ok, exit ≠ 0, timeout, cancelación, ejecutable desconocido, truncado.
- Validador: válido, ciclo, versión, límite, tipo desconocido, argumentos no string, lista blanca opcional.
- Router: 403 sin permiso en cada ruta, 409 inactivo, 409 ya corre, 409 concurrencia, 404 cancelar inexistente, 400 grafo inválido.
- Huérfanas: `en_curso` → `error` al iniciar; migración idempotente.
- Socket: emisión solo a sala, nunca broadcast; salida limitada a 250 ms.
