# Plan de correcciones: CRUD genérico (back y front)

Auditoría del 2027-01-02. Estado general: **correcciones de código y documentación hechas** (2027-01-02, sin commitear ni publicar). Pendiente: el rango del peer de F02, la parte de versiones y publicación de Z1, Z2, Z3 y C1.

## Contexto común (va en el prompt de cada subagente)

- Raíz: `/media/debian/Datos_EX4/Trabajo/Greenborn/test_desarrollo_agentes/opencode_dev/greenborn_1`.
- **B** = `express-greenborn-crud/` (0.4.0). **F** = `vue-greenborn-crud/` (0.5.0). El código local de ambos es idéntico a lo publicado en npm. Las líneas citadas son de la fecha de la auditoría: si se corrieron, buscar por el texto.
- JavaScript puro. Sin `||` como fallback de parámetros requeridos; ningún `catch` sin log. Sin dependencias nuevas.
- No matar procesos ni levantar o reiniciar servicios. No leer `.env`. No commitear ni publicar (lo hacen Z2 y Z3).
- Cada punto toca **solo** los archivos que lista. Versiones, README, `docs/CRUD_RBAC.md` y `PAQUETES.md` se tocan solo en los puntos Z. Si un cambio requiere documentación, anotarlo en la bitácora.
- Línea base: B 134 tests (132 pasan, 2 de MySQL se saltan); F 61 de 61. Cada punto agrega sus tests y deja todo en verde.
- B se prueba con `cd express-greenborn-crud && npm test` (toma solo los archivos `test/*.test.js`). Ayudas en `test/helpers/entorno.js`.
- F lista sus archivos de test uno por uno en `package.json` (`scripts.test`). Los helpers se prueban desde `src/helpers.js`. `useCrud` importa archivos `.vue`, así que se prueba desde `dist/`: hay que ejecutar antes `npm run build`. **Solo el carril U ejecuta `npm run build`**; el carril H no toca `dist/`.

### Cómo registrar el avance (obligatorio)

Al empezar un punto, cambiar su casilla a `[~]`; al terminar, a `[x]`. Si queda bloqueado, `[!]`. Agregar una línea en la **Bitácora** con fecha, punto, resultado de los tests y notas para la documentación. Si hay varios subagentes en paralelo, cada uno informa al coordinador y es el coordinador quien edita este archivo, para no pisarse. Para retomar: leer la tabla de estado, la bitácora y `git status`.

## Decisiones (se asumió la recomendada; D6 = C; D7 no aplica todavía)

| Id | Pregunta | Opciones | Recomendada | Bloquea |
|---|---|---|---|---|
| D1 | ¿Cómo aislar las condiciones de `filtroBase`? | A: ejecutarlo dentro de un `where(function)` (quedan entre paréntesis; un `join` hecho dentro de `filtroBase` deja de funcionar y da error SQL). B: subconsulta `pk IN (...)` (admite joins, más costosa). C: solo documentarlo | **A**. Ningún consumidor encontrado hace joins ahí | B01 |
| D2 | Editar un registro cuya opción de lookup quedó fuera del filtro, sin tocar ese campo | A: el back acepta los valores que el registro ya tenía y valida solo los nuevos. B: el front envía solo lo modificado. C: dejar el 400 actual | **A**: cubre a cualquier cliente | B03 |
| D3 | Filtro `YYYY-MM-DD` sobre columnas con hora | A: un día sin hora abarca el día completo. B: igual, pero con una opción por campo. C: documentarlo | **A**: sirve también para columnas `DATE` | B04 |
| D4 | `PUT` que cambia la clave con `pkEscribible: true` | A: rechazarlo con 400 (la clave solo se escribe en el alta). B: soportarlo, incluidas las filas N:M | **A** | B02 |
| D5 | ¿`alcance` debe restringir también `PUT` y `DELETE` físico? Hoy solo lo hace en `softDelete` (está documentado) | A: mantener y destacarlo en el README. B: aplicarlo siempre | **A**. B puede bloquear a administradores que editan registros ajenos | Z1 (solo el texto). Con B hay que agregar un punto de código después de B03 |
| D6 | PostgreSQL: el dialecto se acepta, pero el alta falla después de insertar | A: usar `returning` solo en PostgreSQL. B: rechazar el dialecto al construir. C: dejar la limitación documentada | **A** si se va a usar PostgreSQL; si no, **C** | B10 |
| D7 | Versiones | A: B 0.5.0 y F 0.6.0. B: B 0.4.1 y F 0.5.1 | **A**: hay cambios de comportamiento. Con `^0.4.0` y `^0.5.0` los consumidores no las reciben solos: tienda y fuentes deben ampliar su rango. Con B llegan solas | Z1, Z2, C1 |
| D8 | `data.ayuda` del back y la prop `ayuda` del front tienen formas distintas y el front no lee la primera | A: documentar la diferencia y cómo convertirla. B: que el front la use cuando no recibe la prop | **A**: nadie lo pidió | Z1 (solo el texto). Con B hay que agregar un punto de código |

## Orden de ejecución

Tres carriles sin archivos en común: **B-router** (`createCrudRouter.js`, `lookups.js`), **B-datos** (`consultaListado.js`, `validarEntrada.js`, `normalizarCampos.js`, `errores.js`) y **F** (dividido en U = `useCrud.js`, H = `helpers.js`).

