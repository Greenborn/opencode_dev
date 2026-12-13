# Plan: `@greenborn/vue-greenborn-svg-editor`

Editor gráfico vectorial para Vue 3 (SVG, con importación y exportación de PNG) que toma como referencia funcional a Inkscape 1.4.

- Creado: 2026-12-12. Estado: **plan, sin código**.
- Es un **documento vivo**: cada agente lo actualiza al cerrar su tarea (sección 11).
- Carpeta del paquete: `vue-greenborn-svg-editor/`. El nombre está libre en npm (verificado 2026-12-12).

## Índice

1. Alcance
2. Decisiones
3. Verificaciones ya hechas
4. Arquitectura y estructura de carpetas
5. Contratos entre módulos
6. API pública
7. Reglas para todos los agentes
8. Estrategia de tests
9. Fases y tareas
10. Matriz de paridad con Inkscape
11. Seguimiento: estado, hallazgos y cambios del plan
12. Riesgos
13. Preguntas abiertas para el usuario
14. Plantilla de encargo para un agente

---

## 1. Alcance

**Objetivo.** Que un usuario de Inkscape pueda hacer en el navegador su trabajo habitual, y que un archivo pase de Inkscape al editor y vuelva sin perder información.

**Qué significa "SVG + PNG".** Lo mismo que en Inkscape: el documento es SVG. Un PNG se puede importar (incrustado), recortar, enmascarar, filtrar, vectorizar y exportar. **No** incluye pintar píxeles con pincel: Inkscape tampoco lo hace. Ver pregunta P1.

**Paridad realista.** Inkscape tiene más de 20 años de desarrollo. La paridad total no es alcanzable en un navegador: la sección 10 clasifica cada función como completa, parcial o excluida, con el motivo. Lo que no se pueda editar **se conserva** en el archivo.

**Excluido en todas las versiones:**

| Función | Motivo |
|---|---|
| Extensiones Python de Inkscape | No corren en el navegador. Se reemplazan por una API de extensiones en JS (T6.5) |
| Importar AI, CDR, EPS/PS, WMF | Dependen de Ghostscript y otros programas nativos |
| CMYK y perfiles ICC | El navegador trabaja en RGB. Los perfiles del archivo se conservan |
| Editor de fuentes SVG, JessyInk, plotters | Uso marginal; las fuentes SVG no tienen soporte en navegadores |
| Edición colaborativa | No es función de Inkscape. El historial por operaciones (5.2) no la impide a futuro |

## 2. Decisiones

| # | Decisión | Motivo |
|---|---|---|
| D1 | Un solo paquete, con componentes `Gb*` y clases CSS `gb-svg-editor__*` | Criterio vigente del monorepo |
| D2 | Modelo propio en memoria (árbol XML en JS puro). El DOM es solo una proyección | Permite tests en Node, historial exacto y conservar atributos desconocidos |
| D3 | Render imperativo que aplica parches por nodo. Vue se usa solo para la interfaz | Un componente Vue por nodo no escala a miles de objetos |
| D4 | El dibujo vive dentro de un **Shadow DOM** | Evita que los `<style>` e IDs del archivo choquen con la página o con otra instancia |
| D5 | Sin estado singleton: todo cuelga de `crearEditor()` | Puede haber varios editores en la misma página |
| D6 | Formato nativo: SVG con los espacios de nombres `inkscape:` y `sodipodi:` | Ida y vuelta con Inkscape sin formato propio |
| D7 | Booleanas con `path-bool` | Mantiene curvas, 18 kB gzip contra 112 kB de `paper`, incluye Fracture y Shape Builder (ver 3) |
| D8 | Salida solo ES modules (`dist/vue-greenborn-svg-editor.js` y trozos diferidos), sin UMD | UMD no admite carga diferida ni varias entradas; obligaría a cargar todo junto |
| D9 | Librerías pesadas con `import()` diferido | Quien solo dibuja no descarga vectorizado, fuentes ni PDF |
| D10 | JavaScript puro, sin TypeScript. Contratos con JSDoc | Regla de `AGENTS.md` |

### Paquetes propios que se usan

| Paquete | Uso | Límite a tener en cuenta |
|---|---|---|
| `vue-greenborn-panels` (peer) | `TabPanel`, `ResizablePanel` y `useTabController` para los paneles acoplables | **No usar** `usePanelRegistry` ni `useLayoutState`: son singletons y mezclarían dos editores (D5) |
| `vue-greenborn-modal-manager` (peer) | Diálogos, alertas y confirmaciones | El host monta `ModalContainer` una vez. Interpreta HTML por defecto: pasar **siempre** `texto_plano: true` con datos del documento |
| `vue-greenborn-tree-view` (peer) | Panel de objetos y editor XML | Hoy solo admite carga diferida y selección simple. Se extiende en T1.8 |

Evaluado y descartado: `vue-greenborn-image-viewer`. Su viewport trabaja por scroll sobre una imagen de tamaño fijo, con zoom máximo de 32x; el editor necesita un lienzo sin bordes, con rotación.

### Librerías de terceros

Ningún paquete propio cubre estas necesidades. Fijar la **versión exacta**, sin `^`.

| Librería | Versión | Licencia | gzip | Uso | Carga |
|---|---|---|---|---|---|
| `path-bool` | 1.0.5 | MIT | 18 kB | Booleanas, fractura, shape builder | Inicial |
| `clipper2-ts` | 3.0.0 | BSL-1.0 | 31 kB | Offset de contornos | Diferida |
| `opentype.js` | 2.0.2 | MIT | 69 kB | Texto a trazo | Diferida |
| `imagetracerjs` | 1.2.6 | Unlicense | 6 kB | Vectorizar en colores | Diferida, en worker |
| `jspdf` + `svg2pdf.js` | 4.2.1 / 2.9.0 | MIT | medir en T6.6 | Exportar PDF | Peers opcionales |

**Licencias.** El paquete es MIT e Inkscape es GPL. Está **prohibido** copiar de Inkscape código, iconos, filtros, paletas, marcadores, patrones o símbolos. Se usa solo como referencia de comportamiento y para generar resultados esperados. Tampoco se pueden usar `potrace` ni `esm-potrace-wasm` (GPL-2.0).

## 3. Verificaciones ya hechas

