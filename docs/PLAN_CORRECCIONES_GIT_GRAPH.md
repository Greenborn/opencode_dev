# Plan de correcciones: `express-greenborn-git-graph` y `vue-greenborn-git-graph`

Auditoría del 2027-01-01 sobre la 0.1.0 de ambos (sin publicar en npm, verificado con `npm view`). Estado: **sin ejecutar; faltan las decisiones D1 a D7**.

## 0. Contexto común (incluir en el prompt de cada agente)

- Raíz del monorepo: `/media/debian/Datos_EX4/Trabajo/Greenborn/test_desarrollo_agentes/opencode_dev/greenborn_1`. Las rutas son relativas a ella.
- Abreviaturas: **BK** = `express-greenborn-git-graph`, **FR** = `vue-greenborn-git-graph`, **CO** = consumidor, `/media/debian/Datos_EX4/Trabajo/Greenborn/test_desarrollo_agentes` (`backend/` y `frontend/`).
- Las líneas citadas son de la 0.1.0 y se corren con cada tarea: ubicar el código por el nombre de la función.
- JavaScript puro, sin TypeScript. Sin `||` como fallback de parámetros requeridos. Sin `alert()`. Todo `catch` registra en consola. Textos en español con tildes.
- No comitear, no publicar, no tocar versiones, README ni otros documentos salvo en las tareas Z. El monorepo tiene trabajo ajeno sin comitear: no usar `git checkout`, `git stash`, `git add` ni `git restore`.
- No matar procesos ni reiniciar servicios. Los repositorios de prueba se crean con `mkdtempSync(join(tmpdir(), ...))` y se borran en `after`.
- Cambios retrocompatibles: no quitar ni renombrar campos, props, eventos ni exportaciones.
- Tests base: BK 3 en verde, FR 2 en verde (`npm test` en cada carpeta).
- Cada tarea escribe primero el test que falla y después la corrección. Si el test no falla, informar y no cambiar nada.
- Al terminar: informar archivos tocados, resultado de los tests y cambios para el README. El coordinador actualiza la sección 7; los agentes no editan este archivo.

## 1. Hallazgos

**CONFIRMADO** = reproducido con git 2.47.3 y Node 24 sobre repositorios temporales. **PROBABLE** = solo lectura.

Cantidades: 4 altas, 9 medias, 13 bajas (26 en total).

### Altas

| ID | Paquete | Dónde | Estado | Hallazgo |
|---|---|---|---|---|
| H01 | BK | `src/historial.js:8-9`, `:61`, `:70-75` | CONFIRMADO: commit con `\x1e` y con `\x1f` en el asunto | El comentario dice que los separadores `\x1f`/`\x1e` hacen seguro cualquier mensaje, pero Git los acepta en el asunto y en el autor. Con `\x1e` lanza `Cannot read properties of undefined (reading 'split')` y **un solo commit deja sin grafo a todo el repositorio**; con `\x1f` se corren las columnas. Un asunto armado a propósito inserta un commit falso con autor y rama a elección. |
| H02 | BK | `src/historial.js:58-62` | CONFIRMADO: el script de `gpg.program` se ejecutó y su salida quedó dentro de `hash` | `git log` respeta `log.showSignature` y `gpg.program` del `.git/config` del repositorio leído. Un repositorio con esa configuración y un commit firmado **ejecuta un programa arbitrario**, pese a que el paquete promete "solo lectura". Sin malicia, `log.showSignature=true` corrompe el `hash` de los commits firmados. La configuración local no viaja en un `clone`; afecta a directorios copiados o de terceros con el mismo dueño. |
| H03 | FR | `src/composables/useGitHistorial.js:40-43` | CONFIRMADO: `pageSize` 2500 y total 9000; la tercera carga falla y `refresh()` sigue fallando | `loadMore` sube `maxCount` antes de saber si el pedido anda y sin conocer el tope de 5000 del back. Al pasarlo, el back responde 400, **todo refresco posterior falla** y el botón "Cargar más" sigue visible. Con la página de 200 ocurre en la carga 26. Un corte de red también lo sube de más (pedidos observados: 10, 20, 30, 30). |
| H04 | FR | `useGitHistorial.js:32-34`, `GitRepoView.vue:9-15` | CONFIRMADO: montado en jsdom con un `cargar` que lanza | Un error se muestra como **"El directorio no contiene un repositorio Git"** si es la primera carga, y no se muestra en absoluto si ya había datos (la pantalla queda idéntica). No hay `error` expuesto: solo la consola. |

### Medias