| Tanda | En paralelo | Condición |
|---|---|---|
| 1 | B01, B04, B05, B07, B08, F01, F03 | D1 para B01, D3 para B04 |
| 2 | B02, B06, B09, F02, F05 | La tanda 1 del mismo archivo; D4 para B02 |
| 3 | B03, F06, F07 | B02, F05, F02; D2 para B03 |
| 4 | B10, F08, F09 | B03, F07, F06; D6 para B10 |
| 5 | F10 | F08 |
| 6 | F04 | F09 y F10 (toca los archivos de los dos carriles) |
| 7 | F11 | F04 |
| Cierre | Z1, luego Z2, luego Z3 | Todos los anteriores |
| Consumidores | C1 | Z3 y autorización del usuario |

Comprobación de archivos: en cada tanda ningún archivo se repite. B04 y B06 comparten `consultaListado.js`; B05 y B09, `validarEntrada.js`; B01, B02, B03 y B10, `createCrudRouter.js`. Por eso van en tandas distintas.

## Estado

| Punto | Severidad | Resumen | Depende de | Estado |
|---|---|---|---|---|
| B01 | Crítica | `filtroBase` con `OR` lee, edita y borra registros ajenos | D1 | [x] |
| F01 | Crítica | El formulario personalizado guarda, falla y queda abierto | — | [x] |
| B02 | Alta | `PUT` que cambia la clave responde vacío o 500 después de escribir | B01, D4 | [x] |
| B03 | Alta | No se puede editar un registro con una opción fuera del filtro | B02, D2 | [x] |
| F02 | Alta | Textos del servidor interpretados como HTML con modal-manager 1.x | F01 | [!] |
| F03 | Alta | Un guardado rechazado con `status: false` se informa como éxito | — | [x] |
| F04 | Alta | Fechas con hora: el campo aparece vacío y se reenvía en ISO | F09, F10 | [x] |
| B04 | Media | Los filtros por día no encuentran registros con hora | D3 | [x] |
| B05 | Media | Se aceptan fechas inválidas y números infinitos | — | [x] |
| B06 | Media | Un filtro vacío devuelve los registros nulos | B04 | [x] |
| B07 | Media | `ON DELETE RESTRICT` en SQLite responde 500 y no 409 | — | [x] |
| F05 | Media | Columnas sin `sortable` se pueden ordenar y dan 400 | F03 | [x] |
| F06 | Media | Filtro "En la lista" roto en booleanos y números | F05 | [x] |
| F07 | Media | El id no se codifica en la URL | F02 | [x] |
| F08 | Media | Los errores del listado no dicen la causa | F07 | [x] |
| B08 | Baja | `filas` en markdown y opciones booleanas | — | [x] |
| B09 | Baja | Un texto requerido acepta solo espacios | B05 | [x] |
| B10 | Baja | Alta en PostgreSQL | B03, D6 | [x] |
| F09 | Baja | Un booleano `'1'` se muestra desmarcado | F06 | [x] |
| F10 | Baja | No se cancelan los pedidos obsoletos | F08 | [x] |
| F11 | Baja | El formulario ignora `maxLength` | F04 | [x] |
| Z1 | Cierre | Documentación, versiones, workflow y build | Todos | [!] |
| Z2 | Cierre | Commit | Z1 | [ ] |
| Z3 | Cierre | Publicación | Z2 | [ ] |
| C1 | Cierre | Consumidores | Z3 | [ ] |

---

## Puntos del back (B)

### B01 (CRÍTICA) `filtroBase` con `OR` lee, edita y borra registros ajenos

- **Problema:** las condiciones de `filtroBase` se agregan sin paréntesis. Con `qb.where('owner', 1).orWhere('pub', 1)`, la búsqueda por clave queda `id = 3 AND owner = 1 OR pub = 1` y devuelve otro registro.
- **Evidencia:** `src/createCrudRouter.js:164-171` (`aplicarAlcanceLectura`) y `:188` (`buscarRegistro`). `PUT` escribe sobre `existente[pk]` (`:352-355`); `DELETE` usa el `id` de la URL (`:372`, `:380`), aunque el registro validado sea otro. Reproducido con SQLite: con el registro 3 ajeno, `GET /3` devolvió el 2, `PUT /3` modificó el 2 y `DELETE /3` **borró el 3**. En `GET /list` las filas de la primera rama del `OR` no pasan por la búsqueda ni los filtros.
- **Alcance real:** el único consumidor encontrado que usa `filtroBase` (`precios/back/routes/preciosComunitarios.js`) ya agrupa sus condiciones y no está afectado. El README no advierte el riesgo.
- **Archivos:** `src/createCrudRouter.js`, `test/filtro_base_or.test.js` (nuevo).
- **Cambio (D1 = A):** en `aplicarAlcanceLectura`, ejecutar `filtroBase(req, this)` dentro de `qb.where(function () { ... })`, conservar la validación de que devuelve un query builder y devolver `qb`. Knex omite el grupo si `filtroBase` no agrega condiciones (comprobado). Además, en `DELETE` usar `existente[pk]` en el borrado, el `UPDATE` de `softDelete`, `activityLog` y la respuesta; en `PUT`, usarlo también en `activityLog`.
- **Aceptación:** con el `OR` anterior, `GET`, `PUT` y `DELETE` sobre el registro ajeno responden 404 y no cambia ninguna fila; `GET /list?search=` filtra también las filas propias; un `filtroBase` que devuelve `qb` sin condiciones funciona; uno que no devuelve nada sigue dando 500. El `id` de la respuesta de `DELETE` pasa a tener el tipo de la base (número si es autoincremental): ajustar los tests que esperen texto y anotarlo.
- **Verificar:** `npm test`.