Realizadas el 2026-12-12 en esta máquina (Node 24.13, Chromium, Inkscape 1.4). Los agentes no necesitan repetirlas.

| Prueba | Resultado | Consecuencia |
|---|---|---|
| 250 pares de trazos Bézier aleatorios que se autointersectan, 4 operaciones, `path-bool` contra `paper` | 0 errores y 0 diferencias de área mayores al 1 %. 4,6 ms contra 3,4 ms por par | Confirma D7 |
| `path-bool` en 14 casos límite: bordes compartidos, formas iguales, tangentes, huecos, escalas de 0,001 a 1.000.000, lejos del origen, separación de 1e-7 | 14 de 14 con el área esperada en las 4 operaciones | Estos casos pasan a ser tests de T3.4. Sin probar: trazos abiertos, división y fractura |
| Offset con `clipper2-ts` (aplanar a 0,01 px, expandir 5 px) | Error máximo de 0,01 px en el polígono y 0,03 px tras ajustar curvas, en 9 ms. Pero **50 nodos** para un trazo original de 5 tramos | La precisión alcanza; el ajuste ingenuo no. Ver T3.6 |
| Dos SVG con los mismos IDs y clases, en dos Shadow DOM | Degradado, recorte, filtro y `<style>` aislados; el texto del host no cambió; `getBBox` funciona | Confirma D4 en Chromium. Faltan Firefox y WebKit: T0.4 |
| SVG a canvas de 1.500, 8.000 y 16.384 px | Correcto | Vía de exportación a PNG válida |
| SVG a canvas de 20.000 px | **Devuelve píxeles transparentes, sin ningún error** | La exportación debe validar el límite antes y verificar después (T2.8) |
| Inkscape por consola (`--actions`, `--query-all`, `--export-dpi`) | Funciona sin interfaz | Se usa para generar los resultados esperados (sección 8) |

## 4. Arquitectura y estructura de carpetas

```
 Interfaz Vue (componentes/, paneles/)
        │ ejecuta comandos, escucha eventos
        ▼
 Editor (editor/)  ── registros: comandos, herramientas, paneles, efectos, formatos
        │ transacciones
        ▼
 Núcleo (nucleo/)  ── documento, historial, geometría, estilos     [JS puro, sin DOM ni Vue]
        │ lista de operaciones
        ▼
 Motor (motor/)    ── render por parches, viewport, selección por puntero, medición   [DOM]
```

Las dependencias van solo hacia abajo. `nucleo/` no importa nada de Vue ni usa `window` o `document`.

```
vue-greenborn-svg-editor/
├── package.json  vite.config.js  index.html  README.md  LICENSE  .gitignore
├── src/
│   ├── index.js                # exports públicos            [integrador]
│   ├── modulos.js              # lista de módulos a registrar [integrador]
│   ├── editor/                 # crearEditor, registros, eventos, selección, portapapeles
│   ├── nucleo/
│   │   ├── index.js
│   │   ├── documento/          # árbol, leer y escribir XML, IDs y referencias
│   │   ├── historial/
│   │   ├── geometria/          # matrices, Bézier, path data, cajas, ajuste, offset
│   │   ├── estilos/            # CSS, cascada, colores, unidades
│   │   └── seguridad/          # limpieza de SVG importado
│   ├── motor/                  # render, viewport, puntero, medición, guías de ajuste
│   ├── modulos/<dominio>/      # comandos, herramienta, panel y estilos de cada dominio
│   ├── componentes/            # armazón y controles comunes
│   ├── io/                     # svg, svgz, png, pdf, dxf
│   ├── textos/es.js
│   ├── styles/svg-editor.css
│   └── demo/                   # App.vue, main.js (puerto 5175)
└── test/
    ├── unitarios/  dom/  e2e/
    ├── corpus/                 # SVG de prueba propios
    └── esperados/              # generados con Inkscape, versionados
```

Cada `modulos/<dominio>/index.js` exporta `{ id, registrar(editor) }`. Es el único punto de contacto con el resto, y permite que varios agentes trabajen en paralelo sin tocar los mismos archivos.

`package.json`: `type: module`, `files: ["dist"]`, `license: MIT`, `publishConfig.access: public`, `sideEffects: ["*.css"]`. Exports: `.` (editor), `./nucleo` (sin Vue, usable en Node), `./pdf` (opcional) y `./style.css`. El resto copia el formato de `vue-greenborn-file-explorer/package.json`.

## 5. Contratos entre módulos

Se fijan en T0.2 como archivos con JSDoc y tests. **Cambiar un contrato requiere al integrador**, porque afecta a otros agentes.

### 5.1 Nodo del documento

```js
/** @typedef {Object} Nodo
 * @property {number} uid          interno y estable; nunca se escribe al archivo
 * @property {'elemento'|'texto'|'comentario'|'cdata'} tipo
 * @property {string} nombre       con prefijo: 'path', 'sodipodi:namedview'
 * @property {Map<string,string>} atributos   conserva el orden original
 * @property {string} [valor]      contenido de texto, comentario o cdata
 * @property {Nodo[]} hijos
 * @property {Nodo|null} padre
 */
```

- Nadie modifica un nodo directamente: solo a través de una transacción.
- Para la interfaz, un nodo se identifica por `uid`. El `id` de SVG puede cambiar o faltar.
- Los elementos y atributos desconocidos se conservan y se vuelven a escribir.

### 5.2 Historial

Cinco operaciones primitivas, todas con inversa: `insertar`, `quitar`, `mover`, `atributo`, `valor`.

```js
editor.transaccion('Mover objetos', (tx) => {
  tx.atributo(nodo, 'transform', 'translate(10 0)')
}, { fusionar: 'mover' })       // une con la anterior si tiene la misma clave

const gesto = editor.iniciarGesto('Rotar')   // arrastres: muchos cambios, un solo paso
gesto.actualizar((tx) => { /* parte siempre del estado inicial del gesto */ })
gesto.confirmar()                            // o gesto.cancelar() con Escape
```

- Si la función lanza una excepción, la transacción se revierte completa y el error se propaga.
- Cada cambio emite `cambio` con `{ etiqueta, operaciones, origen }`. Render, paneles y cachés escuchan ese evento.
- La selección y el zoom no entran al historial. Al deshacer se restaura la selección previa.

### 5.3 Trazos