| ID | Paquete | Dónde | Estado | Hallazgo |
|---|---|---|---|---|
| H05 | BK y FR | `src/router.js:21-25`, `FR/README.md:13`, `FR/src/demo/App.vue:21`, `useGitHistorial.js:23` | CONFIRMADO: la respuesta del router deja `isGitRepo` en `undefined` | Contrato roto: el front exige `isRepo` y `rootPath`, que el back no devuelve. Conectarlos directo muestra siempre "sin repositorio". La demo lo tapa con `isRepo: true, rootPath: 'demo'` y CO con un pedido extra a `git-verify`. |
| H06 | BK | `src/router.js:22-26` | CONFIRMADO: respuestas HTTP con directorio sin repo, inexistente y `resolverDirectorio` que lanza | No ser un repositorio responde 500. El cliente recibe la línea de comando completa, el stderr de Git (en el idioma del servidor) y mensajes internos del proyecto (por ejemplo, un error de SQLite). No hay un código para distinguir casos. Además, la respuesta de error no incluye `total`. |
| H07 | BK | `src/historial.js:59`, `:66` | CONFIRMADO: `stash` + `notes` dan 4 commits en lugar de 1; `git replace` repite el hash | `--all` incluye `refs/stash`, `refs/notes/*`, `refs/replace/*` y los HEAD de otros worktrees: aparecen como commits sin etiqueta y suman en `total`. Con `git replace` el mismo hash sale dos veces, lo que duplica las `key` de Vue y dibuja un carril suelto. |
| H08 | BK | `src/historial.js:65`, `:85-88` | CONFIRMADO: tag anotado | `tags[].commitHash` es el hash del objeto tag, no el del commit, en los tags anotados. No coincide con ningún commit. |
| H09 | BK | `src/historial.js:64-65` | CONFIRMADO: rama y tag llamados `v1` | `%(refname:short)` devuelve `heads/v1` y `tags/v1` cuando el nombre es ambiguo, pero la decoración del commit dice `v1`. La rama actual no se resalta (`GitGraph.vue:56`) y la barra muestra `heads/v1`. En CO, ese nombre llega a `TicketInfoBar.vue:200`, que lo compara con la rama del ticket y avisaría una diferencia falsa. |
| H10 | BK | `src/historial.js:19-22` | CONFIRMADO: `git` falso que no termina; sin respuesta a los 5 s | Ningún comando tiene `timeout`. En el front `loading` queda en `true`, el botón deshabilitado y la actualización automática detenida, porque salta mientras `loading` es `true`. |
| H11 | BK | `src/historial.js:58-62` | CONFIRMADO: `log.excludeDecoration` e `i18n.logOutputEncoding` | La configuración del repositorio o del usuario cambia el resultado: `log.excludeDecoration` borra etiquetas de los commits y `i18n.logOutputEncoding=ISO-8859-1` rompe tildes y eñes (`ñandú` sale con caracteres de reemplazo). |
| H12 | BK | `src/historial.js:41-48` | CONFIRMADO: repositorio bare y `PATH` sin `git` | `raizRepositorio` devuelve `null` ("no es un repositorio") ante cualquier fallo: falta `git`, dueño no confiable o repositorio bare, que `leerHistorial` sí lee. |
| H13 | FR | `GitGraph.vue:3`, `GitRepoView.vue:4,10,12,22,26,30,60,67,77,81` | CONFIRMADO por cálculo de contraste | Fondos oscuros fijos con `text-muted`/`text-secondary` de Bootstrap. En tema claro, "No hay commits" y "sin repositorio" tienen contraste 1,16:1 y 1,07:1 (**ilegibles**); el resto, 3,4:1. CO usa `data-bs-theme="dark"` y no lo nota. |

### Bajas

| ID | Paquete | Dónde | Estado | Hallazgo |
|---|---|---|---|---|
| H14 | BK | `src/historial.js:19-22` | CONFIRMADO con `GIT_DIR` en el entorno | Si el proceso heredó `GIT_DIR` o `GIT_WORK_TREE` (por ejemplo, lanzado desde un hook), se lee otro repositorio e ignora `cwd`. |
| H15 | BK | `src/historial.js:35`, `:84` | CONFIRMADO: `origin/fix/HEAD` | El filtro `endsWith('/HEAD')` oculta ramas remotas reales cuyo nombre termina en `/HEAD`. El alias se reconoce por `%(symref)`. |
| H16 | BK | `src/historial.js:51-52` | CONFIRMADO: `true`, `[5]` y `"0x10"` se aceptan | `Number()` deja pasar valores que no son enteros, en contra del README. |
| H17 | BK y FR | `historial.js:78-91`, `GitRepoView.vue:20` | CONFIRMADO: HEAD separado y rama sin commits | No se informa el estado de HEAD: la barra muestra "—" con HEAD separado y también en un repositorio vacío con rama. |
| H18 | BK y FR | `historial.js:60`, `GitGraph.vue:63` | CONFIRMADO: un commit de las 08:00 -03:00 aparece encima de otro de las 10:00 UTC | `date` es la hora local del autor sin zona horaria: las fechas se ven desordenadas y no se pueden comparar. |
| H19 | FR | `GitRepoView.vue:26`, `:138-146` | CONFIRMADO: al pasar `autoRefreshMs` de 50 a 100000 siguió refrescando cada 50 ms | El texto dice "cada 10 segundos" sea cual sea `autoRefreshMs`, y cambiar la prop no reinicia el intervalo. |
| H20 | FR | `GitRepoView.vue:127-133` | CONFIRMADO en jsdom sin `navigator.clipboard` | "Copiar" no da ninguna respuesta visible. En HTTP sin TLS (fuera de localhost) la API no existe y el botón parece roto. |
| H21 | FR | `GitGraph.vue:43-50` | CONFIRMADO: `role` y `tabindex` nulos | Los commits solo se pueden elegir con el mouse. |
| H22 | FR | `GitGraph.vue:3`, `README.md:31` | CONFIRMADO por lectura del CSS compilado | El README dice que `GitGraph` no requiere Bootstrap, pero el aviso de historial vacío usa sus clases. |
| H23 | FR | `src/layout.js:23-62` | CONFIRMADO: 5000 commits con 300 carriles, 203 a 425 ms; con 2000, 0,6 a 8 s | `computeLayout` recorre todos los carriles varias veces por commit y se recalcula en cada actualización. La versión de T14 tarda cerca de un décimo con idéntico resultado (5000 grafos aleatorios). |
| H24 | FR | `src/demo/main.js`, `package.json` | CONFIRMADO por lectura | La demo usa `GitRepoView`, que requiere Bootstrap 5, pero no lo carga ni lo declara. Se ve sin estilos. |
| H25 | ambos | `test/` | CONFIRMADO | Sin tests del composable ni de los componentes; en BK no se prueban tags anotados, HEAD separado, repositorio vacío ni mensajes con separadores. |
| H26 | docs | `PROYECTOS_PAQUETES_GREENBORN.md`, `CO/docs/ENDPOINTS.md:481`, workflow de BK línea 48 | CONFIRMADO | El listado de consumidores no menciona ninguno de los dos paquetes ni a CO. `ENDPOINTS.md` dice `execFileSync` y separadores de control (es `execFile`). El workflow de BK dice "prepublishOnly ejecuta el build" y BK no tiene ese script. |

### Observaciones del consumidor (fuera de los paquetes, PROBABLES)

- **C1** `backend/src/routes/command.routes.js:195` hace `trim()` del `cwd` y `directorioDeSesion` (`:262`) no: con un espacio final, `git-verify` dice que hay repositorio y el grafo falla.
- **C2** `git-verify` (`:192`) usa `process.cwd()` si la sesión no tiene directorio, y el grafo responde 404: con H04 corregido se verá un error en lugar de "sin repositorio".
- **C3** `RepositorioTab.vue:56` guarda `null` con HEAD separado, mientras `stores/git.js` guarda `HEAD`: abrir el tab oculta la rama en `TicketInfoBar`.

