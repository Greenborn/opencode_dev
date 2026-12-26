# Plan: inconsistencias de `@greenborn/express-greenborn-recursos`

Fecha del análisis: 2026-12-25. Versión analizada: 0.7.0 (igual a la publicada en npm). Tests al momento del análisis: 25/25 en verde.

Alcance: el paquete (`express-greenborn-recursos/`), sus índices en el monorepo y su consumidor, `sistema-gestion-interno` (SGI, en `/media/debian/Datos_EX4/Trabajo/Greenborn/sistema-gestion-interno`).

Nivel de certeza de cada punto:

- **[R]** reproducido con un script.
- **[L]** verificado leyendo el código o los archivos, sin ejecutarlo.
- **[V]** hipótesis: lo primero que hace el subagente es confirmarla, y si no se cumple, lo informa y no cambia nada.

## Reglas para todos los subagentes

1. Lanzarlos con `model: sonnet`.
2. Tocar solo los archivos indicados en la tarea. No subir versión, no publicar y no hacer commit: de eso se ocupa T13.
3. Agregar un test que falle antes del cambio y pase después (`npm test` en `express-greenborn-recursos/`), con lectores inyectados o archivos temporales, sin depender del host.
4. Mantener compatibilidad con SGI: se pueden agregar campos a las respuestas, no quitar ni renombrar.
5. No matar ni reiniciar procesos o servicios (`pm2` incluido). No conectarse a los servidores remotos.
6. No editar el README en T01–T10: devolver en el informe el texto que habría que cambiar (lo aplica T11).
7. Marcar el estado de la tarea en la tabla y anotar lo que haya quedado distinto a lo planeado.

## Decisiones previas del usuario

| # | Decisión | Propuesta | Afecta |
|---|---|---|---|
| D1 | Qué interfaces suman al tráfico de red | Excluir las virtuales (`lo`, `veth*`, `docker*`, `br-*`, `virbr*`, `tun*`, `wg*`) | T01 |
| D2 | `linea` del access.log incluye la query string (puede llevar tokens) y SGI la guarda | Mantener la línea y enmascarar valores de `token`, `key`, `password`, `code` | T08 |
| D3 | Eventos nginx: el README dice `fecha`, la API devuelve `ms` | Corregir el README; opcionalmente agregar `fecha` sin quitar `ms` | T11 |

## Orden de ejecución

Las tareas que tocan el mismo archivo van en serie.

| Ola | En paralelo | Condición |
|---|---|---|
| 1 | T01, T02, T03, T05 | D1 resuelta |
| 2 | T04 (tras T03), T06 (tras T01), T08 (tras T02) | D2 resuelta |
| 3 | T07 (tras T06), T09 (tras T04 y T08) | - |
| 4 | T10 (tras T07 y T09) | - |
| 5 | T11, T12 | T01–T10 cerradas |
| 6 | T13 | T11 y T12 cerradas |
| 7 | S1, S2, S3 (repo SGI) | S1 tras T13; S2 y S3 en cualquier momento |

## Resumen

| ID | Severidad | Certeza | Problema | Estado |
|---|---|---|---|---|
| T01 | Alta | L | Interfaces virtuales inflan la red y pueden generar picos falsos | Pendiente |
| T02 | Alta | R | La lectura incremental de nginx pierde líneas al rotar | Pendiente |
| T03 | Alta | R | 3 de 4 motivos de escaneo SSH no coinciden con OpenSSH 10 | Pendiente |
| T04 | Alta | R | Intentos SSH que no se cuentan o se cuentan dos veces | Pendiente |
| T05 | Media | R | Disco: rutas válidas rechazadas y errores de `du` como éxito | Pendiente |
| T06 | Media | L | Fallos de medición devueltos como ceros, sin log | Pendiente |
| T07 | Media | L | El muestreador sirve datos viejos como actuales | Pendiente |
| T08 | Media | L | Contrato de la lectura incremental: cursor y privacidad | Pendiente |
| T09 | Baja | R | Totales distintos según el endpoint y caché sin desalojo | Pendiente |
| T10 | Baja | L | Parámetros inválidos reemplazados en silencio | Pendiente |
| T11 | Media | L | README y metadatos del paquete desactualizados | Pendiente |
| T12 | Baja | L | Índices del monorepo y archivos sueltos | Pendiente |
| T13 | - | - | Integración, versión y publicación | Pendiente |
| S1 | Alta | L | SGI: actualizar consumidores | Pendiente |
| S2 | Media | L | SGI: documentación contradictoria | Pendiente |
| S3 | Media | L | SGI: scripts de actualización distintos entre sí | Pendiente |

