# Plan de correcciones: `@greenborn/vue-greenborn-bar-chart`

Revisión del 2026-12-26 sobre la versión 0.1.0 (no publicada en npm: `npm view` devuelve E404). Sin consumidores: `PROYECTOS_PAQUETES_GREENBORN.md` indica 0 y no se encontraron importaciones en `/media/debian/Datos_EX4/Trabajo/Greenborn`.

## Contexto común (leer antes de cualquier punto)

- Raíz del monorepo (`$RAIZ`): `/media/debian/Datos_EX4/Trabajo/Greenborn/test_desarrollo_agentes/opencode_dev/greenborn_1`. Paquete (`$PKG`): `$RAIZ/vue-greenborn-bar-chart`.
- Archivos principales: `$PKG/src/components/GbBarChart.vue` (333 líneas, toda la lógica), `$PKG/src/index.js`, `$PKG/src/demo/App.vue`, `$PKG/README.md`, `$PKG/package.json`. Paquete hermano: `$RAIZ/vue-greenborn-line-chart`.
- Reglas: JavaScript puro (sin TypeScript); ningún `catch` sin registrar el error; sin fallbacks silenciosos con `||` para parámetros; sin dependencias de terceros nuevas; la demo usa el puerto 5175.
- No publicar, no hacer commits, no matar procesos ni reiniciar servicios sin autorización del usuario.
- Los números de línea corresponden a la versión 0.1.0 original. Después de B-01 la lógica citada cambia de archivo: buscar por nombre de función.
- Los puntos que corren en paralelo no deben ejecutar `npm run build` sobre `$PKG/dist` (es compartido): compilar en una carpeta temporal con `npx vite build --outDir "$(mktemp -d)"`.
- El `README.md` del paquete solo lo edita B-10. Cada punto anterior debe informar en su respuesta qué comportamiento cambió, para que B-10 lo documente.

## Resumen

| ID | Severidad | Título | Estado de la evidencia | Depende de | Archivos que toca |
|---|---|---|---|---|---|
| B-01 | Media | Infraestructura de tests y separación de la lógica pura | Confirmado (no hay tests) | — | `src/utils/*`, `test/*`, `GbBarChart.vue`, `package.json` |
| B-02 | Alta | Límites `yMin`/`yMax` inválidos y series grandes | Confirmado | B-01 | `src/utils/escala.js`, `test/escala.test.js` |
| B-03 | Alta | Etiquetas del eje Y repetidas o en cero; `yDecimales` inválido | Confirmado | B-01 | `src/utils/formato.js`, `test/formato.test.js` |
| B-04 | Media | Datos `null` rompen el render; datos no numéricos se ignoran sin aviso | Confirmado | B-01 | `src/utils/datos.js`, `test/datos.test.js` |
| B-05 | Media | El cursor de mano no reacciona a los listeners | Confirmado | B-04 | `GbBarChart.vue`, `test/cursor.test.js` |
| B-06 | Baja | `alto`, `radio` y `maxBarra` inválidos generan SVG inválido | Confirmado | B-05 | `GbBarChart.vue`, `test/dimensiones.test.js` |
| B-07 | Media | Etiquetas largas se salen o se pisan | Por cálculo (sin verificar en navegador) | B-06 | `GbBarChart.vue`, `test/etiquetas.test.js` |
| B-08 | Media | Barras sin acceso por teclado ni lector de pantalla | Confirmado en el código | B-07 | `GbBarChart.vue`, `test/accesibilidad.test.js` |
| B-09 | Baja | Texto ilegible en pantallas angostas (opcional, requiere decisión) | Por cálculo | B-08 y pregunta P4 | `GbBarChart.vue`, `test/redimension.test.js` |
| B-10 | Media | README inexacto e incompleto | Confirmado | B-02 a B-09 | `README.md` |
| B-11 | Baja | La demo no cubre props ni casos borde | Confirmado | B-02 a B-09 | `src/demo/App.vue` |
| B-12 | Media | Falta `publicar.sh`, workflow y `repository.directory` | Confirmado | B-01 | `package.json`, `publicar.sh`, `.github/workflows/` |
| B-13 | Media | Versión, documentación del monorepo y publicación | Confirmado | Todos | `package.json`, `package-lock.json`, `PAQUETES.md`, `docs/PUBLICACION.md`, `PROYECTOS_PAQUETES_GREENBORN.md`, `AGENTS.md` |