### Revisado y sin problemas

- Inyección de argumentos: no hay. `execFile` sin shell, `maxCount` se valida como número y `cwd` no es un argumento.
- XSS: no hay `v-html`; todo pasa por la interpolación de Vue.
- Carriles: 3000 historiales aleatorios (merges de hasta 3 padres, varias raíces) sin cortes entre filas; merge octopus y raíces múltiples reales, correctos.
- Repositorio vacío, rama huérfana y tag a un blob: no fallan. 200.000 commits: unos 0,7 s sin `commit-graph` y 0,13 s con él, aceptable.
- El `dist/` local coincide con el código, y las copias instaladas en CO coinciden con los paquetes.
- `PAQUETES.md`, `AGENTS.md` y `docs/PUBLICACION.md` son coherentes con la 0.1.0. Los workflows y `publicar.sh` son correctos.

## 2. Decisiones del usuario

| # | Pregunta | Opciones | Recomendación | Bloquea |
|---|---|---|---|---|
| D1 | ¿Qué responde el router si el directorio no es un repositorio? | A: 200 con `success: true, isRepo: false` y listas vacías. B: 404 con `success: false, code: 'NO_REPO'` | **A**: no es un fallo, y permite conectar back y front sin código intermedio. No afecta a CO, que pregunta antes a `git-verify` | T07 |
| D2 | ¿El router devuelve la ruta absoluta del repositorio (`rootPath`)? | A: solo si se pide con `exponerRaiz: true`; si no, `null`. B: siempre | **A**: la ruta del servidor es información interna. CO ya la obtiene de `git-verify` | T07 |
| D3 | ¿Qué referencias recorre el grafo? | A: HEAD, ramas, remotas y tags. B: todas, etiquetando stash y notas | **A**: quita ruido y duplicados. Dejan de verse los stash y los HEAD separados de otros worktrees | T03 |
| D4 | ¿Cómo seguir después de 5000 commits? | A: detenerse en 5000 con un aviso. B: paginar por tramos (cursor), con cambio de contrato | **A** ahora; B solo si hay un caso real | T09, T10 |
| D5 | ¿Cómo mostrar la fecha? | A: dejar la hora del autor y sumar `dateIso`, visible al pasar el mouse. B: convertir a la hora de quien mira | **A**: no cambia lo que se ve hoy | T05, T13 |
| D6 | Versión y primera publicación | A: pasar a 0.2.0 y que esa sea la primera en npm. B: publicar antes la 0.1.0 | **A**: la 0.1.0 tiene H01 y H02. La primera publicación requiere un token de npm de la organización | Z1, Z4 |
| D7 | ¿Se actualiza CO? (obligatorio preguntar, AGENTS.md) | A: copiar la 0.2.0 por `file:` y corregir C1 a C3. B: solo los paquetes. C: pasar a `^0.2.0` de npm | **A**, y C cuando esté publicada. Reiniciar el backend necesita otra autorización | Z5 |

Sin decisiones se pueden hacer T01, T02, T04, T06, T08, T11, T12 y T14.

## 3. Tareas atómicas: back (BK)

Verificación de todas: `cd express-greenborn-git-graph && npm test`. Los tests van en un archivo nuevo por tarea, `test/<ID>.test.js`, sin editar `test/historial.test.js`. Modelo de ayudante para los repositorios de prueba: el bloque `git(...)` y `before/after` de `test/historial.test.js`.

El código de T01 a T06 se probó junto en un prototipo temporal: los 3 tests actuales pasan y los casos de H01, H02, H07 a H09, H11, H12 y H14 a H17 dan el resultado esperado.

### T01. Ejecutor de Git con errores tipados, límite de tiempo y entorno limpio

- **Cierra:** H10, H14; base de H06 y H12. **Depende de:** nada. **Modelo:** sonnet.
- **Archivos:** nuevos `src/errores.js`, `src/git.js`, `test/T01.test.js`; `src/historial.js`; `src/index.js` (sin cambios si `historial.js` reexporta `ErrorGitGraph`).
- **Cambios:**
  1. `src/errores.js`: mover ahí `ErrorGitGraph` con un tercer parámetro opcional, `constructor(status, message, code = null)`, que asigna `this.code`.
  2. `src/git.js`, con este contenido:

```js
import { execFile } from 'node:child_process'
import { stat } from 'node:fs/promises'
import { promisify } from 'node:util'
import { ErrorGitGraph } from './errores.js'

const ejecutar = promisify(execFile)
export const TIMEOUT_MS = 30000

// Variables heredadas que harían leer otro repositorio distinto de `cwd`.
const VARIABLES_DE_REPO = [
  'GIT_DIR', 'GIT_WORK_TREE', 'GIT_COMMON_DIR', 'GIT_INDEX_FILE', 'GIT_NAMESPACE', 'GIT_PREFIX',
  'GIT_OBJECT_DIRECTORY', 'GIT_ALTERNATE_OBJECT_DIRECTORIES',
]

// LC_ALL=C: los mensajes de Git se reconocen en inglés (ver clasificar).
function entorno() {
  const env = { ...process.env, LC_ALL: 'C', LANGUAGE: '' }
  for (const v of VARIABLES_DE_REPO) delete env[v]
  return env
}

async function clasificar(err, cwd) {
  if (err.killed && err.signal) return new ErrorGitGraph(504, 'Git tardó demasiado en responder', 'TIEMPO_AGOTADO')
  if (err.code === 'ENOENT' || err.code === 'ENOTDIR') {
    // spawn informa ENOENT tanto si falta el ejecutable como si falta el directorio.
    const info = await stat(cwd).catch((e) => {
      console.log(`[git-graph] No se pudo leer ${JSON.stringify(cwd)}:`, e.message)
      return null
    })
    return info && info.isDirectory()
      ? new ErrorGitGraph(500, 'Git no está disponible en el servidor', 'GIT_NO_DISPONIBLE')
      : new ErrorGitGraph(404, 'El directorio no existe', 'DIRECTORIO_INEXISTENTE')
  }
  const stderr = String(err.stderr)
  if (stderr.includes('not a git repository')) {
    return new ErrorGitGraph(404, 'El directorio no es un repositorio Git', 'NO_REPO')
  }
  if (stderr.includes('dubious ownership')) {
    return new ErrorGitGraph(403, 'Git no confía en el dueño del repositorio (safe.directory)', 'REPO_NO_CONFIABLE')
  }
  return new ErrorGitGraph(500, 'Git no pudo leer el repositorio', 'GIT_FALLO')
}

// `salidaUno`: valor a devolver si Git termina con código 1 (respuesta "no" de
// symbolic-ref -q y rev-parse -q, no un fallo).
export async function git(cwd, args, { timeoutMs = TIMEOUT_MS, salidaUno } = {}) {
  try {
    const { stdout } = await ejecutar('git', args, {
      cwd, env: entorno(), encoding: 'utf-8', maxBuffer: 50 * 1024 * 1024, timeout: timeoutMs,
    })
    return stdout
  } catch (err) {
    if (err.code === 1 && salidaUno !== undefined) return salidaUno
    console.log(`[git-graph] Falló git ${args[0]} en ${JSON.stringify(cwd)}:`, err.message)
    throw await clasificar(err, cwd)
  }
}
```

  3. `src/historial.js`: borrar la clase, `ejecutar` y la función `git` locales; importar las nuevas y `export { ErrorGitGraph }`. `leerHistorial(cwd, { maxCount, timeoutMs } = {})` pasa `{ timeoutMs }` a cada llamada. Los dos errores 400 existentes suman código: `MAX_COUNT_INVALIDO` y `DIRECTORIO_REQUERIDO`.