```js
/** @typedef {Object} Subtrazo
 * @property {boolean} cerrado
 * @property {{x:number,y:number}} inicio
 * @property {Array<{t:'L',x,y}|{t:'C',x1,y1,x2,y2,x,y}|{t:'Q',x1,y1,x,y}|{t:'A',rx,ry,rot,grande,barrido,x,y}>} segmentos
 */
```

Siempre en coordenadas absolutas. La normalización a cúbicas (`aCubicas`) es explícita: no se pierden arcos por solo abrir un archivo. Las coordenadas de los módulos geométricos son las del usuario del elemento; convertir entre espacios es responsabilidad de quien llama, con `matrizHastaRaiz(nodo)`.

### 5.4 Comando

```js
editor.comandos.registrar({
  id: 'trazo.union',                    // '<dominio>.<accion>'
  etiqueta: 'Unión', grupo: 'trazo',
  atajo: 'Ctrl++',
  habilitado: (ctx) => ctx.seleccion.length >= 2,
  ejecutar: (ctx, parametros) => { /* usa ctx.editor.transaccion */ },
})
```

Menús, botones, atajos, paleta de comandos y API del host ejecutan **el mismo comando**. No se escribe lógica de edición en un componente Vue. Un parámetro obligatorio ausente lanza `ErrorSvgEditor` con `codigo`.

### 5.5 Herramienta

```js
{ id, etiqueta, icono, atajo, cursor,
  activar(ctx), desactivar(ctx),
  alPresionar(ev), alMover(ev), alSoltar(ev), alDobleClic(ev), alTecla(ev),
  cancelar(),                 // Escape o cambio de herramienta a mitad de un gesto
  controles }                 // componente Vue de la barra contextual
```

`ev` ya trae coordenadas de pantalla y de documento, punto ajustado (snap), nodo bajo el puntero, modificadores y presión. Se usan Pointer Events: mouse, táctil y lápiz por la misma vía.

### 5.6 Panel, efecto y formato

- **Panel:** `{ id, label, component, priority, ubicacion }`. Los cuatro primeros campos son los de `vue-greenborn-panels`.
- **Efecto de trazado (LPE):** `{ id, etiqueta, parametros, aplicar(subtrazos, valores, ctx) }`. `id` es el nombre que usa Inkscape. Se guarda como él: definición `inkscape:path-effect`, original en `inkscape:original-d`, resultado en `d`.
- **Formato:** `{ id, extensiones, mime, importar?, exportar? }`.

## 6. API pública

```vue
<GbSvgEditor
  ref="editor"
  :svg="contenidoInicial"
  :fuentes="fuentes"
  :configuracion="{ idioma: 'es', tema: 'claro', paneles: [...], ocultar: ['trazo.vectorizar'] }"
  :preferencias="{ leer, guardar }"
  :extensiones="[miExtension]"
  @listo @cambio @guardar @seleccion @error
/>
```

| Elemento | Detalle |
|---|---|
| `svg` | String inicial. Si cambia, se carga otro documento. **No hay `v-model`**: serializar en cada movimiento sería costoso |
| `fuentes` | `[{ familia, estilo, peso, url }]`. Sin `url` la fuente se puede mostrar, pero no convertir a trazo ni incrustar |
| `preferencias` | Inyectable (por ejemplo, las de `vue-greenborn-sso-front`). Sin ella se usa memoria |
| `@cambio` | `{ modificado, etiqueta }`, sin el contenido |
| `@guardar` | `{ svg, nombre }`. El paquete no guarda en servidor ni en disco por su cuenta |
| Métodos | `obtenerSvg(opciones)`, `exportarPng(opciones)`, `cargar(svg)`, `ejecutar(idComando, parametros)`, `deshacer()`, `rehacer()`, `marcarGuardado()` |
| Sin interfaz | `import { crearEditor, leerSvg } from '@greenborn/vue-greenborn-svg-editor/nucleo'` |

## 7. Reglas para todos los agentes

**Del monorepo** (`AGENTS.md`):

1. JavaScript puro. Prohibido TypeScript.
2. Prohibido `||` para suplir parámetros. Validar y lanzar error. Los valores por defecto se declaran en la firma o en la prop.
3. Ningún `catch` sin registrar el error. Prohibido `alert()`.
4. La demo usa el puerto **5175** (`strictPort`). Como es uno solo, **nunca dos agentes a la vez** con la demo o los e2e: los corre el integrador, o quien él indique.
5. Prohibido matar procesos por nombre o puerto. Solo se puede terminar el PID que lanzó el propio agente. Si 5175 está ocupado, avisar y no matarlo.
6. Antes de escribir algo propio o sumar una librería, mirar `PAQUETES.md`. Una dependencia fuera de la sección 2 requiere aprobación del usuario.

**De este proyecto:**

7. Cada agente modifica solo los archivos de su tarea. `src/index.js`, `src/modulos.js`, `package.json`, `package-lock.json`, `vite.config.js` y los contratos son del integrador.
8. No hacer commit, push ni `npm publish`. Lo hace el integrador, con autorización del usuario.
9. No tocar `vue-greenborn-image-viewer` ni `vue-greenborn-dashboard-cards`: al 2026-12-12 tienen cambios del usuario sin commitear.
10. Todo texto del documento (nombres de capas, `<title>`, fuentes) se trata como no confiable. Prohibido `v-html` e `innerHTML` con ese contenido.
11. Código, comentarios, textos y documentación en español. Los nombres de SVG e Inkscape quedan en su idioma.
12. Los textos visibles salen de `textos/es.js`.
13. Todo comando nuevo lleva test de ejecutar, deshacer (documento idéntico al inicial) y rehacer.

**Terminado** significa: criterios de aceptación cumplidos, `npm test` y `npm run build` sin errores, README del área al día, y fila actualizada en la sección 11 con lo hecho, lo que falta y los desvíos.

## 8. Estrategia de tests

| Nivel | Herramienta | Qué cubre | Quién lo corre |
|---|---|---|---|
| Unitario | `node --test` (criterio del monorepo) | `nucleo/`: geometría, historial, lectura y escritura | Cualquier agente, en paralelo |
| DOM | `node --test` + `jsdom` (dev) | Render por parches, seguridad, componentes simples | Cualquier agente, en paralelo |
| E2E | `@playwright/test` (dev) contra la demo | Herramientas, atajos, exportación PNG, medidas reales | De a uno por vez |
| Contraste | Archivos de `test/esperados/` | Mismo resultado que Inkscape | Cualquier agente |