Totales: 2 de severidad alta, 8 media y 3 baja.

## Orden de ejecución

| Tanda | Puntos | Nota |
|---|---|---|
| 1 | B-01 | Habilita el trabajo en paralelo |
| 2 | B-02, B-03, B-04, B-12 | En paralelo, sin archivos compartidos |
| 3 | B-05 | A partir de aquí, en serie: comparten `GbBarChart.vue` |
| 4 | B-06 | |
| 5 | B-07 | |
| 6 | B-08 | |
| 7 | B-09 | Solo si el usuario lo aprueba |
| 8 | B-10, B-11 | En paralelo |
| 9 | B-13 | Requiere al usuario |

## Preguntas abiertas (decide el usuario)

- **P1.** Ante límites inválidos (`yMin >= yMax`, `NaN`, `Infinity`): ¿avisar con `console.warn` e ignorar el límite (recomendado), o mostrar un estado de error?
- **P2.** ¿Los valores que llegan como texto (`"10"`, habitual con decimales de una base de datos) se rechazan con aviso (recomendado) o se convierten a número?
- **P3.** ¿Se quiere acceso por teclado (B-08)? Cambia la semántica del SVG, que hoy es `role="img"`.
- **P4.** ¿Se quiere que el texto mantenga su tamaño en móviles (B-09)? Cambia la forma de dibujar: el ancho dejaría de ser fijo en 800 y `alto` pasaría a tener otro significado práctico.
- **P5.** Divergencias con `vue-greenborn-line-chart`: `ySufijo` por defecto `''` (barras) contra `'%'` (líneas); leyenda solo con más de una serie (barras) contra siempre (líneas); `textoVacio` y `leyenda` solo existen en barras. Recomendado: no cambiar barras. ¿Se abre una tarea aparte para líneas? Cambiar `ySufijo` allí sería incompatible.
- **P6.** ¿Están disponibles los tokens de npm para la primera publicación? Hay una decisión previa (2026-12-12) de no publicar hasta tenerlos y referenciar con `file:`.

---

## B-01. Infraestructura de tests y separación de la lógica pura

- **Severidad:** Media. **Dependencias:** ninguna.
- **Archivos:** `src/components/GbBarChart.vue` (líneas 150-215 y 222-265); nuevos `src/utils/escala.js`, `src/utils/formato.js`, `src/utils/datos.js`, `test/`; `package.json` (línea 23-28).
- **Problema:** el paquete no tiene tests ni script `test`, y toda la lógica está en el componente, lo que obliga a que cada corrección toque el mismo archivo.
- **Comportamiento esperado:** refactor sin cambios de comportamiento (tampoco se corrigen errores aquí).
- **Pasos:**
  1. `escala.js`: mover `pasoBonito`, el cálculo de `rango` (como `calcularEscala({ valores, yMin, yMax })`) y el de los ticks (`calcularTicks({ min, max, paso })`).
  2. `formato.js`: mover `fmt` como `formatearValor(valor, { formato, ySufijo, yDecimales, paso })` (`paso` se pasa aunque todavía no se use).
  3. `datos.js`: mover `esNumero` y crear `normalizarSeries(series)` y `normalizarLabels(labels)`, por ahora de identidad. El componente debe leer series y etiquetas **siempre** a través de `computed` que las usen.
  4. Agregar `"test": "node --test test/*.test.js"` (misma convención que `vue-greenborn-imagenes`). Sin dependencias nuevas.
  5. Crear `test/ayuda.js`: compila el paquete con la API `build` de Vite en una carpeta temporal y devuelve el componente, para renderizar con `renderToString` de `vue/server-renderer`. La salida temporal debe poder resolver `vue` (por ejemplo, escribirla dentro de `$PKG/node_modules/.cache/<aleatorio>`, una distinta por proceso porque `node --test` corre archivos en paralelo).
  6. Un test base por módulo y uno de renderizado.