### B02 (ALTA) `PUT` que cambia la clave primaria

- **Problema:** con `pkEscribible: true`, `PUT` acepta una clave nueva, actualiza la fila y la vuelve a leer con la clave vieja.
- **Evidencia:** `src/createCrudRouter.js:352-358`; `:193-198` (`leerCompleto`) no contempla que la fila no exista. Reproducido: `PUT /a {id:'b'}` responde `200 {"status":true}` sin `data`; si hay un campo con lookup, responde 500 aunque la clave ya cambió. Las filas N:M quedarían con la clave vieja (por lectura del código).
- **Archivos:** `src/createCrudRouter.js`, `test/pk.test.js`.
- **Cambio (D4 = A):** antes de validar, si el body trae la clave con un valor distinto del actual (comparado como texto), lanzar `ErrorCrud(400, ..., { [pk]: 'La clave no se puede modificar' })`; si es igual, descartarla. Aplica solo cuando la clave es escribible: si no lo es, se sigue ignorando con aviso.
- **Aceptación:** clave distinta: 400 y la fila no cambia. Misma clave más otro campo: 200 con `data` completo. El alta con clave propia sigue funcionando.
- **Verificar:** `npm test`.

### B03 (ALTA) Editar con opciones que quedaron fuera del filtro

- **Problema:** el front envía siempre todos los campos. Si el lookup tiene `filtro` y la opción guardada ya no lo cumple (por ejemplo, una categoría dada de baja), no se puede editar ningún otro dato. En un multiselect es peor: la opción oculta no se muestra, así que tampoco se puede quitar.
- **Evidencia:** `src/lookups.js:103-152` valida todo lo que llega; `vue-greenborn-crud/src/helpers.js` (`construirPayload`) envía todos los campos. Reproducido: cambiar solo el nombre responde 400 `Opción no válida` en `c` y en `m`.
- **Archivos:** `src/lookups.js`, `src/createCrudRouter.js`, `test/lookups.test.js`.
- **Cambio (D2 = A):** pasar a `validarReferencias` el registro existente completo (con sus multiselect, vía `completarFilas`). En `editar`, no validar un lookup cuyo valor es igual al guardado (como texto) y, en multiselect, validar contra el lookup solo los ids que el registro no tenía. El alta no cambia.
- **Aceptación:** reenviar los valores guardados fuera del filtro responde 200 y los conserva; cambiar a otro valor fuera del filtro responde 400; agregar un id fuera del filtro responde 400; quitarlo funciona.
- **Verificar:** `npm test`.

### B04 (MEDIA) Filtros por día sobre columnas con hora

- **Problema:** el front filtra con `<input type="date">` (`YYYY-MM-DD`). Con una columna con hora, `hasta` excluye casi todo el último día e `igual` no encuentra nada.
- **Evidencia:** `src/consultaListado.js:308-336`. Reproducido con `2026-01-31 15:00:00`: los filtros `rango` hasta `2026-01-31` e `igual` `2026-01-31` devuelven 0 filas. `precios` tuvo que escribir su propio arreglo (`preciosComunitarios.js`, `ajustar_filtro_fecha`).
- **Archivos:** `src/consultaListado.js`, `test/filtros_fecha.test.js` (nuevo).
- **Cambio (D3 = A):** en campos `type: 'date'`, un valor que sea exactamente `YYYY-MM-DD` representa el día completo, como rango semiabierto `>= día` y `< día siguiente`. `igual`: dentro del día. `distinto`: fuera del día (los NULL siguen sin entrar). `en`: unión de días, agrupada entre paréntesis. `rango`: `desde` queda igual y `hasta` pasa a `< día siguiente`. Calcular el día siguiente en UTC y solo sobre la fecha. Los valores con hora no cambian.
- **Aceptación:** tests con `2026-01-31`, `2026-01-31 00:00:00`, `2026-01-31 23:59:59` y `2026-02-01 00:00:00` para los cuatro operadores, fin de mes y de año, y combinación con otro filtro. Un `hasta` con hora (`2026-01-31 23:59:59.999999`, como envía `precios`) da el mismo resultado que antes.
- **Verificar:** `npm test`.

### B05 (MEDIA) Fechas y números inválidos

- **Problema:** la validación de fechas usa `Date.parse`, que es muy permisivo. También se acepta una cadena numérica que desborda a infinito.
- **Evidencia:** `src/validarEntrada.js:34-39` y `:29-33`. Reproducido: el alta acepta `2026-02-31`, `1` y `hola 5` como fecha, y un número de 400 dígitos.
- **Archivos:** `src/validarEntrada.js`, `test/validacion_valores.test.js` (nuevo).
- **Cambio:** aceptar solo `YYYY-MM-DD` con hora opcional (separada por espacio o `T`, segundos y hasta 6 decimales opcionales, zona `Z` o `±hh:mm` opcional) y comprobar que el día y la hora existan. Devolver el texto sin modificar. En `number`, rechazar resultados no finitos.
- **Cuidado:** esta función valida también los filtros. Debe seguir aceptando `2026-01-31 23:59:59.999999` y los formatos ISO que devuelve `mysql2`.
- **Aceptación:** los valores anteriores dan 400 por campo; los formatos listados se aceptan; `2028-02-29` sí y `2027-02-29` no.
- **Verificar:** `npm test`.