**Inkscape como referencia.** `test/generar-esperados.mjs` ejecuta Inkscape y guarda el resultado versionado. Los tests leen esos archivos y **no necesitan Inkscape instalado**. Comando probado:

```bash
inkscape entrada.svg --actions="select-by-id:a,b;path-union;export-filename:salida.svg;export-plain-svg;export-do"
inkscape entrada.svg --query-all          # cajas de cada objeto
```

Usar `INKSCAPE_PROFILE_DIR` apuntando a una carpeta temporal para no tocar el perfil del usuario. Comparar **geometría** (área, caja, distancia máxima entre contornos), nunca el texto del `d`: dos trazos iguales pueden escribirse distinto.

**Corpus mínimo** (archivos propios, no los de Inkscape): documento de Inkscape con capas, documento de Illustrator con `DOCTYPE` y entidades, SVG de Figma, SVG optimizado por SVGO, IDs repetidos, sin `viewBox`, unidades en mm, transformaciones anidadas con sesgo, texto con `tspan`, imagen incrustada, LPE desconocido, malla de degradado, 10.000 objetos, y maliciosos (T1.5).

**Prueba de ida y vuelta**, obligatoria desde la Fase 1: abrir y guardar sin editar no pierde ni altera elementos, atributos, orden ni espacios de nombres.

## 9. Fases y tareas

Tamaño: **S** chica, **M** media, **L** grande (conviene partirla si el agente no la cierra en una sesión). Cada tarea trabaja en `src/` y `test/` con su propio nombre de módulo.

### Dependencias y paralelismo

```
Fase 0 (un agente, en secuencia)
   └─► Fase 1 (1.1 a 1.5, 1.7 y 1.8 en paralelo ─► 1.6 ─► integración)
          └─► Fase 2 ─► v0.1.0
                 ├─► Fase 3 (trazos)   ─► v0.2.0 ─┐
                 └─► Fase 4 (pintura)  ─► v0.3.0 ─┴─► Fase 5 ─► v0.4.0 ─► Fase 6 ─► v0.5.0 ─► Fase 7 ─► v1.0.0
```

Las fases 3 y 4 pueden ir a la vez. Máximo sugerido: 4 agentes más el integrador, por el cuello de botella de la demo y de la revisión. Cada fase termina con una integración y una demostración al usuario antes de seguir.

### Fase 0 — Base (integrador, sin paralelismo)

| ID | Tarea | Tam. | Aceptación |
|---|---|---|---|
| T0.1 | Esqueleto del paquete: `package.json`, Vite, demo en 5175, `LICENSE`, `.gitignore` con `dist/`, README inicial | S | `npm run build` y `npm run dev` funcionan; el paquete se importa desde una app Vue vacía |
| T0.2 | Contratos de la sección 5 en código: JSDoc, `crearEditor`, registros, bus de eventos, `ErrorSvgEditor`, módulo de ejemplo | M | Dos editores en la misma página no comparten estado; el módulo de ejemplo registra comando, herramienta y panel |
| T0.3 | Tests: scripts por nivel, corpus, `generar-esperados.mjs`, primer e2e | M | Los cuatro niveles corren con un ejemplo cada uno |
| T0.4 | Comprobar en Firefox y WebKit: Shadow DOM con `url(#id)`, límites de canvas, worker empaquetado en una librería Vite | S | Resultados en la sección 11. Si D4 falla en algún navegador: prefijar IDs y acotar los `<style>` al mostrar, sin alterar el documento |

### Fase 1 — Núcleo y armazón

| ID | Tarea | Depende | Tam. |
|---|---|---|---|
| T1.1 | Documento: leer y escribir XML, IDs y referencias | T0.2 | L |
| T1.2 | Historial: operaciones, transacciones, gestos | T0.2 | M |
| T1.3 | Geometría base | T0.2 | L |
| T1.4 | Estilos, colores y unidades | T0.2 | M |
| T1.5 | Seguridad de importación | T0.2 | M |
| T1.6 | Motor: render, viewport y puntero | T1.1 a T1.5 | L |
| T1.7 | Armazón de la interfaz y controles comunes | T0.2 | L |
| T1.8 | Extender `vue-greenborn-tree-view` | — | M |

**T1.1 Documento.** `DOMParser` inyectado (navegador o `jsdom`) y conversión al árbol propio. Al escribir: conservar orden, espacios de nombres, comentarios y `xml:space`; no reformatear el contenido de `<text>`. Servicio de referencias: quién usa un ID (`href`, `xlink:href`, `url(#)`, `inkscape:*`, selectores CSS, `aria-*`), renombrar con actualización, duplicar un subárbol con IDs nuevos y referencias internas corregidas. Archivo inválido: error con línea y columna.
*Aceptación:* ida y vuelta de todo el corpus; renombrar un ID usado en degradado, recorte, clon y CSS no rompe nada.

**T1.2 Historial.** Según 5.2, con límite configurable por cantidad y memoria, y marca de guardado para saber si hay cambios.
*Aceptación:* test aleatorio de 1.000 operaciones; deshacer todo da el documento inicial y rehacer todo da el final. Una excepción a mitad de transacción no deja cambios.

**T1.3 Geometría.** Matrices (componer, invertir, descomponer), lectura y escritura de `transform` y de `d` (incluye notación compacta, banderas de arco pegadas y errores según la especificación), arcos a cúbicas, evaluar, partir, longitud, punto más cercano, intersección, cajas exactas (geométrica y visual, con trazo, uniones y extremos), formas básicas a trazo, ajuste de curvas a puntos (Schneider).
*Aceptación:* cajas iguales a `inkscape --query-all` con tolerancia 0,01 px, incluido el caso con trazo.

**T1.4 Estilos.** Cascada real: atributos de presentación, `<style>`, `style`, `!important` y herencia. Regla de escritura: modificar la propiedad donde hoy está definida; si viene de una regla compartida, escribir en `style` del elemento. Colores (hex, rgb, hsl, nombres, `currentColor`), conversiones RGB/HSL/HSV/CMYK simple, unidades a 96 ppp y archivos antiguos a 90 ppp.
*Aceptación:* el estilo calculado coincide con `getComputedStyle` en el corpus (verificado por e2e).