## Tareas del paquete

### T01 — Tráfico de red
- **Archivos:** `src/metricas.js` (`leerContadoresRed`, `calcularRed`, `crearMuestreador`), test nuevo `test/metricas-red.test.js`.
- **Problema:** se suman todas las interfaces salvo `lo`, así que el tráfico de contenedores se cuenta dos o tres veces. Si desaparece un `veth`, la suma baja, SGI lo toma como reinicio del equipo (`deltaContador` en `recursosSocket.js`) y suma el contador entero como tráfico nuevo, lo que puede disparar la alarma de ancho de banda.
- **Además:** `red.contadores` sale de una segunda lectura y no coincide con `rx_total`/`tx_total` del mismo snapshot.
- **Hacer:** filtrar según D1, leer `/proc/net/dev` una sola vez por snapshot y permitir inyectar el lector.
- **Aceptación:** quitar una interfaz virtual no baja los totales; `contadores` es igual a los totales.

### T02 — Rotación del log
- **Archivos:** `src/nginx.js` (`leerNuevos`), `test/nginx-nuevos.test.js`.
- **Problema:** (a) con rotación por renombre, lo escrito en el archivo viejo después del cursor se pierde; (b) con `copytruncate`, si el archivo nuevo supera el offset guardado, no se detecta, `reiniciado` es `false` y se saltean líneas. La documentación de SGI afirma que no se pierden líneas.
- **Hacer:** al cambiar el inode, terminar de leer `<ruta>.1` si su inode coincide con el del cursor. Para `copytruncate`, sumar al cursor una huella del inicio del archivo, aceptando todavía el formato `inode:offset`.
- **Aceptación:** los dos casos entregan todas las líneas y un cursor viejo sigue funcionando.

### T03 — Patrones de escaneo SSH
- **Archivos:** `src/ssh.js` (`PATRONES_ESCANEO`), `test/ssh.test.js`.
- **Problema:** el binario `sshd-session` de OpenSSH 10.0 no contiene `Did not receive identification string`, `Bad protocol version identification` ni `Too many authentication failures for <usuario> from`. Contiene `No SSH identification string received`, `Bad remote protocol version identification`, `maximum authentication attempts exceeded for ...` y `banner exchange`. Esos motivos dan siempre 0 ahí.
- **[V]:** la línea exacta que llega al journal (prefijos como `error:` o `banner exchange: Connection from X port N:`). Confirmarla con el código fuente de OpenSSH.
- **Hacer:** agregar los formatos nuevos y conservar los viejos (hay un servidor AlmaLinux 9, con OpenSSH anterior).
- **Aceptación:** un test por formato, viejo y nuevo, con líneas respaldadas por la fuente.

### T04 — Conteo de intentos SSH
- **Archivos:** `src/ssh.js`, `test/ssh.test.js`.
- **Problema:**
  - Un usuario con espacios (lo elige el atacante) no matchea `RE_FALLIDO` y el intento no se cuenta **[R]**.
  - `Connection closed by invalid user` también aparece tras líneas `Failed`, así que una conexión figura en intentos y en escaneos, pese a que el README define el ruido como lo que no llega a autenticar **[L]**.
  - Los cortes `authenticating user root` (servidores que solo admiten clave) no se cuentan en ningún lado **[L]**.
  - `Accepted` no contempla `gssapi` ni `hostbased` **[L]**.
  - Sin permiso de lectura, `journalctl` podría salir con código 0 y devolver vacío en lugar del error 500 que promete el README **[V]**.