### B06 (MEDIA) Un filtro vacío devuelve los registros nulos

- **Problema:** en campos que no son texto, `''` se convierte a `null` y el filtro pasa a ser `IS NULL`. En `en`, `['']` genera una lista con `null` que nunca coincide.
- **Evidencia:** `src/validarEntrada.js:12-14`, usado por `src/consultaListado.js:111-117`, `:226-228`, `:245-247` y `:258-260`. Reproducido: `filters={"num":""}` devuelve las filas con `num` nulo.
- **Alcance real:** `TableEditor` y `CrudModulo` no envían filtros vacíos; afecta a clientes propios y a la API directa.
- **Archivos:** `src/consultaListado.js`, `test/joins_filtros_paginacion.test.js`.
- **Cambio:** en `valorFiltro`, si el campo no es texto y el valor es `''`, devolver error `Falta el valor del filtro`. `null` explícito con `igual` o `distinto` conserva su significado documentado.
- **Aceptación:** `{"num":""}`, `igual ''`, `en ['']` y `rango` con `''` dan 400; `igual null` sigue devolviendo los nulos.
- **Verificar:** `npm test`.

### B07 (MEDIA) Errores de referencia sin traducir

- **Problema:** en SQLite, borrar un registro referenciado con `ON DELETE RESTRICT` responde 500.
- **Evidencia:** `src/errores.js:20-26`. Reproducido: código `SQLITE_CONSTRAINT_TRIGGER`. `express-greenborn-tienda/src/rutas/catalogo.js:248` ya lo esquiva con un hook. Ese código también lo usan los triggers propios con `RAISE(ABORT)` (comprobado). Sin reproducir: el driver `sqlite3`, que el paquete acepta, informa solo `SQLITE_CONSTRAINT`; y falta `ER_NO_REFERENCED_ROW`.
- **Archivos:** `src/errores.js`, `test/errores_bd.test.js`.
- **Cambio:** con `SQLITE_CONSTRAINT_TRIGGER` y `SQLITE_CONSTRAINT`, decidir por el mensaje: `FOREIGN KEY constraint failed` es referencia y `UNIQUE constraint failed` es duplicado; cualquier otro sigue en 500. Agregar `ER_NO_REFERENCED_ROW`.
- **Aceptación:** el borrado con RESTRICT responde 409; un trigger propio sigue en 500; los casos actuales no cambian.
- **Verificar:** `npm test`.

### B08 (BAJA) `filas` en markdown y opciones booleanas

- **Problema:** a) el front documenta y usa `filas` en `markdown`, pero el back lanza error al construir. b) Un select con `options: [{ value: true }]` se acepta al construir, pero nunca se puede guardar.
- **Evidencia:** a) `src/normalizarCampos.js:213-218` y `vue-greenborn-crud/README.md` ("sólo textarea y markdown"). b) `src/normalizarCampos.js:198-203` y `src/validarEntrada.js:46-48`. Ambos reproducidos.
- **Archivos:** `src/normalizarCampos.js`, `test/texto_largo.test.js`, `test/config.test.js`.
- **Cambio:** a) admitir `filas` en `markdown`; sin declararla, no se informa, como hoy. b) Lanzar al construir si el `value` de una opción es booleano u objeto, con un mensaje que sugiera `type: 'boolean'`. Admitir texto, número y `null`.
- **Aceptación:** `markdown` con `filas: 6` la devuelve en `fields_def`; `filas` en un campo `text` común sigue fallando; una opción booleana falla al construir.
- **Verificar:** `npm test`, y también `npm test` en `express-greenborn-tienda` y `express-greenborn-fuentes` (usan el paquete).

### B09 (BAJA) Un texto requerido acepta solo espacios

- **Problema:** el front considera vacío un texto de solo espacios; el back lo guarda.
- **Evidencia:** `src/validarEntrada.js:96-99` y `vue-greenborn-crud/src/helpers.js` (`estaVacio`). Reproducido: alta con `n: '   '` responde 201.
- **Archivos:** `src/validarEntrada.js`, `test/validacion_valores.test.js`.
- **Cambio:** en campos `required`, tratar como vacío un texto que quede vacío al recortarlo. No recortar los demás valores.
- **Aceptación:** `'   '` da 400 `Campo requerido`; `' a '` se guarda sin cambios; en un campo no requerido no cambia nada.
- **Verificar:** `npm test`.

### B10 (BAJA) Alta en PostgreSQL

- **Problema:** sin `returning`, el id queda indefinido: la fila se inserta y la respuesta es 500. Está documentado como limitación, pero `pg` figura entre los dialectos aceptados.
- **Evidencia:** `src/createCrudRouter.js:314-320`, `src/consultaListado.js:10-18` y README, "Limitaciones". No reproducido: no se probó contra PostgreSQL.
- **Archivos:** `src/createCrudRouter.js`, `test/dialecto.test.js`.
- **Cambio (D6 = A):** si el cliente es `pg`, `postgres` o `postgresql`, insertar con `.returning(pk)` y leer el id del objeto devuelto. No usarlo en los demás dialectos. Con D6 = C, cerrar el punto sin código.
- **Aceptación:** con un cliente simulado, el SQL de PostgreSQL incluye `returning` y el de MySQL y SQLite no cambia. Dejar escrito en la bitácora que falta probarlo contra un servidor real.
- **Verificar:** `npm test`.