**T1.5 Seguridad.** Un SVG es contenido activo: en `PLAN_SEGURIDAD.md`, punto 2, ya hay un caso de XSS por SVG. Lista blanca de elementos y atributos **en el render** y limpieza **al importar**, con informe de lo quitado. Eliminar `script`, atributos `on*`, `foreignObject`, `javascript:`, `data:` que no sea imagen o fuente, animaciones que cambien `href`, y `@import` o `url()` externos en CSS. Recursos externos bloqueados por defecto, con opción del host para permitir orígenes. `DOCTYPE`: resolver solo entidades internas de texto simple (Illustrator las usa), sin anidar y con tope, para evitar expansión exponencial. Límites de tamaño, profundidad y cantidad de nodos.
*Aceptación:* ningún archivo malicioso del corpus ejecuta código ni hace pedidos de red al abrirlo, editarlo o exportarlo (e2e con red vigilada).

**T1.6 Motor.** Proyección al Shadow DOM que actualiza solo los nodos afectados. Viewport con zoom al cursor (1 % a 25.600 %), desplazamiento y rotación del lienzo. Capa aparte para selección, tiradores, guías y grillas, de tamaño constante en pantalla. Selección por puntero con tolerancia, por rectángulo y "debajo" (Alt + clic). Servicio de medición para textos. Modos contorno y sin filtros.
*Aceptación:* tras cada operación aleatoria, el DOM es idéntico a un render desde cero. Con 5.000 objetos, arrastrar uno y desplazar la vista se mantienen por debajo de 16 ms por cuadro en la máquina de desarrollo.

**T1.7 Armazón.** `GbSvgEditor.vue`: menú, barra de herramientas, barra contextual, reglas, paneles acoplables, paleta de colores, barra de estado, paleta de comandos (Ctrl+Shift+P) y menú contextual. Controles: número con unidad y expresiones (`10mm+5`), color con alfa, deslizador, desplegable de iconos. Atajos activos solo con el foco en el editor; avisar de los que el navegador reserva (Ctrl+N, Ctrl+T, Ctrl+W). Iconos SVG propios. Tema claro y oscuro con variables `--gb-svg-editor-*`.
*Aceptación:* uso completo del armazón con teclado; dos instancias independientes; sin estilos que se filtren al host.

**T1.8 Árbol.** Versión 1.1.0 de `vue-greenborn-tree-view`, compatible con la actual: modo controlado (`nodos`, `expandidos`), selección múltiple, arrastrar y soltar antes, después y adentro (evento `mover`), edición del nombre, teclado y virtualización. El modo con `cargarNodos` no cambia.
*Aceptación:* `directory-picker` y `file-explorer` funcionan sin cambios. **Antes de publicar, preguntar al usuario por los consumidores.** `PROYECTOS_PAQUETES_GREENBORN.md` es del 2026-09-18 y no incluye este paquete. Una búsqueda del 2026-12-12 encontró `tree-view`, `file-explorer` o `directory-picker` en `precios/front`, `sgi-frontend` y `sgi-frontend-clientes`.

### Fase 2 — Editor básico → v0.1.0

Depende de la Fase 1 integrada. Todas pueden ir en paralelo, salvo lo indicado.

| ID | Tarea | Tam. | Contenido | Aceptación |
|---|---|---|---|---|
| T2.1 | Selección y transformación | L | Clic, Shift, rectángulo, recorrido (Tab), dentro de grupos (Ctrl + clic), por tipo, color o estilo. Mover, escalar, rotar y sesgar con tiradores y centro movible; flechas; panel Transformar (con repetir última y quitar transformación); X, Y, ancho y alto numéricos; espejo y 90°. Preferencias de escalar trazo, radios, degradados y patrones | Con grupos anidados y rotados, el objeto queda bajo el cursor. Caja igual a la de Inkscape tras `transform-scale` y `transform-rotate` |
| T2.2 | Formas | M | Rectángulo con radios, elipse, arco y sector, estrella y polígono, espiral. Tiradores propios. Se guardan como Inkscape (`sodipodi:type`) | Inkscape abre las formas y las sigue reconociendo como editables |
| T2.3 | Relleno y trazo | L | Panel completo: color plano, ninguno, sin definir, opacidad, ancho, uniones, extremos, guiones, `paint-order`, `vector-effect`. Copiar y pegar estilo, intercambiar relleno y trazo. Selección mixta ("varios valores") | Cambiar un valor en selección mixta no altera los demás |
| T2.4 | Capas y objetos (usa T1.8) | M | Panel en árbol: ver u ocultar, bloquear, renombrar, reordenar, opacidad y modo de mezcla. Capas como en Inkscape (`inkscape:groupmode`). Capa activa | Capas legibles en Inkscape. 2.000 objetos sin demora visible |
| T2.5 | Edición general | M | Copiar, cortar, pegar (en su lugar, tamaño), duplicar, borrar, pegar ancho y alto por separado, agrupar, desagrupar, extraer del grupo, orden Z y mover dentro de la pila, enlaces (`<a>`), copia en mapa de bits. Portapapeles del sistema en SVG y PNG | Pegar entre dos editores conserva degradados y recortes, sin IDs repetidos. Al desagrupar no cambia el aspecto |
| T2.6 | Alinear, distribuir y ajustar | L | Alinear a selección, página, primero, último. Distribuir, quitar superposiciones, acomodar en grilla, alinear y distribuir textos por línea base. Ajuste (snap) a cajas, nodos, trazos, centros, guías, grilla y página. Guías (incluye objetos a guías, bloquear y borrar todas) y grillas rectangular y axonométrica | Alineación igual a Inkscape (`object-align`). Con 5.000 objetos, el ajuste no baja de 60 cuadros por segundo |
| T2.7 | Documento | S | Propiedades: tamaño, unidades, `viewBox`, escala, color de fondo, metadatos. Ajustar página a la selección. Plantillas básicas | Cambiar de unidad no altera el tamaño físico |
| T2.8 | Entrada y salida | L | Abrir y guardar SVG (Inkscape, plano y optimizado) y SVGZ. Importar PNG, JPEG y WebP por archivo, arrastre o pegado. Exportar PNG: página, dibujo, selección u objeto; ppp, tamaño, fondo, margen; por lotes; nombre y ppp por objeto (`inkscape:export-*`) | Ver detalle abajo |
| T2.9 | Texto básico | M | Escribir en el lienzo, varias líneas, familia, tamaño, peso, estilo, alineación, interlineado, selección parcial con formato | Escritura con acentos y teclados con composición (IME). Inkscape abre el texto como editable |
| T2.10 | Integración y publicación | M | Demo, README, e2e de punta a punta, registro en `PAQUETES.md` (tabla y total) y en la guía de `AGENTS.md` | Flujo: crear, editar, guardar, reabrir y exportar PNG |