- **Criterios de aceptación:** `npm test` pasa; `npx vite build` pasa; el HTML renderizado para las series de `src/demo/App.vue` es igual antes y después (salvo el hash de `data-v-`).
- **Verificación:** capturar el HTML SSR antes del cambio y compararlo después.

## B-02. Límites `yMin`/`yMax` inválidos y series grandes

- **Severidad:** Alta. **Dependencias:** B-01. Aplicar la respuesta a P1.
- **Archivos:** `src/utils/escala.js` (originalmente `GbBarChart.vue` líneas 170-197 y 208-213), `test/escala.test.js`.
- **Problema (confirmado con SSR):**
  - `values:[5,10]`, `yMax:-5` produce un eje de 0 a 1 y barras a altura completa: datos falsos, sin ningún aviso (línea 181: `max = min + 1`).
  - `yMin:100` con `values:[5]`, o `yMin:10, yMax:0`: eje inventado (100 a 101 o 10 a 11) y barra de altura 0.
  - `yMax: Infinity` produce atributos `NaN` en los `<rect>`. `yMax: NaN` se ignora sin aviso.
  - Valores `1e308` y `-1e308` producen `NaN`.
  - Una serie de 200.000 valores lanza `Maximum call stack size exceeded` por `Math.min(0, ...todos)` (líneas 176-177).
- **Comportamiento esperado:** nunca hay `NaN` en el SVG; un límite no finito o que contradice los datos o al otro límite se informa con `console.warn` (indicando prop y valor) y se calcula automáticamente; una serie grande no lanza.
- **Pasos:**
  1. Tratar como automático todo límite que no sea `null` ni un número finito, avisando si no es `null` ni `undefined`.
  2. Si tras calcular el automático queda `max <= min`, avisar y recalcular ignorando los límites que causan el conflicto.
  3. Reemplazar el *spread* por un recorrido (`for` o `reduce`).
  4. Protegerse del desbordamiento de `max - min` (si no es finito, avisar y usar una escala válida).
  5. No cambiar el recorte de valores fuera de un rango **válido**: es el comportamiento documentado.
- **Criterios de aceptación:** un test por cada caso de arriba; un caso válido (`yMin:50`, `values:[30,80]`) mantiene la escala 50 a 80.
- **Verificación:** `node --test test/escala.test.js`.

## B-03. Etiquetas del eje Y repetidas o en cero; `yDecimales` inválido

- **Severidad:** Alta. **Dependencias:** B-01.
- **Archivos:** `src/utils/formato.js` (originalmente `GbBarChart.vue` líneas 199-206), `test/formato.test.js`.
- **Problema (confirmado):** `values:[0.01,0.02]` muestra los ticks `0, 0.01, 0.01, 0.01, 0.02`; `values:[0.001]` muestra cinco ticks `0`; `values:[1,2]` con `yDecimales:0` muestra `0, 1, 1, 2, 2` (etiquetas en posiciones equivocadas). `yDecimales:-1` lanza `RangeError: toFixed() digits argument must be between 0 and 100` y el gráfico no se dibuja.
- **Comportamiento esperado:** con formato automático los ticks son siempre distintos y representan su posición; un `yDecimales` que no sea `null` ni un entero entre 0 y 100 se informa con `console.warn` y se ignora.
- **Pasos:**
  1. En modo automático usar como cantidad máxima de decimales el mayor entre 2 y los necesarios para representar `paso` (para los valores de barra, sin perder los pequeños: `0.001` no debe mostrarse como `0`).
  2. Validar `yDecimales`.
  3. Con `yDecimales` explícito los ticks pueden coincidir: decidir en `formato.js` que la etiqueta que no represente exactamente su tick no se muestre (devolver `''` solo para ticks). Si eso requiere distinguir ticks de valores, exponer una función `formatearTick` y cambiar únicamente su llamada en el componente (informarlo, porque B-05 toca ese archivo después).
  4. No alterar la salida cuando se pasa `formato`.