- **Tests:** directorio sin repo → `{ status: 404, code: 'NO_REPO' }`; inexistente → `DIRECTORIO_INEXISTENTE`; `process.env.PATH` a una carpeta vacía → `GIT_NO_DISPONIBLE` (restaurar en `finally`); `PATH` con un `git` falso (`exec sleep 5`) y `timeoutMs: 200` → 504 `TIEMPO_AGOTADO`; `GIT_DIR` de otro repositorio en `process.env` → se lee el de `cwd`.
- **Aceptación:** tests nuevos y anteriores en verde; ningún mensaje de error contiene "Command failed".

### T02. Formato con NUL y `git log` independiente de la configuración

- **Cierra:** H01, H02, H11. **Depende de:** T01. **Modelo:** sonnet.
- **Archivos:** `src/historial.js`, `test/T02.test.js`.
- **Cambios en `leerHistorial`:**
  1. Quitar `FS` y `RS`. Un objeto commit no puede contener NUL en el asunto ni en el autor, por lo que es el único separador seguro. Constantes: `const CAMPOS = 7` y `const FORMATO = '--format=%H%x00%h%x00%s%x00%an%x00%ad%x00%P%x00%D'`. Usar `%x00`, no un NUL literal (`execFile` lo rechaza).
  2. Argumentos: `'log', '-z', '--no-show-signature', '--encoding=UTF-8', '--all', '--date-order', '--max-count=…', '--decorate=full', '--decorate-refs=HEAD', '--decorate-refs=refs/heads', '--decorate-refs=refs/remotes', '--decorate-refs=refs/tags', '--date=format:%Y-%m-%d %H:%M', FORMATO`. No usar `--clear-decorations`: exige Git 2.39.
  3. Lectura: `const campos = log.split('\0')` y recorrer de a `CAMPOS` mientras `i + CAMPOS <= campos.length` (con `-z` cada commit también termina en NUL, así que sobra un último elemento vacío).
- **Tests:** asunto `a\x1eb` y `a\x1fb` intactos y con `isHead: true`; autor `Ju\x1fan` intacto; asunto que imita un registro completo → un solo commit; con `i18n.logOutputEncoding=ISO-8859-1` el asunto `ñandú` llega bien; con `log.excludeDecoration=refs/tags/*` el commit conserva su tag. Firma: crear un commit con cabecera `gpgsig` mediante `git cat-file commit HEAD` + `git hash-object -t commit -w --stdin` + `git reset --hard`, configurar `log.showSignature=true` y `gpg.program` con un script que crea un archivo testigo; el `hash` cumple `/^[0-9a-f]{40}$/` y el testigo **no** existe.
- **Aceptación:** tests en verde y ningún `\x1e` ni `\x1f` en `src/`.

### T03. Recorrer solo HEAD, ramas, remotas y tags

- **Cierra:** H07. **Depende de:** T02 y D3 = A. **Modelo:** haiku.
- **Archivos:** `src/historial.js`, `test/T03.test.js`.
- **Cambios:** `const REVISIONES = ['--ignore-missing', 'HEAD', '--branches', '--remotes', '--tags']`. En `log`, quitar `--all` y terminar los argumentos con `...REVISIONES, '--'`. El conteo pasa a `['rev-list', '--count', ...REVISIONES, '--']`. `--ignore-missing` evita el fallo en un repositorio sin commits.
- **Tests:** con `git stash` y `git notes add`, `total` 1 y un commit; tras `git replace --graft HEAD`, los hash no se repiten; repositorio vacío → `commits: []`, `total: 0`; HEAD separado con un commit propio → ese commit aparece con `isHead: true`; rama huérfana sin commits junto a `main` → se ven los de `main`.
- **Aceptación:** tests en verde; `total` coincide con `commits.length` en todos esos casos.

### T04. Listado de referencias sin nombres ambiguos y con el commit de cada tag

- **Cierra:** H08, H09, H15. **Depende de:** T02 (mismo archivo, después de T03 si se hace). **Modelo:** sonnet.
- **Archivos:** `src/historial.js`, `test/T04.test.js`.
- **Cambios:**
  1. Reemplazar los tres `for-each-ref` por uno: `['for-each-ref', 'refs/heads', 'refs/remotes', 'refs/tags', '--format=%(refname)%09%(HEAD)%09%(symref)%09%(objecttype)%09%(objectname)%09%(*objecttype)%09%(*objectname)']`. Separar cada línea con `split('\t')`, sin `trim()` (la marca de HEAD puede ser un espacio).
  2. El nombre sale de quitar el prefijo: 11 caracteres en `refs/heads/`, 13 en `refs/remotes/`, 10 en `refs/tags/`.
  3. Una remota con `symref` no vacío es un alias: no va en `remotes` y se guarda su nombre completo en un `Set` llamado `alias`. Las demás se incluyen aunque terminen en `/HEAD`.
  4. `tags[].commitHash`: `objectname` si el tipo es `commit`; `*objectname` si `*objecttype` es `commit`; si no, `null`.
  5. `leerRefs(decoracion, alias)`: cambiar `!ref.endsWith('/HEAD')` por `!alias.has(ref)`.