**Detalle de T2.8, exportar PNG.** Serializar, incrustar imágenes y fuentes como `data:`, cargar como imagen y dibujar en canvas.
- Si supera el límite del navegador, dibujar por franjas y unir los datos. Si no es posible, dar error antes de empezar. Recordar que **el fallo es silencioso** (sección 3): verificar la salida.
- Escribir el bloque `pHYs` para que los ppp queden en el archivo.
- Una fuente sin `url` no se puede incrustar: avisar cuál se va a reemplazar, no exportar mal en silencio.
- *Aceptación:* tamaño y ppp iguales a `inkscape --export-dpi`; diferencia de imagen por debajo del umbral fijado en T0.3 (con tolerancia en bordes).

### Fase 3 — Trazos → v0.2.0

| ID | Tarea | Tam. | Contenido | Aceptación |
|---|---|---|---|---|
| T3.1 | Edición de nodos | L | Seleccionar, mover, agregar, borrar conservando la forma, unir, partir, tipos (esquina, suave, simétrico, automático), tiradores, arrastrar segmento, varios trazos a la vez, transformar nodos seleccionados, editar recortes y máscaras | Tipos de nodo guardados en `sodipodi:nodetypes`. Deshacer por gesto |
| T3.2 | Pluma y lápiz | L | Bézier con continuación y cierre, líneas, modo paraxial, lápiz con suavizado y presión | Trazo a mano de 2.000 puntos sin demora visible |
| T3.3 | Caligrafía y borrador | M | Pluma con ancho, ángulo, adelgazamiento y temblor. Borrar objeto, cortar o recortar | El borrador no toca objetos bloqueados |
| T3.4 | Booleanas | M | Unión, diferencia, intersección, exclusión, división, cortar, fracturar, aplanar. Adaptador a `path-bool` | Misma área que Inkscape. Casos límite: bordes coincidentes, formas iguales, tangentes, huecos, trazos abiertos, escalas muy chicas y muy grandes |
| T3.5 | Constructor de formas | M | Usa `getFaces` y `buildShape` de `path-bool` | Sumar y restar regiones por arrastre |
| T3.6 | Operaciones de trazo | L | Objeto y trazo a trazado (con guiones y marcadores), combinar, separar, dividir, invertir, simplificar, contraer, expandir, offset dinámico y enlazado, rellenar entre trazos. Offset: ver detalle abajo | Distancia máxima con el resultado de Inkscape menor a 0,1 px, y no más del doble de nodos que Inkscape |
| T3.7 | Integración | S | Igual a T2.10 | Publicación autorizada |

**Detalle de T3.6, offset.** Aplanar, expandir con `clipper2-ts` y ajustar una sola curva a todo el contorno da 50 nodos donde alcanzan unos 10 a 15 (sección 3). Empezar con un prototipo de una de estas vías y medir antes de seguir:
1. Dividir el resultado en las esquinas y en los puntos que corresponden a los nodos originales, y ajustar cada tramo con las tangentes exactas del original.
2. Offset analítico por segmento Bézier (subdividir hasta la tolerancia), y usar `path-bool` para quitar las autointersecciones. Evita `clipper2-ts`.

### Fase 4 — Pintura y objetos → v0.3.0

| ID | Tarea | Tam. | Contenido | Aceptación |
|---|---|---|---|---|
| T4.1 | Degradados | L | Lineal y radial, edición en el lienzo, paradas, repetición, degradados compartidos (`href`), unidades de caja y de usuario | Editar uno compartido no altera otros objetos, salvo pedido explícito |
| T4.2 | Patrones y marcadores | M | Objetos a patrón y vuelta, edición en el lienzo, marcadores de inicio, medio y fin, catálogo propio | `context-fill` y `context-stroke` se ven correctos o se resuelven al exportar |
| T4.3 | Recorte y máscara | M | Poner, quitar, invertir (Inkscape usa `powerclip` y `powermask`: guardar igual), en grupo, recortar imagen | Quitar el recorte devuelve los objetos a su posición |
| T4.4 | Clones y símbolos | L | Clonar, desvincular (también recursivo), volver a vincular a lo copiado, ir al original, clones en mosaico (simetrías P1, PM, PG, CM, P4 y resto), biblioteca de símbolos | Borrar el original desvincula o borra los clones, según preferencia |
| T4.5 | Color y muestras | M | Cuentagotas (del objeto y del píxel), paletas, importar GPL, muestras del documento | El cuentagotas respeta la opacidad |
| T4.6 | Filtros | L | Desenfoque y mezcla en el panel de relleno. Editor de primitivas con conexiones. Galería propia | Las 16 primitivas de SVG 1.1 y `feDropShadow` son editables. Región de filtro correcta al exportar |
| T4.7 | Integración | S | Igual a T2.10 | Publicación autorizada |

### Fase 5 — Texto avanzado, imagen y documento → v0.4.0