---

## Puntos del front (F)

### F01 (CRÍTICA, carril U) El formulario personalizado falla después de guardar

- **Problema:** `guardarFormulario` llama a `ocultar_modal`, que no está declarada. El registro se guarda, se lanza `ReferenceError`, el modal queda abierto y la tabla no se refresca. Si el usuario vuelve a guardar, duplica el alta.
- **Evidencia:** `src/composables/useCrud.js:211`; en `:67` solo se extraen `mostrar_modal`, `mostrar_alerta` y `mostrar_confirm`. El mismo error está en el `dist` 0.5.0 publicado. Reproducido: dos guardados, dos `POST`, modal abierto y 0 refrescos.
- **Alcance real:** afecta a quien use la prop `formulario`. No se encontró ningún consumidor que la pase a `CrudModulo`.
- **Archivos:** `src/composables/useCrud.js`, `test/useCrud.test.js` (nuevo), `package.json` (solo `scripts.test`), `dist/`.
- **Cambio:** extraer también `ocultar_modal` de `useModal()`. Crear `test/useCrud.test.js`, que importa `../dist/vue-greenborn-crud.js` y `useModal` de `@greenborn/vue-greenborn-modal-manager`; funciona en Node sin DOM. Agregarlo a `scripts.test`.
- **Aceptación:** al guardar con un formulario personalizado hay un solo `POST`, el modal se cierra, se refresca una vez y `guardar` devuelve `{ ok: true }`; si falla, el modal sigue abierto con los errores.
- **Verificar:** `npm run build && npm test`.

### F02 (ALTA, carril U) Textos del servidor interpretados como HTML

- **Problema:** `mostrar_alerta` y `mostrar_confirm` reciben mensajes del servidor y la clave del registro. Con modal-manager 1.x el texto se interpreta como HTML, sin sanear. El rango de peer admite esas versiones. Si un mensaje o una clave incluye datos cargados por un usuario, permite XSS.
- **Evidencia:** `src/composables/useCrud.js:146`, `:165`, `:212`, `:221`, `:247`, `:290-293`, `:298` y `:301`; `package.json` (`^1.7.1 || ^2.0.0`). Comprobado en los paquetes 1.7.1 y 1.8.2 de npm: usan `innerHTML`; `texto_plano` existe desde 1.8.1. La 2.0.0 usa texto plano por defecto y no está afectada. `precios/front` tiene instalada la 1.8.1. No se armó un ataque de punta a punta.
- **Archivos:** `src/composables/useCrud.js`, `test/useCrud.test.js`, `package.json` (solo `peerDependencies`), `package-lock.json`, `dist/`.
- **Cambio:** pasar `{ texto_plano: true }` en todas las alertas (con un único ayudante interno) y `texto_plano: true` en la confirmación. Subir el peer a `^1.8.1 || ^2.0.0`.
- **Aceptación:** el modal de alerta y el de confirmación llevan `texto_plano: true` en sus parámetros; no queda ninguna llamada directa sin esa opción.
- **Verificar:** `npm run build && npm test`; `grep -n "mostrar_alerta(\|mostrar_confirm(" src/composables/useCrud.js`.

### F03 (ALTA, carril H) Un guardado rechazado se informa como éxito

- **Problema:** si `http.post` o `http.put` resuelven con `{ status: false }`, el formulario se cierra y avisa "guardado correctamente". El listado y el borrado sí lo comprueban.
- **Evidencia:** `src/helpers.js:716-729` (`procesarGuardado`). Reproducido. El README lo describe como comportamiento actual. Los adaptadores de `precios` y de la tienda lanzan por su cuenta; afecta a clientes `http` que no lo hacen.
- **Archivos:** `src/helpers.js`, `test/acciones_formulario.test.js`.
- **Cambio:** si `esRespuestaFallida(res)`, registrar con `console.error` y devolver `{ ok: false, ...erroresDeRespuesta(res, campos) }`.
- **Aceptación:** con `{ status: false, message, errors }` devuelve `ok: false` y los errores por campo; una respuesta sin `status` sigue siendo un éxito.
- **Verificar:** `npm test`.

### F04 (ALTA, carriles H y U) Fechas con hora en el formulario

- **Problema:** `<input type="date">` solo muestra `YYYY-MM-DD`. Si la fila trae `2026-01-02T03:00:00.000Z` (lo habitual con `mysql2`), el campo aparece vacío aunque tiene valor, y al guardar se reenvía el texto ISO completo.
- **Evidencia:** `src/helpers.js:154-167` y `:188-205`; `src/components/FormCrud.vue:81-87`. Reproducido en los helpers: el valor entra y sale sin cambios. No verificado: la vista en el navegador y el posible rechazo de MySQL al formato con `Z`.
- **Archivos:** `src/helpers.js`, `src/composables/useCrud.js`, `src/components/FormCrud.vue`, `test/helpers.test.js`, `test/acciones_formulario.test.js`, `dist/`.
- **Cambio:** a) En `valoresIniciales`, con `form_type` `date`, mostrar `YYYY-MM-DD`: con zona horaria, el día local (igual que la tabla); sin zona, los 10 primeros caracteres. b) Para no perder la hora, `procesarGuardado` recibe `fila` (opcional) y, al editar, omite del payload las fechas cuyo valor mostrado no cambió. `FormCrud.vue` y `useCrud.js` le pasan la fila.
- **Aceptación:** con una fecha ISO el valor inicial es `YYYY-MM-DD`; editar otro campo no envía la fecha; cambiarla envía `YYYY-MM-DD`; vaciarla envía `null`; el alta no cambia. Probar con `TZ=America/Argentina/Buenos_Aires` y `TZ=UTC`.
- **Verificar:** `npm run build && npm test`, y con `TZ=UTC npm test`.