- **Hacer:** regex ancladas al final (`from <ip> port <n>`), que no permitan falsear la IP con el nombre de usuario; deduplicar por PID; definir un motivo para `authenticating user`; detectar la falta de permiso.
- **Aceptación:** tests con usuario con espacios y con usuario que contiene `from 9.9.9.9 port 1`; una conexión no aparece en los dos conteos.

### T05 — Disco
- **Archivos:** `src/disco.js`, test nuevo `test/disco.test.js`.
- **Problema:**
  - `validarRuta` rechaza `/home/a/Música`, `/x (1)` y `/a..b`: se listan pero no se pueden abrir **[R]**.
  - `du` sobre un directorio inexistente resuelve sin error y devuelve `fin` con 0 entradas **[R]**.
  - El filtro `fs.startsWith('/')` deja afuera ZFS, NFS y `overlay` en contenedores **[L]**.
  - `df` no tiene timeout y puede colgarse con un montaje remoto caído **[L]**.
- **Hacer:** aceptar cualquier ruta absoluta sin `\0` y rechazar solo segmentos `..` (se usa `spawn` sin shell); informar error si `du` falla sin producir salida (una salida parcial por permisos sigue siendo éxito); filtrar por tipo de sistema de archivos; poner timeout a `df`.
- **Aceptación:** los tres casos de ruta pasan, `../etc` sigue rechazada y un directorio inexistente devuelve `error`.

### T06 — Errores de medición visibles
- **Archivos:** `src/metricas.js`, test.
- **Problema:** `leerMeminfo`, `leerContadoresRed` y `leerTicksCpu` tienen `catch` sin log, y el fallo de `ps` devuelve lista vacía como dato válido. La primera muestra informa CPU 0 %.
- **Hacer:** registrar cada error (una vez por cambio de estado), marcar el bloque con `disponible: false` y tomar la primera muestra de CPU sobre una ventana corta.
- **Aceptación:** con un lector que falla hay log y marca; la primera CPU no es 0 por construcción.

### T07 — Datos viejos en el muestreador
- **Archivos:** `src/metricas.js` (`crearMuestreador`), test.
- **Problema:** si el muestreo falla, `obtener()` sigue devolviendo el último snapshot sin límite de antigüedad. SGI descarta datos viejos cuando hay error, pero nunca lo recibe.
- **Hacer:** si el snapshot supera 3 intervalos, volver a muestrear y propagar el error.
- **Aceptación:** tras fallos sostenidos, `/v1/metricas` responde 500.

### T08 — Contrato de la lectura incremental
- **Archivos:** `src/nginx.js`, `test/nginx-nuevos.test.js`.
- **Problema:** un cursor inválido se trata como ausente y devuelve `reiniciado: false`, con riesgo de duplicados **[R]**. Un `max` muy chico corta líneas y las descarta **[L]**. El comentario dice que la ruta va sin query string, pero `linea` la incluye **[L]**.
- **Hacer:** marcar `reiniciado: true` con cursor inválido; fijar un mínimo de `max` (64 KB); aplicar D2 y alinear los comentarios.
- **Aceptación:** tests de los tres casos.

### T09 — Ventanas y caché
- **Archivos:** `src/ssh.js`, `src/nginx.js`, tests.
- **Problema:** la ventana arranca en `ahora - N min` y la serie en el minuto entero, así que un evento puede figurar en `eventos` y no en `intentos`, o en `total_errores` y en ningún punto **[R]**. La caché guarda una entrada por cada valor de `minutos` (hasta 1440, con sus eventos) y no borra las vencidas **[L]**.
- **Hacer:** alinear `desde` al inicio del primer punto y desalojar las entradas vencidas.
- **Aceptación:** la suma de puntos es igual al total y la caché no crece sin límite.

### T10 — Parámetros de la API
- **Archivos:** `src/app.js`, `bin/greenborn-recursos.js`, `test/app.test.js`.
- **Problema:** `minutos=abc` o `0` usa el defecto; `orden=xyz` se trata como `ram`; un `PORT` no numérico cae a 4610. `max ?? undefined` no hace nada.
- **Hacer:** responder 400 a valores presentes pero no válidos (los ausentes siguen usando el defecto) y cortar el arranque con un `PORT` inválido. Antes, confirmar en `recursosCliente.js` de SGI que no envía valores que pasarían a fallar.
- **Aceptación:** tests de 400 y de los pedidos que hace SGI.

