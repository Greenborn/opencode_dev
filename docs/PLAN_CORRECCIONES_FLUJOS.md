# Plan de correcciones: editor de nodos y motor de flujos

Auditoría del 2026-12-25. Cada tarea (T/Z) la resuelve un subagente. Estado: **sin empezar**.

## Contexto común (va en el prompt de cada subagente)
- Rutas relativas a la raíz del monorepo. E = `express-greenborn-flujos` (0.2.0), F = `vue-greenborn-flujos` (0.3.0), N = `vue-greenborn-node-editor` (0.2.1).
- JavaScript puro. Sin `||` como fallback de parámetros ni `catch` sin log. Demos en el puerto 5175. No matar ni levantar procesos ajenos.
- Las tareas T no cambian versiones, README, PAQUETES, AGENTS ni publican (tareas Z).
- No tocar `vue-table-editor` ni `vue-greenborn-modal-manager` (tienen cambios sin commitear).
- Único consumidor hallado: `../../../sistema-gestion-interno` (ruta: `/media/debian/Datos_EX4/Trabajo/Greenborn/sistema-gestion-interno`): sgi-backend E ^0.2.0; sgi-frontend F ^0.3.0 y N ^0.2.1; MySQL.
- Estado base: tests en verde (E 47/47; N 49 node + 34 vitest; F 16/16). "Verificado" = ejecutado; "Leído" = confirmado en código; "Sospecha" = sin confirmar.

## Orden
| Ola | Tareas | Condición |
|---|---|---|
| 1 (paralelo) | T1, T2, T4, T6, T8 | T1 requiere D2; T4 requiere D4 |
| 2 | T3, T5 | T3 después de T1; requiere D1 y D3 |
| 3 | T7 | después de T3 y T5 |
| Cierre | Z1 → Z2 → Z3 | |
| Consumidor | T9 → Z4 | requiere D5 y E publicado |

## Decisiones pendientes del usuario
- **D1:** cambiar `activo` por POST/PUT sin `flujos.activar`: ¿403 o ignorar? Recomendado: 403 solo si el valor cambia.
- **D2:** ¿`comandosPermitidos` restringe también los agentes? Recomendado: sí; con lista definida exigir `claude` u `opencode` en ella.
- **D3:** ¿permiso propio en el paquete para nodos de agente (hoy SGI usa `flujos.agentes`) y soporte en el front de un `recurso` distinto de `flujos`?
- **D4:** importar el lienzo desde `/vue` corrigiendo README y demo (recomendado) o exportarlo desde la raíz.
- **D5:** autorización para modificar sistema-gestion-interno.

## Tareas

### T1 (ALTA) Validador del back vs. editor y lista blanca. E
- Evidencia: a) `src/validador.js:124-160` no valida `x`/`y`, `id`/`nombre` de puertos, id de conexión (ni repetido), existencia y lado del puerto, entrada con dos conexiones ni conexiones duplicadas (verificado: da `ok:true` y `crearGrafo().cargar` falla "x es requerido"). b) `:85-107` `comandosPermitidos` solo aplica a `comando` (verificado: con `[]` acepta `agente-claude`). c) no limita `nodo.id` y la columna es `string(100)` (leído).
- Consecuencia: por API se guardan flujos que el editor no abre; la lista blanca no frena CLIs de agente.
- Cambio: mismas reglas que `N/src/core/grafo.js`, id ≤ 100, agentes según D2. Revisar que no invalide flujos ya guardados (`lanzarEjecucion` revalida).
- Archivos: `src/validador.js`, `test/validador.test.js`, `test/helpers/entorno.js`.
- Aceptación: todo grafo aceptado carga en `crearGrafo()`; un test por regla. Verificar: `npm test`.

### T2 (ALTA) Ejecutor. E
- Evidencia: a) `src/ejecutor.js:68-76,107` solo SIGTERM, sin SIGKILL ni grupo, espera `close` (verificado: 2022 ms con timeout 200 ms; deja el flujo en 409 y ocupa cupo; hijos que heredan stdout: sospecha). b) `:54-57,101` decodifica por chunk (verificado: "ñ" partida se corrompe). c) `:63` la marca de truncado excede los 65536 bytes; `TEXT` de MySQL admite 65535 (sospecha fuerte: el UPDATE fallaría). d) `:95` y `src/agentes.js:50` tragan errores.
- Cambio: SIGKILL tras gracia al grupo del proceso propio por PID; `StringDecoder`; salida + marca ≤ 65535 bytes con defaults; loguear errores. Si cambia `maxSalidaBytes`, avisar a Z2.
- Archivos: `src/ejecutor.js`, `src/agentes.js`, `test/ejecutor.test.js`, `test/agentes.test.js`.
- Aceptación: tests de SIGTERM ignorado, hijo con stdout heredado, multibyte partido y tamaño máximo. Verificar: `npm test`.