### F05 (MEDIA, carril H) Columnas que parecen ordenables y dan 400

- **Problema:** para `TableEditor`, `sortable` ausente significa ordenable; para el back, no ordenable. Con `campos` explícitos sin `sortable`, al tocar el encabezado el back responde 400.
- **Evidencia:** `src/helpers.js:138-150` (`fieldsDefDesdeCampos` deja `undefined`); `vue-table-editor/src/components/TableEditor.vue:128` y `:974` (`sortable !== false`); `express-greenborn-crud/src/normalizarCampos.js:225` (`=== true`). Caso real: columnas `tipo` y `activo` de `vue-greenborn-tienda/src/admin/vistas/CuponesVista.vue`.
- **Archivos:** `src/helpers.js`, `test/helpers.test.js`.
- **Cambio:** en `combinarOpciones`, completar también `sortable` y `filterable` ausentes con los del `fields_def` del servidor. En `fieldsDefDesdeCampos`, enviar `false` si siguen ausentes.
- **Aceptación:** sin `sortable` y con el servidor en `true`, queda ordenable; sin dato del servidor, `false`; un valor explícito se respeta.
- **Verificar:** `npm test`.

### F06 (MEDIA, carril H) Filtro "En la lista"

- **Problema:** a) en booleanos se ofrece un cuadro de texto libre y lo escrito llega como `"si"`, que el back rechaza; el README dice que no se ofrece. b) En números, un valor no numérico se convierte en `null` y el back responde con un error confuso.
- **Evidencia:** `src/helpers.js:339-344` y `:390-395`. Reproducido: `"si,no"` envía `["si","no"]`; `"1,abc"` envía `[1,null]`.
- **Archivos:** `src/helpers.js`, `test/preferencias_filtros_ayuda.test.js`.
- **Cambio:** a) quitar `en` de `operadoresDeFiltro` cuando el campo es booleano. b) Convertir cada elemento con `valorTipado`, que ya lanza un error claro; `CrudModulo` lo muestra en el panel.
- **Aceptación:** un booleano no ofrece `en`; `"1,abc"` lanza `debe ser un número`; `"10, 50 ,"` sigue dando `[10, 50]`.
- **Verificar:** `npm test`.

### F07 (MEDIA, carril U) Id sin codificar en la URL

- **Problema:** una clave de texto con `/`, `?` o `#` apunta a otra ruta.
- **Evidencia:** `src/composables/useCrud.js:190` y `:296`. Reproducido: el id `a/b?c` genera `PUT /p/a/b?c`.
- **Archivos:** `src/composables/useCrud.js`, `test/useCrud.test.js`, `dist/`.
- **Cambio:** usar `encodeURIComponent(id)` en la edición y el borrado.
- **Aceptación:** `a/b?c` genera `/p/a%2Fb%3Fc`; los ids numéricos y UUID no cambian. Anotar en la bitácora si algún consumidor ya codifica la clave en su adaptador.
- **Verificar:** `npm run build && npm test`.

### F08 (MEDIA, carril U) Los errores del listado no dicen la causa

- **Problema:** el back detalla la causa en `errors`, pero el listado muestra solo `Parámetros de listado inválidos`. Se nota al buscar en una tabla sin campos `searchable`: el buscador siempre está visible y cada búsqueda abre una alerta sin explicación.
- **Evidencia:** `src/composables/useCrud.js:143-147` y `:164-167`; `express-greenborn-crud/src/consultaListado.js:170-171` y `:212-214`.
- **Archivos:** `src/composables/useCrud.js`, `test/useCrud.test.js`, `dist/`.
- **Cambio:** agregar al mensaje los textos de `errors`, tanto en la alerta como en el `message` que se devuelve a `TableEditor`. No ocultar el buscador: `TableEditor` no tiene una opción para quitar solo ese control.
- **Aceptación:** con `errors: { search: 'La tabla no tiene campos buscables' }` la alerta incluye ese texto, tanto si `http.get` lanza como si resuelve con `status: false`.
- **Verificar:** `npm run build && npm test`.

### F09 (BAJA, carril H) Booleano devuelto como texto

- **Problema:** si la base devuelve `'1'` o `'true'`, la casilla aparece desmarcada y al guardar se apaga el valor.
- **Evidencia:** `src/helpers.js:158-159`. Reproducido con `'1'`. El back acepta esas mismas formas (`validarEntrada.js:40-44`).
- **Archivos:** `src/helpers.js`, `test/helpers.test.js`.
- **Cambio:** considerar verdaderos `true`, `1`, `'1'` y `'true'`, tanto en `valoresIniciales` como en `construirPayload`.
- **Aceptación:** esas cuatro formas marcan la casilla; `0`, `'0'`, `'false'`, `null` y ausente, no.
- **Verificar:** `npm test`.

### F10 (BAJA, carril U) Pedidos obsoletos sin cancelar