- **Criterios de aceptación:** sin etiquetas repetidas en los cuatro casos; `values:[10,25]` conserva las etiquetas actuales; sin `RangeError`.
- **Verificación:** `node --test test/formato.test.js`.

## B-04. Datos `null` rompen el render; datos no numéricos se ignoran sin aviso

- **Severidad:** Media. **Dependencias:** B-01. Aplicar la respuesta a P2.
- **Archivos:** `src/utils/datos.js` (originalmente `GbBarChart.vue` líneas 144-160, 171 y 226), `test/datos.test.js`.
- **Problema (confirmado):** `series:null` lanza `Cannot read properties of null (reading 'some')`; `labels:null` lanza `... (reading 'length')` (Vue acepta `null` sin aplicar el `default`, algo común antes de que responda una API); `series:[null]` lanza `... (reading 'values')`. `values:['10','20']` muestra "Sin registros para graficar." sin ningún aviso. Además hay fallbacks silenciosos `(serie.values || [])` en las líneas 171 y 226, y un `values` que no sea array no se informa.
- **Comportamiento esperado:** `series`/`labels` en `null` se tratan como array vacío (estado de carga legítimo, sin aviso); una serie que no sea objeto o sin array `values` se informa con `console.warn` y no rompe las demás; los valores que no sean número, `null` ni `undefined` se informan una vez por serie (no uno por valor). `null` y `NaN` siguen sin dibujar barra, sin aviso.
- **Pasos:** implementar lo anterior en `normalizarSeries`/`normalizarLabels`, devolviendo siempre `values` como array, y eliminar los `|| []` que hayan quedado en `datos.js`. No editar `escala.js` (es de B-02) ni el componente: si queda alguno en el componente, informarlo para B-05. No mutar la prop original y conservar el resto de las propiedades de cada serie. Atención: el payload de `click` entrega `serie`; debe seguir siendo el objeto original del consumidor.
- **Criterios de aceptación:** ningún caso de arriba lanza; el aviso aparece una vez; los datos válidos se dibujan igual.
- **Verificación:** `node --test test/datos.test.js`.

## B-05. El cursor de mano no reacciona a los listeners

- **Severidad:** Media. **Dependencias:** B-04.
- **Archivos:** `src/components/GbBarChart.vue` (líneas 95, 136-142 y 60), `test/cursor.test.js`.
- **Problema (confirmado con un renderizador en memoria):** `interactivo` es un `computed` que lee `getCurrentInstance()?.vnode.props`, que no es reactivo y además no está pensado para usarse dentro de un `computed`. Si el padre agrega el listener después del montaje (`v-on="activo ? { click: fn } : {}"`), la clase `--interactiva` no aparece nunca (ni desaparece al quitarlo). Con `@click.once` (`onClickOnce`) tampoco aparece.
- **Comportamiento esperado:** el cursor refleja los listeners actuales, incluidos los modificadores `once`, como promete el README.
- **Pasos:** tomar `const instancia = getCurrentInstance()` en `setup` y evaluar con una función llamada desde la plantilla (se reevalúa en cada render), revisando `onClick`, `onDblclick`, `onClickOnce`, `onDblclickOnce`. Quitar el `|| {}` con una comprobación explícita.
- **Criterios de aceptación:** tests para listener agregado y quitado dinámicamente, y para `once`.
- **Verificación:** usar `createRenderer` de `vue` con nodos falsos en memoria (no requiere DOM ni dependencias).