### T3 (CRÍTICA) Permisos, robustez y contrato del servicio. E
- Evidencia: a) `src/servicio.js:105,119` aceptan `activo` con solo `crear`/`editar` (verificado: POST con `flujos.crear` y `activo:true` crea activo, **elude `flujos.activar`**). b) sin permisos por tipo de nodo. c) `src/motor.js:64` `salaProgreso` fijo `perm:flujos.ver` aunque cambie `recurso` (leído). d) `servicio.js:277` el historial ignora `search`/`filters` que envía `F/.../HistorialEjecuciones.vue:39`. e) `src/router.js:10` `Number()` acepta `0x5`, `1e0`, espacios. f) `servicio.js:211-218` si falla el UPDATE en el `catch`: rechazo sin manejar, flujo bloqueado, pasos `en_curso` (leído).
- Cambio: a según D1; b según D3 (exigir `<recurso>.agentes` al crear, editar, ejecutar, disparar); sala derivada de `recurso`; filtrar por `flujo_nombre`; id solo `^\d+$`; `try/catch/finally` que libere `activos` y cierre pasos; agregar `codigo_salida` al evento `paso`.
- Archivos: `src/servicio.js`, `router.js`, `motor.js`, `eventos.js`, `test/router.test.js`, `test/eventos.test.js`.
- Aceptación: tests de ambos 403, sala con otro `recurso`, búsqueda, id inválido, fallo de base. Verificar: `npm test`.

### T4 (ALTA) Empaquetado del node-editor. N
- Evidencia: a) `README.md:123` y `demo/App.vue:4` importan `GrafoLienzo`, `temaClaro`, `temaOscuro` de la raíz; `src/index.js` solo exporta `crearGrafo`, `crearHistorial` (verificado; lo oculta el alias `vite.demo.config.js:12`). b) no existe `prepublishOnly` aunque el workflow (`.github/workflows/publish-vue-greenborn-node-editor.yml:48`) lo asume: se publica el `dist` commiteado. c) el workflow no corre `test:componente`. d) falta `repository.directory` y `LICENSE`; locks de N y E dicen 0.1.0. e) props `tema` y `mostrarControles` fuera de la tabla (`README.md:53`). f) `datos.ui.alto` inválido lo acepta el núcleo y lanza en render (`src/core/geometria.js:82-86`, leído, baja).
- Cambio: D4; `prepublishOnly: "npm run build"`; ambos tests en CI; LICENSE; `directory`; locks; tabla de props; validar `ui.alto`.
- Archivos: `N/**` salvo `version`, el workflow de N, campo de versión de `E/package-lock.json`.
- Aceptación: ejemplos del README importan algo existente. Verificar: `npm test && npm run test:componente && npm run build && npm pack --dry-run`.

### T5 (ALTA) Lista e historial. F
- Evidencia: a) doble clic no edita: la tabla alterna selección en cada clic (`vue-table-editor/src/components/TableEditor.vue:800-811`) y `src/components/FlujosAdmin.vue:35,175` ignora la fila (leído, sin probar en navegador). b) `refresh()` limpia la selección sin emitir `rowSelected`; botones obsoletos tras Activar (`:129-135`). c) `progreso.error` no se muestra (`:244-245`). d) `HistorialEjecuciones.vue:62` `verDetalle` sin `try/catch`. e) `src/acciones.js:4-34` y `FlujosAdmin.vue:76` fijan `flujos.*`.
- Cambio: editar con la fila del evento (sin romper el botón de barra); resincronizar `seleccionado`; mostrar errores; prop `recurso` según D3. No tocar `vue-table-editor`.
- Archivos: `FlujosAdmin.vue`, `HistorialEjecuciones.vue`, `acciones.js`, `test/componentes.test.js`.
- Aceptación: tests de doble clic, activar→botones, errores visibles. Verificar: `npm test` y demo.

### T6 (ALTA) Progreso en vivo y errores del cliente. F
- Evidencia: a) `src/progreso.js:35`, `useProgreso.js:14`: respuesta de `en-curso` posterior a `fin` resucita la ejecución (verificado). b) no reconcilia al reconectar; quedan ejecuciones colgadas (leído). c) con `socket: null` la lista nunca se actualiza. d) evento `paso` sin `codigo_salida` (lo emite T3). e) `src/api.js:11-13` solo trata `status:false` resuelto; con axios los 4xx se rechazan y se pierden `message`/`errors` (leído).
- Cambio: recordar finalizados; reconciliar en `connect`; con socket nulo sondear o no mostrar; capturar rechazo, loguear y usar `err.response.data`.
- Archivos: `progreso.js`, `useProgreso.js`, `api.js`, `test/progreso.test.js`, test nuevo del cliente.
- Aceptación: tests de fin-antes-de-respuesta, reconexión y HTTP rechazado. Verificar: `npm test`.