- **Problema:** `TableEditor` 2.x pasa una señal de cancelación como segundo argumento de `api.list`, pero `useCrud` la ignora. Si falla un pedido que ya fue reemplazado, igual muestra una alerta.
- **Evidencia:** `vue-table-editor/src/components/TableEditor.vue:1737`; `src/composables/useCrud.js:153`.
- **Archivos:** `src/composables/useCrud.js`, `test/useCrud.test.js`, `dist/`.
- **Cambio:** aceptar `list(params, signal)`; si existe, pasarla en `http.get(url, { params, signal })`. Si la señal está abortada, registrar con `console.log`, no mostrar alerta y no actualizar `camposDeLista` ni `paginacion`. Sin señal, todo sigue igual.
- **Aceptación:** un pedido abortado que falla no muestra alerta; uno vigente sí; sin señal, la configuración enviada es `{ params }`.
- **Verificar:** `npm run build && npm test`.

### F11 (BAJA, carriles H y U) `maxLength` sin usar

- **Problema:** el back informa `maxLength` en `fields_def`, pero el formulario lo ignora: el error aparece recién al guardar.
- **Evidencia:** `express-greenborn-crud/src/normalizarCampos.js:276`; sin referencias a `maxLength` en `vue-greenborn-crud/src`.
- **Archivos:** `src/helpers.js`, `src/components/FormCrud.vue`, `test/helpers.test.js`, `dist/`.
- **Cambio:** validarlo en `validarFormulario` con el texto del back (`Máximo N caracteres`) y poner el atributo `maxlength` en los controles de texto, textarea, markdown y email.
- **Aceptación:** un texto más largo da error sin llamar al servidor; sin `maxLength` no cambia nada.
- **Verificar:** `npm run build && npm test`.

---

## Cierre

### Z1 Documentación, versiones, workflow y build

- **Archivos:** los README, `package.json` y `package-lock.json` de los dos paquetes, `docs/CRUD_RBAC.md`, `PAQUETES.md`, `docs/PUBLICACION.md`, `PROYECTOS_PAQUETES_GREENBORN.md` (ignorado por git), `.github/workflows/publish-express-greenborn-crud.yml` (nuevo), `publicar.sh` en los dos paquetes (nuevos) y `vue-greenborn-crud/dist/`.
- **Versiones:** según D7.
- **README del front**, correcciones ya detectadas:
  - `:19`: el rango de modal-manager no coincide con `package.json`.
  - `:21-22`: dice 0.4.2 sin publicar; la 0.5.0 está publicada.
  - `:24`: dice que el CSS viene en el bundle y que importarlo es opcional. Es falso: el JS no lo inyecta. Hay que importar `style.css` e incluirlo en los ejemplos. También falta mencionar el export `./dist/style.css`.
  - `:42-70`: el ejemplo usa `acciones` sin definirla y su `get` no envía `withCredentials`, a diferencia de los demás métodos.
  - `:74`: actualizar con F03.
  - `:100`: el filtro por columna de `TableEditor` no se puede activar desde `CrudModulo`, porque no expone `showFilterRow`.
  - `:300-331`: faltan las opciones `preferencias`, `ayuda`, `acciones` y `formulario`, y las claves devueltas de filtros, paginación y ayuda.
  - `:337-358`: faltan helpers exportados (`ETIQUETAS_OPERADOR`, `operadoresDeFiltro`, `construirFiltrosAvanzados`, `combinarFiltros`, `opcionesTamanoPagina`, `pageSizeAceptado`, `resolverAyuda`, `atributosAyuda`, `clavePreferenciasTabla`, `crearPreferenciasLocales`, `crearAdaptadorPreferencias`).
  - `:385`: dice que la demo no devuelve `paginacion`; sí la devuelve.
  - `src/composables/useCrud.js:44` documenta una opción `logger` que no se usa: quitarla del comentario.
- **README del back:** notas de B01 a B10; advertir que con `joins` las columnas de `filtroBase` deben llevar el prefijo de la tabla (reproducido: una columna ambigua da 500); `:111`: agregar `paginacion` y `ayuda` a la respuesta de `/list`; destacar D5; explicar D8.
- **`docs/CRUD_RBAC.md`:** `:3` dice tres paquetes y son cuatro; `:177`: el `get` del ejemplo no envía `withCredentials`; `:207`: falta `paginacion`; agregar las respuestas 404 y 409 a la tabla; importar los estilos en el ejemplo.
- **`PROYECTOS_PAQUETES_GREENBORN.md`:** `:76` indica 0.4.2 local y 0.4.1 en npm (ambas son 0.5.0); `:195` indica `^0.4.0` para `sgi-frontend` (usa `^0.5.0`). Revisar si corresponde listar a `express-greenborn-tienda`, `vue-greenborn-tienda` y `express-greenborn-fuentes`, que dependen de estos paquetes.
- **Publicación:** el back no tiene workflow, `publicar.sh` ni `repository`. Agregar `repository` (`git+https://github.com/Greenborn/opencode_dev.git`) y `homepage`; crear el workflow a partir de `publish-express-greenborn-git-graph.yml`, con tag `express-greenborn-crud-v<versión>`, OIDC y sin tokens. Al front le falta `publicar.sh` (su prefijo de tag es `crud-vue-v`). Copiar el script de `vue-greenborn-tienda/publicar.sh`. Regenerar con `node scripts/publicaciones.mjs doc`.
- **Aceptación:** `npm run build && npm test` en F y `npm test` en B, `express-greenborn-tienda` y `express-greenborn-fuentes` en verde; `npm pack --dry-run` lista lo esperado. Revisar en la demo (`npm run dev` en F, puerto 5175, con autorización del usuario para levantarla): alta, edición con fecha, filtros y orden.