## B-06. `alto`, `radio` y `maxBarra` inválidos generan SVG inválido

- **Severidad:** Baja. **Dependencias:** B-05.
- **Archivos:** `src/components/GbBarChart.vue` (líneas 123-127, 208-212, 222-231), `test/dimensiones.test.js`.
- **Problema (confirmado):** `radio:-3, maxBarra:-5` produce `width="-5"` y `rx="-3"`. `alto:40` es menor que los márgenes (`PAD_SUP + PAD_INF = 50`): el área de dibujo queda negativa y el eje se invierte, con barra de alto 10 dibujada desde y=8.
- **Comportamiento esperado:** valores fuera de rango (no finitos, `radio < 0`, `maxBarra <= 0`, `alto <= 50`) se informan con `console.warn` y se usa el valor por defecto de la prop. `radio: 0` es válido.
- **Pasos:** validar en `computed` propios y usarlos en lugar de las props directas, sin `||`.
- **Criterios de aceptación:** ningún atributo negativo ni `NaN`; los valores válidos no cambian la salida.
- **Verificación:** SSR con los casos anteriores.

## B-07. Etiquetas largas se salen o se pisan

- **Severidad:** Media. **Dependencias:** B-06. **Evidencia:** calculada a partir de las constantes; confirmar en navegador antes de corregir.
- **Archivos:** `src/components/GbBarChart.vue` (líneas 98, 66-74, 240-249), `test/etiquetas.test.js`.
- **Problema:** (a) `PAD_IZQ = 46` deja 38 unidades para las etiquetas Y; `1000000` o `1500000 USD` a 11px las superan y se salen del SVG (`overflow: visible` las dibuja encima del contenido vecino o quedan recortadas por un padre). (b) Con `mostrarValores` y 30 días, cada barra mide unas 17 unidades y un valor de 4 cifras unas 25: los textos se pisan. (c) `MAX_MARCAS_X = 12` no considera el largo: 12 etiquetas `2026-01-15` ocupan casi toda la banda de 61 unidades, y etiquetas más largas se pisan.
- **Comportamiento esperado:** ningún texto se superpone ni sale del área con datos realistas.
- **Pasos:** calcular el margen izquierdo según el largo de la etiqueta Y más larga (estimación por cantidad de caracteres, mínimo 46); calcular el salto del eje X según el largo de las etiquetas; ocultar o saltear los valores que no quepan (el tooltip sigue disponible).
- **Criterios de aceptación:** tests sobre las posiciones y la cantidad de textos en los tres casos; las series de la demo se ven igual.
- **Verificación:** demo en el puerto 5175 (si el puerto está ocupado, no matar el proceso: avisar) y capturas.

## B-08. Barras sin acceso por teclado ni lector de pantalla

- **Severidad:** Media. **Dependencias:** B-07 y P3.
- **Archivos:** `src/components/GbBarChart.vue` (líneas 17-65, 251-271), `test/accesibilidad.test.js`.
- **Problema:** el SVG tiene `role="img"` (línea 21), que oculta sus hijos, incluidos los `<title>`; las barras solo responden a `click`/`dblclick` del mouse, sin foco ni teclado. El tooltip nativo tampoco aparece en pantallas táctiles (limitación a documentar).
- **Comportamiento esperado:** si hay listeners, cada barra es enfocable (`tabindex="0"`, `role="button"`, `aria-label` con el texto del tooltip), `Enter`/espacio emiten `click`, el foco es visible y el SVG usa `role="group"`. Sin listeners se mantiene `role="img"`.
- **Pasos:** implementar lo anterior reutilizando la detección de listeners de B-05; `event` en el payload será el `KeyboardEvent`.
- **Criterios de aceptación:** tests de atributos y de emisión por teclado; comportamiento de mouse sin cambios.
- **Verificación:** tests y recorrido con Tab en la demo.