| ID | Tarea | Tam. | Contenido | Aceptación |
|---|---|---|---|---|
| T5.1 | Texto avanzado | L | Texto en trazado, texto en marco (guardar líneas calculadas, porque los navegadores no muestran `shape-inside`), kerning, espaciado, vertical, caracteres Unicode, variantes OpenType, marcos de exclusión, texto a glifos, quitar kerning manual | Un texto en marco se ve igual en Inkscape y en el navegador |
| T5.2 | Texto a trazado | M | Con `opentype.js` y la `url` de la fuente. Detectar escrituras complejas (árabe, devanagari) y avisar | Diferencia con el texto original menor a 0,1 px |
| T5.3 | Vectorizar imagen | L | Umbral, bordes, colores y grises, suavizado, vista previa, en worker y cancelable. Por umbral: algoritmo propio sin código GPL | Imagen de 2.000 × 2.000 px sin congelar la interfaz |
| T5.4 | Balde de pintura | M | Relleno por región visible, tolerancia, cerrar huecos | Reutiliza el contorno de T5.3 |
| T5.5 | Páginas múltiples | M | `inkscape:page`, herramienta de páginas, rotar página, ajustar a la selección, exportar cada una | Ida y vuelta con Inkscape |
| T5.6 | Editor XML y CSS | M | Árbol, atributos, texto, selectores y reglas. Recursos del documento y limpieza de definiciones sin uso | La limpieza de T1.5 también se aplica a lo escrito a mano |
| T5.7 | Buscar, medir y ver | M | Buscar y reemplazar, herramienta de medida, vista dividida, rayos X, vista previa de iconos, historial visual | — |
| T5.8 | Integración | S | Igual a T2.10 | Publicación autorizada |

### Fase 6 — Efectos y extensiones → v0.5.0

| ID | Tarea | Tam. | Contenido | Aceptación |
|---|---|---|---|---|
| T6.1 | Base de efectos (LPE) | L | Pila, orden, activar o no, recalcular, aplanar, clonar original, copiar, pegar y quitar efectos. Un efecto desconocido se conserva y bloquea la edición del original con aviso | Archivo con efectos desconocidos sin cambios tras ida y vuelta |
| T6.2 | Efectos, grupo A | L | `fillet_chamfer`, `offset`, `mirror_symmetry`, `copy_rotate`, `bool_op`, `powerstroke`, `taper_stroke`, `dashed_stroke` | Contraste con Inkscape por efecto |
| T6.3 | Efectos, grupo B | L | `bend_path`, patrón en trazado, `perspective-envelope`, `lattice2`, `roughen`, `spiro`, `bspline`, interpolar, `measure_segments` | Igual al anterior |
| T6.4 | Otras herramientas | L | Conectores, rociador, retoque (tweak), caja 3D | Los conectores siguen a los objetos |
| T6.5 | API de extensiones en JS | M | Registrar comandos, herramientas, paneles, efectos y formatos desde el host. Ejemplos: código QR, engranaje, grilla | Extensión de ejemplo hecha solo con la API documentada |
| T6.6 | PDF y DXF | L | Exportar PDF por `./pdf` y DXF de contornos. Importar PDF: solo evaluar y reportar | El PDF conserva vectores. Lo no soportado se avisa |
| T6.7 | Integración | S | Igual a T2.10 | Publicación autorizada |

### Fase 7 — Cierre → v1.0.0

| ID | Tarea | Tam. | Contenido |
|---|---|---|---|
| T7.1 | Rendimiento | M | Corpus de 10.000 objetos, memoria, peso del paquete inicial |
| T7.2 | Accesibilidad y táctil | M | Teclado, lector de pantalla en paneles, gestos, pantalla chica |
| T7.3 | Navegadores | M | E2e en Chromium, Firefox y WebKit |
| T7.4 | Revisión de seguridad | M | Agente distinto al de T1.5. Incluye extensiones y editor XML |
| T7.5 | Documentación | M | README, guía de uso, atajos, API de extensiones, paridad final |
| T7.6 | Revisión de paridad | M | Recorrer la sección 10 contra Inkscape 1.4 y corregir los estados |

## 10. Matriz de paridad con Inkscape

Inventario tomado de Inkscape 1.4 instalado (menús, 191 acciones nativas y herramientas). ✅ completa · 🟡 parcial · 👁 se conserva, no se edita · ❌ excluida.

| Área | Función | Objetivo | Tarea |
|---|---|---|---|
| Herramientas | Selector, nodos, rectángulo, elipse, estrella, espiral, pluma, lápiz | ✅ | T2.1, T2.2, T3.1, T3.2 |
| | Constructor de formas, degradado, cuentagotas, medida, páginas, zoom, texto | ✅ | T3.5, T4.1, T4.5, T5.7, T5.5, T1.6, T2.9 |
| | Caligrafía, borrador, balde, rociador, retoque, conectores, caja 3D | 🟡 funciones principales | T3.3, T5.4, T6.4 |
| | Malla de degradado | 👁 los navegadores no la muestran | T1.1 |
| Archivo | SVG, SVGZ, SVG plano y optimizado, PNG por lotes | ✅ | T2.8 |
| | Importar PNG, JPEG, WebP | ✅ | T2.8 |
| | Exportar PDF y DXF | 🟡 | T6.6 |
| | Importar PDF | Por evaluar | T6.6 |
| | AI, CDR, EPS, PS, WMF, EMF | ❌ | — |
| | Imprimir | 🟡 con la impresión del navegador | T6.6 |
| | Limpiar documento, recursos, propiedades, plantillas | ✅ | T2.7, T5.6 |
| Edición | Deshacer, historial visual, portapapeles, pegar estilo y tamaño, duplicar | ✅ | T1.2, T2.3, T2.5, T5.7 |
| | Clones, clones en mosaico, seleccionar similares, buscar y reemplazar | ✅ | T4.4, T2.1, T5.7 |
| | Copia en mapa de bits | ✅ | T2.5 |
| Vista | Zoom, rotar y reflejar lienzo, contorno, sin filtros, dividida, rayos X, guías, grillas | ✅ | T1.6, T2.6, T5.7 |
| | Gestión de color ICC | ❌ | — |
| Capas y objetos | Capas, grupos, orden, bloqueo, visibilidad, recorte, máscara, símbolos, patrones, marcadores | ✅ | T2.4, T2.5, T4.2 a T4.4 |
| | Alinear, distribuir, acomodar, quitar superposición, transformar | ✅ | T2.1, T2.6 |
| | Servidores de pintura: tramas (`hatch`) | 👁 sin soporte en navegadores | T1.1 |
| Trazos | Booleanas, combinar, separar, fracturar, aplanar, offset, simplificar, invertir, rellenar entre trazos | ✅ | T3.4, T3.6 |
| | Vectorizar: umbral, bordes, colores | ✅ | T5.3 |
| | Vectorizar: línea central y pixel art | 🟡 a definir después de T5.3 | — |
| | Efectos de trazado | 🟡 17 de los más usados; el resto 👁 | T6.1 a T6.3 |
| Texto | Formato, en trazado, en marco, kerning, Unicode, a trazado | ✅ salvo escrituras complejas a trazado | T2.9, T5.1, T5.2 |
| | Corrector ortográfico | 🟡 el del navegador, al escribir | T5.1 |
| | Editor de fuentes SVG | ❌ | — |
| Filtros | Editor de primitivas, mezcla, desenfoque | ✅ | T4.6 |
| | Galería (más de 200 en Inkscape) | 🟡 selección propia | T4.6 |
| Extensiones | Python | ❌ reemplazadas por la API en JS | T6.5 |
| Sistema | Paleta de comandos, atajos, editor XML, selectores y CSS | ✅ | T1.7, T5.6 |