### Z2 Commit (coordinador, con autorización del usuario)

- Hay cambios ajenos sin commitear en `AGENTS.md`, `PAQUETES.md`, `docs/PUBLICACION.md` y `express-greenborn-miniaturas-3d/`: no mezclarlos. Agregar al commit solo los archivos de este plan.

### Z3 Publicación (coordinador, con autorización del usuario)

- El usuario configura en npmjs.com el trusted publisher de `@greenborn/express-greenborn-crud` (owner `Greenborn`, repo `opencode_dev`, archivo `publish-express-greenborn-crud.yml`). El paquete ya existe en npm, así que no corresponde usar token.
- Con los commits subidos: `./publicar.sh --dry-run` y `./publicar.sh` en cada paquete, primero el back.
- **Aceptación:** `npm view <paquete> version` devuelve la versión nueva. Regenerar `docs/PUBLICACION.md` y actualizar `PAQUETES.md`.

### C1 Consumidores (preguntar siempre antes de tocarlos)

- Del monorepo: `express-greenborn-tienda` (`^0.4.0`), `vue-greenborn-tienda` (`^0.5.0`) y `express-greenborn-fuentes` (`^0.4.0`). Con D7 = A hay que ampliar sus rangos, subir su versión y publicarlos.
- Externos: `precios/back`, `precios/front` (usa el front `^0.4.0`), `sgi-backend` y `sgi-frontend`.
- Qué revisar: B04 hace innecesaria parte de `ajustar_filtro_fecha` en `precios`; `sgi-frontend` no importa los estilos del paquete; la tienda puede quitar su comprobación previa por RESTRICT (B07), aunque su mensaje es más claro.

---

## No revisado o sin confirmar

- MySQL, MariaDB y PostgreSQL reales: todo se reprodujo con SQLite.
- Componentes en un navegador: se leyó el código y se probaron `useCrud` y los helpers en Node.
- El rechazo de MySQL a fechas ISO con `Z` (F04) y los códigos del driver `sqlite3` (B07).
- `requireAnyPermission`: se leyó sin encontrar problemas; no se hicieron pruebas nuevas.

## Bitácora

| Fecha | Punto | Resultado y notas |
|---|---|---|
| 2027-01-02 | — | Auditoría y plan. Sin cambios de código. |
| 2027-01-02 | — | Decisiones: el usuario no respondió una por una; se asumió la recomendada (D1=A, D2=A, D3=A, D4=A, D5=A, D6=C: sin soporte nuevo de PostgreSQL, solo documentar, D8=A). D7 no aplica: la ejecución excluye versiones, publicación, workflows, dependencias, commits y consumidores. |
| 2027-01-02 | B01, B02, B03 | Hecho. B 152 tests (150 pasan, 2 MySQL saltados). El id de la respuesta de DELETE pasa a tener el tipo de la base (ajustados crud.test.js y softdelete.test.js). filtroBase se ejecuta al compilar la query (varias veces por pedido); join/orderBy dentro de él no funcionan: documentar. |
| 2027-01-02 | B04, B05, B06, B07 | Hecho. Documentar: día completo en filtros; formatos de fecha admitidos (valores guardados en otro formato ya no se pueden reenviar). |
| 2027-01-02 | B08, B09 | Hecho. express-greenborn-tienda 214/214 y express-greenborn-fuentes 8/8 con el código local del CRUD (fuentes tiene una copia instalada: se redirigió con un loader temporal). |
| 2027-01-02 | B10 | Cerrado sin código (D6=C). La limitación queda documentada en el README; PostgreSQL sigue sin probarse contra un servidor real. |
| 2027-01-02 | F01, F03, F05, F06, F07, F08, F09, F10 | Hecho. npm run build && npm test: F 74/74. |
| 2027-01-02 | F04, F11 | Hecho. F 74/74 con TZ=UTC y TZ=America/Argentina/Buenos_Aires. Sin verificar en navegador. Si un formulario solo tiene fechas y no se cambia ninguna, el payload queda vacío y el back responde 400 'No hay campos para actualizar'. Queda build en dist/. |
| 2027-01-02 | F02 | Código hecho (texto_plano en alertas y confirmación, con test). PENDIENTE: subir el peer de modal-manager a ^1.8.1 \|\| ^2.0.0 en package.json y package-lock.json (excluido: cambia dependencias). Con modal-manager 1.7.x o 1.8.0 la opción se ignora y el riesgo de HTML sigue; el README lo advierte. |
| 2027-01-02 | Z1 | Solo contenido: README de back y front, docs/CRUD_RBAC.md, PROYECTOS_PAQUETES_GREENBORN.md (filas desactualizadas de vue-greenborn-crud; tienda y fuentes no se listan porque el registro excluye el monorepo) y comentario de useCrud. PENDIENTE: versiones, repository/homepage del back, workflow, publicar.sh, PAQUETES.md, docs/PUBLICACION.md, npm pack y revisión en la demo (requiere levantarla). Z2, Z3 y C1 no ejecutados. |