## B-09. Texto ilegible en pantallas angostas (opcional)

- **Severidad:** Baja. **Dependencias:** B-08 y aprobación en P4. Si no se aprueba, B-10 lo documenta como límite.
- **Archivos:** `src/components/GbBarChart.vue` (líneas 19-23, 97, 226-238), `test/redimension.test.js`.
- **Problema:** el `viewBox` de 800 escala todo: en un contenedor de 360px el texto de 11px se ve de unos 5px. `vue-greenborn-line-chart` hace lo mismo.
- **Comportamiento esperado:** texto a tamaño constante y marcas adaptadas al ancho real.
- **Pasos:** medir el contenedor con `ResizeObserver` en `onMounted`, desconectarlo en `onBeforeUnmount`, conservar 800 como valor inicial (SSR) y ajustar la cantidad de marcas X.
- **Criterios de aceptación:** sin errores en SSR; el observador se desconecta al desmontar; legible a 360px.
- **Verificación:** tests con un `ResizeObserver` simulado y demo redimensionada.

## B-10. README inexacto e incompleto

- **Severidad:** Media. **Dependencias:** B-02 a B-09.
- **Archivos:** `$PKG/README.md` (líneas 9-11 y 49-112 del archivo actual).
- **Problema (confirmado):**
  - Dice que `style.css` "hoy no agrega reglas propias". Es falso: `dist/vue-greenborn-bar-chart.css` (1195 bytes) contiene **todos** los estilos y el JS compilado no lo importa. Sin esa importación el gráfico queda sin grilla, línea base ni leyenda formateada.
  - Presenta las props como iguales a las de líneas sin aclarar las diferencias (ver P5).
  - No documenta: exportación por defecto, qué pasa con valores fuera de `yMin`/`yMax` (se recortan; bajo `yMin` la barra queda con alto 0 y no se puede señalar), tooltips no disponibles en pantallas táctiles, ni que el texto escala con el ancho.
- **Comportamiento esperado:** README fiel al código final.
- **Pasos:** corregir los puntos anteriores y documentar los cambios de B-02 a B-09 (avisos por consola, validaciones, teclado). No modificar el README de líneas (tiene la misma frase falsa sobre `style.css`: informarlo al usuario).
- **Criterios de aceptación:** cada prop, evento y default coincide con `defineProps`/`defineEmits`; el ejemplo de instalación funciona.
- **Verificación:** comparar tabla contra código.

## B-11. La demo no cubre props ni casos borde

- **Severidad:** Baja. **Dependencias:** B-02 a B-09.
- **Archivos:** `$PKG/src/demo/App.vue`.
- **Problema:** no muestra `formato`, `leyenda`, `yMin`/`yMax`, `textoVacio`, `maxBarra`, `radio`, más de 12 etiquetas ni valores `null`.
- **Comportamiento esperado:** un ejemplo visible de cada prop y de los casos borde principales, en el puerto 5175.
- **Pasos:** agregar los ejemplos sin dependencias.
- **Criterios de aceptación:** la demo compila y no muestra errores en consola.
- **Verificación:** `npm run dev`; detener solo el proceso propio, por su PID o tarea, sin patrones por nombre.

## B-12. Falta `publicar.sh`, workflow y `repository.directory`