- **Tests:** tag anotado y liviano con el mismo `commitHash`, igual al del commit; tag a un blob → `null`; rama y tag `v1` con la rama activa → `branches` tiene `{ name: 'v1', isCurrent: true }` y `tags` tiene `v1`; `refs/remotes/origin/fix/HEAD` aparece en la lista y en el commit, y el alias `origin/HEAD` no.
- **Aceptación:** tests en verde. Las formas `{ name, isCurrent }` y `{ name, commitHash }` no cambian. Nota: un tag que apunta a otro tag solo se resuelve del todo con Git 2.45 o posterior; antes puede dar `null`.

### T05. Estado de HEAD y fecha con zona horaria

- **Cierra:** H17 y H18 (lado back). **Depende de:** T04; la parte `dateIso`, de D5 = A. **Modelo:** sonnet.
- **Archivos:** `src/historial.js`, `test/T05.test.js`.
- **Cambios:**
  1. Agregar `%aI` después de `%ad` en `FORMATO`, `CAMPOS = 8` y el campo `dateIso` en cada commit. `date` no cambia.
  2. Dos lecturas más en el `Promise.all`: `git(cwd, ['symbolic-ref', '-q', 'HEAD'], { timeoutMs, salidaUno: '' })` y `git(cwd, ['rev-parse', '-q', '--verify', 'HEAD^{commit}'], { timeoutMs, salidaUno: '' })`.
  3. Campo nuevo en la respuesta: `head: { branch, hash, detached }`. `branch` sin `refs/heads/` o `null`; `hash` o `null` si no hay commits; `detached` es `true` si `symbolic-ref` no devolvió nada.
- **Tests:** rama normal → `{ branch: 'main', hash: <40 hex>, detached: false }`; vacío → `{ branch: 'main', hash: null, detached: false }`; separado → `{ branch: null, hash: <40 hex>, detached: true }`; `dateIso` de un commit con `--date=2026-01-01T08:00:00-0300` es `2026-01-01T08:00:00-03:00` y `date` es `2026-01-01 08:00`.
- **Aceptación:** tests en verde.

### T06. `raizRepositorio` y validación de `maxCount`

- **Cierra:** H12, H16. **Depende de:** T01 (mismo archivo que T02 a T05: hacerla después). **Modelo:** haiku.
- **Archivos:** `src/historial.js`, `test/T06.test.js`.
- **Cambios:**
  1. `raizRepositorio(cwd, { timeoutMs } = {})`: ejecutar `rev-parse --is-bare-repository --absolute-git-dir` (dos líneas). Si la primera es `true`, devolver la segunda; si no, devolver `rev-parse --show-toplevel` sin el salto de línea final. En el `catch`, registrar; devolver `null` solo si `err.code === 'NO_REPO'` y relanzar en los demás casos.
  2. `maxCount`: aceptar un entero, o un texto que cumpla `/^\d+$/` (se convierte). Cualquier otro tipo → el 400 actual.
- **Tests:** bare → su directorio; directorio sin repo → `null`; sin `git` en el `PATH` → rechaza con `GIT_NO_DISPONIBLE`; `maxCount` `'5'` se acepta; `true`, `[5]`, `'0x10'`, `1.5`, `5001` y `null` dan 400.
- **Aceptación:** tests en verde.

### T07. Contrato del router: `isRepo`, `rootPath` y errores sin detalles internos

- **Cierra:** H05 (lado back), H06. **Depende de:** T05, T06, D1 = A, D2 = A. **Modelo:** sonnet.
- **Archivos:** `src/router.js`, `test/T07.test.js`.
- **Cambios:**
  1. Firma: `createGitGraphRouter({ resolverDirectorio, exponerRaiz = false, timeoutMs } = {})`.
  2. Éxito: `{ success: true, isRepo: true, rootPath, ...historial, error: null, code: null }`. `rootPath` es `await raizRepositorio(cwd, { timeoutMs })` si `exponerRaiz` es `true`; si no, `null`.
  3. `VACIO` suma `total: 0` y `head: null`.
  4. Error con `code === 'NO_REPO'`: 200 con `{ success: true, isRepo: false, rootPath: null, ...VACIO, error: null, code: 'NO_REPO' }`.
  5. Otro `ErrorGitGraph`: su `status` con `{ success: false, isRepo: null, rootPath: null, ...VACIO, error: err.message, code: err.code }`.
  6. Cualquier otro error: registrar el error completo (`console.log('…', err)`) y responder 500 con `error: 'No se pudo leer el historial Git'` y `code: 'ERROR_INTERNO'`. Nunca enviar `err.message`.
- **Tests (HTTP real, como el test de router existente):** las cuatro formas anteriores; todas las respuestas tienen las mismas claves; si `resolverDirectorio` lanza `new Error('SQLITE secreto')`, el cuerpo no contiene `secreto`; si lanza `ErrorGitGraph(404, 'Sin directorio')`, llegan ese estado y mensaje; `rootPath` es `null` por defecto y la ruta real con `exponerRaiz: true`.
- **Aceptación:** tests en verde. Compatibilidad con CO: `RepositorioTab.vue` pisa `isRepo` y `rootPath` con los de `git-verify`, así que no cambia nada.

## 4. Tareas atómicas: front (FR)

Verificación de todas: `cd vue-greenborn-git-graph && npm test && npm run build`. Los tests de funciones puras y del composable van en `test/*.test.js` (`node --test`); los de componentes, en `test/componente/*.test.js` (`vitest`, desde T08).

### T08. Infraestructura de tests de componentes