### T11 — Documentación y metadatos del paquete
- **Archivos:** `README.md`, `.env.example`, `package.json` (sin tocar `version`).
- **Hacer:**
  - El README dice que los eventos traen `fecha`; los de `/nuevos` traen `ms` **[R]** (D3).
  - Quitar "el endpoint es solo para ADMIN": el paquete solo valida la API key.
  - Documentar `orden` en `/v1/procesos`, que `/v1/metricas` devuelve todos los procesos y que `/nuevos` devuelve `disponible` y `motivo`.
  - Agregar `NGINX_ACCESS_LOG` a `.env.example`.
  - `homepage` apunta a `sistema-gestion-interno/tree/main/sgi-recursos`; debe apuntar a `opencode_dev`.
  - Sumar SSH y nginx a `description` y `keywords`.
  - Mencionar `instalar.sh`.
  - Aplicar los textos que devolvieron T01–T10.
- **Aceptación:** cada ruta, campo y variable del README coincide con el código.

### T12 — Índices del monorepo
- **Archivos:** `PAQUETES.md`, `AGENTS.md` (raíz), `PROYECTOS_PAQUETES_GREENBORN.md`, `express-greenborn-recursos/servidor-77.216.186.32.credenciales.json.example`.
- **Hacer:**
  - `PAQUETES.md` no menciona SSH ni nginx.
  - `AGENTS.md` no tiene fila del paquete en "Paquetes internos".
  - `PROYECTOS_PAQUETES_GREENBORN.md` dice 0.3.0. Revisar las versiones realmente instaladas.
  - El `.example` de credenciales quedó en el paquete, pero el script que lo usa está en SGI. Proponer borrarlo y confirmar antes.

### T13 — Integración y publicación
- **Archivos:** `package.json`, `package-lock.json`, `docs/PUBLICACION.md`.
- **Hacer:** `npm test`; subir a 0.8.0; regenerar el lock, que dice 0.5.5; regenerar `docs/PUBLICACION.md`.
- **Requiere al usuario:** confirmar el commit, la publicación (`publicar.sh`, tag `recursos-v0.8.0`) y qué consumidores actualizar.

## Tareas en SGI (otro repo, pedir confirmación antes de empezar)

### S1 — Consumidores
- Instalar la versión nueva en cada servidor (lo ejecuta o autoriza el usuario).
- En `recursosSocket.js`, revisar `deltaContador` para que una baja de la suma no cuente el total como tráfico nuevo.
- Manejar `disponible: false` de T06 en el histórico y las alarmas, para no guardar ceros.
- Usar `reiniciado` en `nginxErroresService.js` y `nginxAccesosService.js`, que hoy lo ignoran.
- Decidir si se muestra `/v1/ssh/escaneos`, que SGI no consume.
- Revisar el histórico de red ya guardado en busca de picos falsos. No borrar datos sin confirmación.

### S2 — `documentacion/modulo-recursos.md`
- Alterna "ADMIN" y `recursos.ver` para nginx. El comentario de `sshEventos` en `recursosController.js` también dice "Solo ADMIN", y la ruta exige `recursos.ver`.
- Dice que SGI consume `/v1/nginx/errores`; en realidad usa `/v1/nginx/nuevos` y lee de su tabla.
- No describe los accesos de nginx.
- "No se duplican ni se pierden líneas" no es cierto hasta que estén T02 y T08.

### S3 — Scripts `actualizar-servidor-*.sh`
- DonWeb y 77.216.186.32 pasan la API key como argumento de `curl` (visible en `ps`); handchallenge usa `-H @-`.
- El de 77.216.186.32 no valida los valores de ejemplo del host.
- Una nota en `documentacion/historico/pendientes-notas-390-392-2026-12-17.md` deja abierto el tema de la contraseña de root en texto plano. El archivo ya no está en el paquete: confirmar dónde está hoy, si se cambió la contraseña y cerrar la nota.