## 11. Seguimiento

**Cómo se actualiza.** Al cerrar una tarea, el agente informa estado, desvíos y hallazgos, y el integrador los anota acá. Si un hallazgo invalida algo del plan, se corrige la sección afectada y se registra en "Cambios del plan". No se borra historial. Las decisiones de la sección 13 solo las cierra el usuario.

### Estado

| Tarea | Estado | Fecha | Notas y desvíos |
|---|---|---|---|
| Fase 0 | Pendiente | — | — |
| Fase 1 | Pendiente | — | — |
| Fase 2 | Pendiente | — | — |
| Fase 3 | Pendiente | — | — |
| Fase 4 | Pendiente | — | — |
| Fase 5 | Pendiente | — | — |
| Fase 6 | Pendiente | — | — |
| Fase 7 | Pendiente | — | — |

Al empezar una fase se reemplaza su fila por una por tarea. Estados: pendiente, en curso, en revisión, terminada, bloqueada.

### Hallazgos

| Fecha | Tarea | Hallazgo | Acción |
|---|---|---|---|
| 2026-12-12 | Plan | Canvas de 20.000 px falla sin error en Chromium | Incorporado a T2.8 |
| 2026-12-12 | Plan | `useLayoutState` y `usePanelRegistry` son singletons | No usarlos (sección 2) |
| 2026-12-12 | Plan | `tree-view` no tiene selección múltiple ni arrastre | Nueva T1.8 |
| 2026-12-12 | Plan | El ajuste ingenuo del offset genera unas 4 veces más nodos de lo razonable | Detalle y prototipo en T3.6 |
| 2026-12-12 | Plan | `PROYECTOS_PAQUETES_GREENBORN.md` está desactualizado | Buscar consumidores antes de publicar T1.8 |

### Cambios del plan

| Fecha | Cambio | Motivo |
|---|---|---|
| 2026-12-12 | Versión inicial | — |
| 2026-12-12 | Offset rediseñado, casos límite de booleanas, T1.6 depende de T1.5, funciones menores agregadas a T2.1, T2.5, T2.6, T2.8, T4.3, T4.4, T5.1, T5.5 y T6.1 | Pruebas y cruce con las 191 acciones nativas de Inkscape |

## 12. Riesgos

| Riesgo | Impacto | Mitigación |
|---|---|---|
| Querer toda la paridad antes de usarlo | Alto | Publicar por fases; la 0.1.0 ya debe servir para trabajo real |
| Agentes con supuestos distintos | Alto | Contratos con tests antes de la Fase 1; integrador único; propiedad de archivos |
| El texto se ve distinto en cada navegador y en Inkscape | Alto | Fuentes provistas por el host; guardar líneas calculadas; avisar reemplazos |
| Offset y trazo a trazado con mala calidad de curvas | Medio | Contraste geométrico con Inkscape; prototipo al empezar T3.6 |
| `path-bool` tiene un solo mantenedor (confirmado en npm) | Medio | Versión exacta y adaptador único. Reemplazo posible: `paper` |
| SVG malicioso | Alto | T1.5 y revisión independiente en T7.4 |
| Rendimiento con filtros y documentos grandes | Medio | Modo sin filtros; presupuesto medido desde T1.6 |
| Contaminar el paquete con recursos GPL | Alto (legal) | Regla de licencias; revisión de recursos en cada integración |

## 13. Preguntas abiertas para el usuario

Ninguna bloquea la Fase 0. Se sigue con la propuesta, salvo que el usuario indique otra cosa.

| # | Pregunta | Propuesta | Hay que cerrarla antes de |
|---|---|---|---|
| P1 | ¿"PNG" incluye pintar píxeles (pincel, goma, selección por píxel)? | No. Inkscape no lo hace; sería otro paquete | Fase 2 |
| P2 | ¿Se autoriza una rama `svg-editor` con commits por tarea integrada? | Sí, sin push | Fase 0 |
| P3 | ¿Qué proyecto será el primer consumidor? | Sin definir. Orienta el orden de las fases 3 y 4 | Fase 2 |
| P4 | ¿Se publica en npm en cada fase? | Sí, con confirmación en cada caso | v0.1.0 |
| P5 | ¿Se extiende `vue-greenborn-tree-view` (T1.8)? | Sí, es la regla del monorepo. Lo usan `directory-picker` y `file-explorer`, y hay tres frontends que consumen alguno de ellos (ver T1.8) | T1.8 |

## 14. Plantilla de encargo para un agente

```
Trabajás en el paquete vue-greenborn-svg-editor del monorepo greenborn_1.

Leé primero: AGENTS.md (raíz) y, de PLAN_SVG_EDITOR.md, las secciones 2 a 5, 7 y 8.
Tu tarea es <ID y título>. Su detalle y criterios de aceptación están en la sección 9.

Archivos que podés crear o modificar: <lista exacta>.
Cualquier otro archivo es de solo lectura. Si necesitás cambiar un contrato,
package.json o un archivo ajeno, no lo hagas: describilo en tu informe.

Demo y e2e (puerto 5175): <habilitado | no habilitado> en este turno.
No hagas commit, push ni publish. No termines procesos que no hayas lanzado vos.
No copies código ni recursos de Inkscape (GPL).

Informe final:
1. Qué quedó hecho, criterio por criterio, con la salida de npm test y npm run build.
2. Qué no quedó hecho o no se pudo verificar.
3. Desvíos del plan y hallazgos que afecten a otras tareas.
4. Cambios que le pedís al integrador.
```