- **Cierra:** base de H25. **Depende de:** nada. **Modelo:** haiku.
- **Archivos:** `package.json`, `package-lock.json`, nuevos `vitest.config.js` y `test/componente/montaje.test.js`.
- **Cambios:** copiar el patrón de `vue-greenborn-money-input`: su `vitest.config.*`, script `"test": "node --test test/*.test.js && vitest run"` y devDependencies `@vue/test-utils` `^2.4.6`, `jsdom` `^25.0.1`, `vitest` `^2.1.9`. Sumar también `bootstrap` `^5.3.0` como devDependency (la usa T15). Ejecutar `npm install` en FR. Importar los `.vue` desde `src/`, no desde `dist/`: el workflow corre los tests antes del build.
- **Test:** `GitRepoView` con un `cargar` simulado (2 commits, rama `main`) muestra 2 elementos `.gg-row` y el texto `main`.
- **Aceptación:** `npm ci && npm test` en verde.

### T09. `useGitHistorial`: error expuesto, tope y paginación que no se rompe

- **Cierra:** H03, H05 (lado front) y H04 (estado). **Depende de:** D4 = A. **Modelo:** sonnet.
- **Archivos:** `src/composables/useGitHistorial.js`, `test/useGitHistorial.test.js`.
- **Cambios:** reemplazar la función por la siguiente (probada). Se conserva todo lo que devolvía y se agregan `error`, `head`, `hayMas` y `limiteAlcanzado`, y la opción `maxCommits`.

```js
import { computed, ref, shallowRef } from 'vue'

// Estado y paginación del historial. `cargar` es la función del consumidor.
export function useGitHistorial(cargar, { pageSize = 200, maxCommits = 5000, onDatos } = {}) {
  const loading = ref(false)
  const error = shallowRef(null)
  const isGitRepo = ref(false)
  const rootPath = ref('')
  const commits = shallowRef([])
  const branches = shallowRef([])
  const remotes = shallowRef([])
  const tags = shallowRef([])
  const head = shallowRef(null)
  const total = ref(0)
  const hayMas = computed(() => commits.value.length < total.value && commits.value.length < maxCommits)
  const limiteAlcanzado = computed(() => commits.value.length < total.value && commits.value.length >= maxCommits)
  // Cantidad de la última carga correcta: un "Cargar más" fallido no la cambia.
  let cargados = Math.min(pageSize, maxCommits)
  // Descarta respuestas de pedidos anteriores que lleguen tarde.
  let pedido = 0

  async function pedir(maxCount) {
    const actual = ++pedido
    loading.value = true
    try {
      const datos = await cargar({ maxCount })
      if (actual !== pedido) return
      if (typeof datos?.isRepo !== 'boolean') throw new Error('cargar() debe devolver isRepo (true o false)')
      error.value = null
      isGitRepo.value = datos.isRepo
      if (!datos.isRepo) {
        commits.value = []
        branches.value = []
        remotes.value = []
        tags.value = []
        head.value = null
        total.value = 0
        return
      }
      cargados = maxCount
      rootPath.value = datos.rootPath
      commits.value = datos.commits
      branches.value = datos.branches
      remotes.value = datos.remotes
      tags.value = datos.tags
      head.value = datos.head
      total.value = datos.total
      if (onDatos) onDatos(datos)
    } catch (err) {
      console.error('[git-graph] Error al obtener datos del repositorio:', err)
      // Se conservan los datos ya cargados, si los hay.
      if (actual === pedido) error.value = err
    } finally {
      if (actual === pedido) loading.value = false
    }
  }

  const refresh = () => pedir(cargados)
  function loadMore() {
    const siguiente = Math.min(cargados + pageSize, maxCommits)
    return siguiente === cargados ? Promise.resolve() : pedir(siguiente)
  }

  return {
    loading, error, isGitRepo, rootPath, commits, branches, remotes, tags, head, total,
    hayMas, limiteAlcanzado, refresh, loadMore,
  }
}
```

- **Tests:** `pageSize` 2400 y total 9000 con un `cargar` que lanza por encima de 5000: los pedidos son 2400, 4800 (falla), 2400 al refrescar, 4800, 5000; otro `loadMore()` no pide nada y `refresh()` pide 5000; quedan `hayMas` en `false`, `limiteAlcanzado` en `true` y `error` en `null`. Un fallo conserva `commits` y llena `error`; un éxito lo limpia. `cargar` sin `isRepo` → `error` con "isRepo". Una respuesta vieja que llega tarde no pisa a la nueva ni cambia `error`. `isRepo: false` vacía los datos.
- **Aceptación:** tests en verde.

### T10. `GitRepoView`: mostrar errores y el tope de commits

- **Cierra:** H04, H03 (interfaz). **Depende de:** T08, T09. **Modelo:** sonnet.
- **Archivos:** `src/components/GitRepoView.vue`, `test/componente/errores.test.js`.
- **Cambios:**
  1. Props nuevas: `mensajeError` (`'No se pudo cargar el repositorio'`) y `maxCommits` (Number, 5000), que se pasa a `useGitHistorial`.
  2. Bloque nuevo entre la carga inicial y el de "sin repositorio": `v-else-if="error && !commits.length"`, con `mensajeError`, `error.message` y el botón "Reintentar".
  3. Con datos cargados, una franja debajo de la barra, `v-if="error"`, con `role="alert"`, clase `gg-aviso-error` y el texto `{{ mensajeError }}: {{ error.message }}`.
  4. El botón "Cargar más commits" pasa a `v-if="hayMas"`. Con `limiteAlcanzado`, en su lugar: "Se muestran los últimos N commits" (N = `commits.length`).
- **Tests:** fallo inicial → aparece el mensaje de error y **no** "no contiene un repositorio"; reintentar con éxito muestra el grafo; fallo con datos → siguen las filas y aparece `[role=alert]`, que desaparece al refrescar bien; `isRepo: false` → `mensajeSinRepo`; con `maxCommits: 2` y `total: 9`, sin botón y con el aviso.
- **Aceptación:** tests en verde.

### T11. `GitRepoView`: intervalo configurable y respuesta al copiar