- **Severidad:** Media. **Dependencias:** B-01 (comparten `package.json`).
- **Archivos:** `$PKG/package.json` (líneas 48-51), nuevo `$PKG/publicar.sh`, nuevo `$RAIZ/.github/workflows/publish-vue-greenborn-bar-chart.yml`.
- **Problema (confirmado):** no existen el script ni el workflow, así que no se puede publicar por el flujo obligatorio; `repository` no tiene `directory` (otros paquetes, como `vue-greenborn-imagenes`, sí).
- **Comportamiento esperado:** `node scripts/publicaciones.mjs prefijo vue-greenborn-bar-chart` devuelve `vue-greenborn-bar-chart-v`.
- **Pasos:**
  1. Agregar `"directory": "vue-greenborn-bar-chart"`.
  2. Copiar `vue-greenborn-imagenes/publicar.sh` conservando el permiso de ejecución.
  3. Crear el workflow a partir de `publish-vue-greenborn-imagenes.yml`, cambiando nombre, patrón `'vue-greenborn-bar-chart-v*'`, `working-directory` y prefijo en la verificación del tag. Sin tokens. Mantener el paso `npm test`.
  4. Comprobar que `npm ci --dry-run` acepta el lockfile.
- **Criterios de aceptación:** el comando del prefijo funciona; `npm pack --dry-run --ignore-scripts` sigue incluyendo solo `dist`, `LICENSE`, `README.md` y `package.json`.
- **Verificación:** los comandos anteriores. No crear tags ni ejecutar `./publicar.sh` sin `--dry-run`.

## B-13. Versión, documentación del monorepo y publicación

- **Severidad:** Media. **Dependencias:** todos los anteriores.
- **Archivos:** `$PKG/package.json`, `$PKG/package-lock.json`, `$RAIZ/PAQUETES.md` (fila de la línea 52), `$RAIZ/docs/PUBLICACION.md`, `$RAIZ/PROYECTOS_PAQUETES_GREENBORN.md` (línea 49, ignorado por git), `$RAIZ/AGENTS.md`.
- **Problema (confirmado):** la fila de `PAQUETES.md` no indica que el paquete está sin publicar en npm, a diferencia de otras filas en la misma situación. `AGENTS.md` no tiene entrada propia en "Paquetes internos y proyectos consumidores".
- **Comportamiento esperado:** versión nueva y documentación coherente.
- **Pasos:**
  1. Subir a 0.2.0 en `package.json` y `package-lock.json`.
  2. Ejecutar `npm test` y `npm run build`.
  3. Actualizar la fila de `PAQUETES.md` (versión, estado en npm y límites finales), la de `PROYECTOS_PAQUETES_GREENBORN.md` y agregar la entrada en `AGENTS.md`.
  4. Regenerar `docs/PUBLICACION.md` con `node scripts/publicaciones.mjs doc` (no editar a mano; consulta npm).
  5. **Antes de actualizar cualquier consumidor, consultar `PROYECTOS_PAQUETES_GREENBORN.md` y preguntar al usuario.** Hoy no hay consumidores.
  6. **Publicación:** preguntar primero (P6). El paquete no existe en npm, así que solo la primera publicación puede ser manual, con un token temporal de la organización `@greenborn` que no se guarda en el repo ni en `~/.npmrc`. Después, configurar el *trusted publisher* en npmjs.com (owner `Greenborn`, repo `opencode_dev`, archivo `publish-vue-greenborn-bar-chart.yml`). Desde la segunda versión, publicar solo por workflow con el tag `vue-greenborn-bar-chart-v<versión>` (`./publicar.sh --dry-run` y luego `./publicar.sh`). Sin tokens disponibles, dejar la versión sin publicar e informarlo.
- **Criterios de aceptación:** versiones coincidentes en todos los documentos; commits, tags y publicación solo con autorización del usuario.
- **Verificación:** `grep -rn "vue-greenborn-bar-chart" $RAIZ/*.md $RAIZ/docs` y comparar versiones.

---

## Revisado sin hallazgos

- `exports`, `main`, `module` y `style` apuntan a archivos que la compilación genera; `files` y `peerDependencies` son coherentes; la compilación del código actual coincide en JS con el `dist` existente.
- No hay listeners globales, temporizadores ni observadores sin limpiar; no hay bloques `catch`.
- Reactividad de datos correcta (un `push` sobre `values` redibuja).
- Series vacías, todo ceros y solo negativos se manejan sin errores.
- Los emits y su payload coinciden con el README.