### T7 (ALTA) Editor de flujos. F (después de T3 y T5)
- Evidencia: a) "▶ Disparar" no entra: nodo de 60 px, slot de 16 px (`N/src/core/geometria.js:70`, `FlujoEditor.vue:15-30`, `src/tiposNodo.js`; recorte visual: sospecha). b) `NodoDatosModal.vue:104-110` + `FlujoEditor.vue:204` reemplazan `datos` (pisa título y `ui`). c) `:106` elimina argumentos vacíos y parte los multilínea. d) `:109` segundos vacío → 0 sin aviso. e) `FlujoEditor.vue:226` envía siempre `activo`, con interruptor visible sin permiso. f) agentes ofrecidos sin permiso.
- Cambio: `datos.ui.alto` suficiente (también en guardados); fusionar `datos`; conservar argumentos; validar segundos; ocultar según permisos en `parametros`.
- Archivos: `FlujoEditor.vue`, `NodoDatosModal.vue`, `FlujoConfigModal.vue`, `AgregarNodoModal.vue`, `FlujosAdmin.vue` (solo `abrirEditor`), `tiposNodo.js`, `test/editor.test.js`.
- Aceptación: aplicar sin cambios no altera `datos`; botón completo. Verificar: `npm test` y demo.

### T8 (MEDIA) Demo de flujos. F
- Evidencia: `demo/apiFalsa.js:123-127` cancelar no detiene la simulación; no simula `POST /:id/nodos/:nodoId/disparar` ni `GET /agentes/:proveedor/modelos` (`:142`); no valida ni devuelve `cantidad_nodos`.
- Cambio: completar según `E/src/router.js`. Archivos: `F/demo/**`.
- Aceptación: cancelar emite `fin` `cancelado`; disparo y modelos funcionan. Verificar: `npm run dev` (puerto 5175, con autorización).

### T9 (ALTA) SGI: guarda de agentes eludible. Consumidor (D5, E publicado)
- Evidencia: `sgi-backend/src/routes/flujos.js:42-45` usa regex estrictas sobre `req.path`; barra final, mayúsculas o ids `0x5` las evitan (leído, sin probar; impacto bajo: hoy todo es ADMIN).
- Cambio: usar la opción de T3b; si no, normalizar rutas. Archivos: ese y sus tests.
- Aceptación: `PUT /5/`, `PUT /0x5`, `/5/Ejecuciones` con agentes y sin permiso → 403 o 400.

## Cierre (secuencial)

### Z1 Versiones
- Propuesta: E 0.3.0, N 0.2.2, F 0.3.1 (0.4.0 si hay prop nueva).
- `F/package.json:53,57`: peer y devDependency de N a `^0.2.1` (README:82 lo exige; `node_modules` tiene 0.2.0).
- Instalar (con autorización), correr tests y builds, commitear `dist` de N y F (commit solo si el usuario lo pide).

### Z2 Documentación
- `E/README.md`: instalación (`^0.1.0`, líneas 7 y 14); tipos `disparo`, `agente-claude`, `agente-opencode`, límites y binarios (`:68-75`); endpoints de disparo y modelos y error 503 (`:77`); `nodo_inicio_id` y disparo `nodo` (`:114`); riesgo agentes/lista blanca; exports.
- `F/README.md`: `parametros` de `FlujoEditor` (`_modalState`, `cerrar`, `puedeDisparar`, `dispararNodo`, `listarModelos`); exports `PROVEEDOR_AGENTE`, `normalizarEnCurso`, `EVENTOS_PROGRESO`; manejo de 4xx; Bootstrap 5; sección "Limitaciones (0.1.0)".
- `PAQUETES.md:18`, `AGENTS.md:29` ("comandos y esperas"); sumar E, F, N a paquetes internos de `AGENTS.md`; SGI en `PROYECTOS_PAQUETES_GREENBORN.md`.
- `PLAN_MOTOR_FLUJOS*.md`: marcar como histórico.
- Documentar que los tags `flujos-express-v*` y `flujos-vue-v*` no siguen `<paquete>-v<versión>`.
- `node scripts/publicaciones.mjs doc`.

### Z3 Publicación
- **Preguntar antes si se actualizan los consumidores.** Orden N, E, F con `publicar.sh` (`--dry-run` primero), por tag y workflow, sin tokens. Aceptación: `npm view`.

### Z4 Consumidores
- Subir rangos en sgi-backend y sgi-frontend (`^0.2.0` no instala E 0.3.0). Verificar permisos, flujos guardados frente a la validación nueva y columna `salida`.