- **Cierra:** H19, H20. **Depende de:** T08; mismo archivo que T10, hacerla después. **Modelo:** haiku.
- **Archivos:** `src/components/GitRepoView.vue`, `test/componente/barra.test.js`.
- **Cambios:**
  1. `title` calculado: `Actualizar automáticamente cada ${props.autoRefreshMs / 1000} segundos`.
  2. `watch([autoRefresh, () => props.autoRefreshMs], syncTimer)` en lugar de observar solo `autoRefresh`.
  3. `copyHash` guarda el resultado en un `ref` `estadoCopia` (`''`, `'Copiado'` o `'No se pudo copiar'`) que reemplaza el texto del botón; vuelve a `''` al cambiar `selectedHash`. Mantener el `console.error`.
- **Tests:** con temporizadores simulados, pasar de 1000 a 5000 ms cambia la frecuencia; con `autoRefreshMs: 30000` el título dice 30; con y sin `navigator.clipboard` el botón muestra el texto correspondiente. jsdom informa `document.hidden` en `true` salvo con `pretendToBeVisual`: simularlo en `false`.
- **Aceptación:** tests en verde.

### T12. Colores propios y uso con teclado

- **Cierra:** H13, H21, H22. **Depende de:** T08; después de T11 por `GitRepoView.vue`. **Modelo:** sonnet.
- **Archivos:** `src/components/GitGraph.vue`, `src/components/GitRepoView.vue`, `test/componente/accesibilidad.test.js`.
- **Cambios:**
  1. `GitGraph.vue`: el aviso de historial vacío usa una clase propia `gg-vacio` (`padding: 24px 0; text-align: center; font-size: 13px; color: #8b949e`), sin clases de Bootstrap.
  2. `GitRepoView.vue`: reemplazar `text-muted`, `text-secondary`, `text-light`, `text-info` y `text-success` por clases con estilo `scoped`: `rv-tenue` (`#9ca3af`), `rv-claro` (`#e6edf3`), `rv-hash` (`#79c0ff`) y `rv-ok` (`#3fb950`). Mantener el resto de las clases de Bootstrap.
  3. `.gg-row`: `role="button"`, `tabindex="0"`, `:aria-pressed="n.hash === selectedHash"`, `@keydown.enter` y `@keydown.space.prevent` que emiten `select`; estilo `:focus-visible` con `outline: 2px solid #58a6ff; outline-offset: -2px`.
- **Tests:** sin `text-muted` ni `text-secondary` en el HTML de los cuatro estados (carga, error, sin repositorio, con datos); Enter y espacio emiten `select` con el hash.
- **Aceptación:** tests en verde; contraste de los textos de 4,5:1 o más sobre `#1a1a2e`, `#16213e` y `#0d1117`.

### T13. Mostrar HEAD separado y la fecha completa

- **Cierra:** H17 y H18 (lado front). **Depende de:** T09, T12 (mismos archivos), forma de datos de T05, D5 = A. **Modelo:** haiku.
- **Archivos:** `src/components/GitRepoView.vue`, `src/components/GitGraph.vue`, `test/componente/head.test.js`.
- **Cambios:**
  1. `currentBranch`: la rama con `isCurrent`; si no hay y `head` existe, `head.branch`; si `head.detached`, `HEAD separado (<7 primeros caracteres de head.hash>)`; si no, `null` (se ve "—"). Con un back 0.1.0 `head` es `undefined`: no debe fallar.
  2. La celda de fecha y el detalle suman `:title="n.dateIso"` (`undefined` no genera atributo).
- **Tests:** los cuatro casos de `currentBranch` y los datos sin `head` ni `dateIso`.
- **Aceptación:** tests en verde.

### T14. `computeLayout` más rápido con el mismo resultado

- **Cierra:** H23. **Depende de:** nada. **Modelo:** sonnet.
- **Archivos:** `src/layout.js`, `test/layout-rendimiento.test.js`.
- **Cambios (probados contra la versión actual):** un mismo hash nunca espera en dos carriles, así que basta un `Map`.
  1. `const carrilDe = new Map()` (hash esperado → carril) junto a `slots`.
  2. `incoming`: `if (carrilDe.has(c.hash)) incoming.push(carrilDe.get(c.hash))`. Después de liberar los carriles, `carrilDe.delete(c.hash)`.
  3. Cada carril guarda `{ color, paso: { lane, color } }`, y `through` reúne esos `paso` con un `for`, sin crear objetos por fila. Son compartidos entre filas: no deben modificarse.
  4. Padres: `const existing = carrilDe.get(p)` y comparar con `undefined`; al ocupar un carril, `carrilDe.set(p, target)`.
  5. `maxLane = Math.max(maxLane, slots.length - 1, lane)`.
- **Tests:** copiar la versión actual dentro del test como referencia y comparar con `assert.deepEqual` 2000 historiales pseudoaleatorios con semilla fija (hasta 30 commits, hasta 3 padres, siempre posteriores en la lista). Comprobar además la continuidad: los carriles de salida de cada fila (`through` + `outEdges`) son los de entrada de la siguiente (`through` + `inEdges`). Un caso octopus de 4 padres y uno con dos raíces.
- **Aceptación:** tests en verde, sin afirmaciones de tiempo en el test.

### T15. Demo con Bootstrap y el contrato real

- **Cierra:** H24, H05 (demo). **Depende de:** T07, T08, T09. **Modelo:** haiku.
- **Archivos:** `src/demo/main.js`, `src/demo/App.vue`, `vite.config.js` (solo la opción `exponerRaiz`).
- **Cambios:** importar `bootstrap/dist/css/bootstrap.min.css` en `main.js`. En `App.vue`, `cargar` termina en `return datos`, sin `isRepo` ni `rootPath` inventados. En `vite.config.js`, `createGitGraphRouter({ resolverDirectorio: async () => __dirname, exponerRaiz: true })`.
- **Verificación:** `npm run build` y comprobar que `dist/*.css` no contiene Bootstrap (debe pesar unos pocos kB). Si el puerto 5175 está libre, `npm run dev` y revisar que se vean la barra con estilo y el grafo; cerrar solo el proceso propio por su PID. Si está ocupado, informar y no tocarlo.
- **Aceptación:** la demo muestra este repositorio sin adaptar la respuesta.

## 5. Tareas finales

Todas en serie, a cargo del coordinador o de un único agente.

### Z1. Versiones

- **Depende de:** todas las T hechas y D6. **Modelo:** haiku.
- `npm version 0.2.0 --no-git-tag-version` en BK y en FR (actualiza también el lock). Luego `npm ci && npm test` en ambos y `npm run build` en FR.

### Z2. Documentación

- **Cierra:** H26 (monorepo). **Depende de:** Z1. **Modelo:** sonnet.
- `BK/README.md`: respuesta completa con `isRepo`, `rootPath`, `head`, `dateIso` y `code`; tabla de códigos de error; `exponerRaiz`, `timeoutMs`; referencias recorridas (D3); comportamiento de `raizRepositorio`; Git 2.16 como mínimo estimado por `--decorate-refs` (confirmar en la documentación de Git antes de escribirlo).
- `FR/README.md`: un `cargar` completo que use la respuesta del router (`if (!datos.success) throw new Error(datos.error); return datos`); props `mensajeError` y `maxCommits`; lo que devuelve `useGitHistorial`, incluido `error`; teclado.
- `PAQUETES.md` y `AGENTS.md`: versión 0.2.0 y fecha, sin decir "publicado" hasta Z4.
- `PROYECTOS_PAQUETES_GREENBORN.md` (ignorado por Git): agregar a mano los dos paquetes y las dos filas de CO (`backend` y `frontend`, `Local (file:)`). No regenerarlo con el script sin revisar: el documento tiene ampliaciones que el script podría no producir.
- `.github/workflows/publish-express-greenborn-git-graph.yml`, paso final: cambiar el nombre a "Publicar".

### Z3. Commit

- **Depende de:** Z2 y pedido explícito del usuario. Incluir solo las carpetas de los dos paquetes, el workflow y las líneas propias de los documentos: `AGENTS.md` y `PAQUETES.md` ya tenían cambios ajenos sin comitear.

### Z4. Primera publicación en npm

- **Depende de:** Z3, D6 y autorización del usuario. La hace el usuario o se hace con él.
- Como los paquetes no existen en npm, la primera versión es manual, con un token granular de `@greenborn` que no se guarda en el repositorio ni en `~/.npmrc`: `npm ci && npm test && npm publish --access public`, primero en BK y después en FR (`prepublishOnly` hace el build).
- Después: configurar en npmjs.com el trusted publisher de cada uno (owner `Greenborn`, repo `opencode_dev`, workflow `publish-express-greenborn-git-graph.yml` o `publish-vue-greenborn-git-graph.yml`). No subir el tag `-v0.2.0`: el workflow intentaría publicar una versión existente. Desde la siguiente, `./publicar.sh`.
- Verificar con `npm view <paquete> version`; regenerar `docs/PUBLICACION.md` con `node scripts/publicaciones.mjs doc`; quitar "Sin publicar" de `PAQUETES.md` y `AGENTS.md`.

### Z5. Consumidor `test_desarrollo_agentes`

- **Depende de:** Z1 y D7: **preguntar al usuario antes de empezar**. **Modelo:** sonnet.
- Instalar: `npm install --install-links ../opencode_dev/greenborn_1/express-greenborn-git-graph` en `backend/` y `npm install --install-links ../opencode_dev/greenborn_1/vue-greenborn-git-graph` en `frontend/` (con el build de FR hecho). Con la opción C de D7, `^0.2.0` después de Z4.
- `backend/src/routes/command.routes.js`: C1, `session.cwd.trim()` en `directorioDeSesion`, con 404 si queda vacío.
- `frontend/src/modules/repositorio/components/RepositorioTab.vue`: quitar el pedido a `git-verify`, usar `git-log-structured` y devolver `{ ...datos, sessionId }` (resuelve C2). Si se quiere conservar la ruta en el tooltip, pasar `exponerRaiz: true` en el back. C3: con HEAD separado, guardar `'HEAD'`, igual que `stores/git.js`. No eliminar el endpoint `git-verify`: lo usa `stores/git.js`.
- `docs/ENDPOINTS.md`: campos nuevos, códigos y `execFile`. El archivo ya tenía cambios ajenos sin comitear: editar solo esa sección.
- Verificar con `npm run build` en `frontend/`. El reinicio del backend requiere autorización aparte.

## 6. Orden y paralelismo

| Carril | Tareas, en orden | Archivos |
|---|---|---|
| A: back | T01 → T02 → T03 → T04 → T05 → T06 → T07 | `BK/src/*` |
| B: front, componentes | T08 → T10 → T11 → T12 → T13 | `FR/package.json`, `FR/src/components/*` |
| C: front, composable | T09 | `FR/src/composables/*` |
| D: front, carriles | T14 | `FR/src/layout.js` |
| Cierre | T15 → Z1 → Z2 → Z3 → Z4 / Z5 | demo, versiones, documentos |

- A, B, C y D pueden empezar a la vez. Dentro de A y de B, un agente por vez: comparten archivos.
- T10 espera a T09. T13 solo necesita la forma de datos de T05 (usa datos simulados), no su código. T15 espera a T07, T08 y T09.
- Si D3 se demora, T04 puede ir antes que T03. Si D5 se demora, T05 y T13 se hacen sin `dateIso`.
- Si solo se hace lo urgente: T01, T02, T08, T09 y T10 cierran las cuatro altas.

## 7. Estado de avance

Valores: pendiente, en curso, hecha, bloqueada.

| Tarea | Estado | Fecha | Notas |
|---|---|---|---|
| D1 a D7 | pendiente | | Esperan al usuario |
| T01 | pendiente | | |
| T02 | pendiente | | |
| T03 | pendiente | | |
| T04 | pendiente | | |
| T05 | pendiente | | |
| T06 | pendiente | | |
| T07 | pendiente | | |
| T08 | pendiente | | |
| T09 | pendiente | | |
| T10 | pendiente | | |
| T11 | pendiente | | |
| T12 | pendiente | | |
| T13 | pendiente | | |
| T14 | pendiente | | |
| T15 | pendiente | | |
| Z1 | pendiente | | |
| Z2 | pendiente | | |
| Z3 | pendiente | | |
| Z4 | pendiente | | |
| Z5 | pendiente | | |

Para retomar: leer las secciones 0 y 2, buscar la primera tarea pendiente de cada carril en la sección 6 y correr `npm test` en ambos paquetes para comprobar el punto de partida.
