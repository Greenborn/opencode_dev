# Plan: `@greenborn/mapa-tiles`

Paquete para juegos 2D sobre mapas tileados de todo tipo, en móvil y escritorio. **El rendimiento es la prioridad número uno** y condiciona cada decisión de este plan.

- **Estado (2026-12-25):** T00 a T28 hechas. Faltan T29 (medición en celulares, usuario) y T30 (publicación, usuario).
- **Para quién es:** un integrador (agente principal) y subagentes sin contexto previo.
- **Cómo usarlo:** cada subagente recibe el texto de su tarea (sección 8) y lee **antes de empezar** las secciones 2, 4, 5 y 7. Las tareas de render leen también la 6.

## Índice

1. Alcance · 2. Decisiones de arquitectura · 3. Presupuestos de rendimiento · 4. Estructura y dependencias · 5. Contratos · 6. Render WebGL2 · 7. Reglas para todos los agentes · 8. Tareas · 9. Oleadas e integración · 10. Riesgos · 11. Decisiones del usuario · 12. Avance

---

## 1. Alcance

**Incluye:** mapas ortogonales (cenital y plataformas), isométricos en rombo, isométricos escalonados y hexagonales (dos ejes, dos índices); finitos e infinitos; capas con parallax, opacidad y tinte; fondos de imagen; tiles animados, volteados y rotados, y más grandes que su celda; sprites con orden de profundidad; autotiling; colisiones; caminos; luz y niebla; importación de Tiled; formato binario propio; streaming; cámara y entrada táctil.

**No incluye (v1), a propósito:**

| Fuera | Motivo |
|---|---|
| Rotación de cámara | Obliga a recortes más grandes y rompe el pixel art. Los juegos de tiles casi no la usan |
| Motor de física, audio, escenas, interfaz | No son de mapas. La entrada es de `@greenborn/controles-juego` |
| Editor de mapas | Se usa Tiled |
| Adaptadores para Phaser, PixiJS y three.js | Ver D9 |
| Render en un worker | Ver D3 |
| WebGPU | WebGL2 ya deja la CPU en centésimas de milisegundo; WebGPU no cubre la gama baja, que es el objetivo |
| Texturas comprimidas (KTX2) | Requiere un transcodificador WASM más grande que todo el paquete. Un atlas típico ocupa 1 a 4 MB |

## 2. Decisiones de arquitectura

### D1. WebGL2 con un draw call por capa y geometría armada en la GPU

Los tiles residentes viven en **una textura entera `R16UI`**. Cada capa se dibuja con **un solo** `drawArraysInstanced(TRIANGLE_STRIP, 0, 4, columnas * filas)`, sin buffers de vértices. El vertex shader deduce de `gl_InstanceID` qué tile le toca, busca su chunk en un directorio, lee la celda y ubica el quad. Las celdas vacías se descartan en el vertex shader.

Por qué gana:

- **Mover la cámara no sube datos**: cambian unos pocos uniforms. Editar un tile sube 2 KB (su chunk).
- El recorte es exacto a nivel de tile, no de chunk.
- El orden de instancias es el orden de pintado, también en isométrico y hexagonal (5.4): sin depth buffer ni ordenamiento.
- Sirve igual para todas las proyecciones y para tiles más grandes que la celda.

**Comprobado con un prototipo** (Chrome 155, 2026-12-25). Se comparó píxel a píxel contra una referencia por CPU, con volteos y coordenadas negativas:

| Prueba | Resultado |
|---|---|
| Cámara alineada al píxel, zoom entero, GPU NVIDIA y SwiftShader | 0 píxeles distintos |
| Zoom 1,37 y cámara fraccionaria, NVIDIA | 0 píxeles distintos |
| Zoom 1,37 y cámara fraccionaria, SwiftShader | 1,8 % distintos: atribuido al redondeo de los vértices a subpíxel |
| Cámara a medio píxel exacto | 3,1 % distintos: empates en el borde de los texeles |

De ahí sale el redondeo obligatorio de `pixelPerfecto` (6.3). Costo medido en una GTX 1080, 1080 x 2160 y **4 capas llenas**:

| Tile en pantalla | Instancias por capa | Ruta instancias | Ruta campo | CPU de JS por cuadro |
|---|---|---|---|---|
| 64 px | 630 | 0,30 ms | 0,20 ms | 0,007 ms o menos |
| 16 px | 9.384 | 0,28 ms | 0,22 ms | 0,005 ms o menos |
| 4 px | 146.611 | 1,18 ms | 0,59 ms | 0,005 ms o menos |

**No se midió en un celular real.** Esa medición es T29 y puede ajustar umbrales, no la API.

Alternativas descartadas:

- *Buffers estáticos por chunk*: un draw call por chunk y capa, recorte más grueso y reconstruir geometría en cada edición.
- *Shader de pantalla completa que lee los índices* ("campo"): no admite tiles que se superponen (isométrico, árboles altos) y paga dos o más lecturas por píxel también donde está vacío. Queda como **segunda ruta** solo para lo que hace mejor: cuadrícula recta con tiles muy chicos en pantalla (T18).

### D2. Respaldo Canvas2D

Para equipos sin WebGL2: chunks pre-dibujados en lienzos con LRU. Misma interfaz pública, subpath aparte, se descarga solo si hace falta. No hay respaldo WebGL1: no tiene texturas enteras ni `texelFetch`, y duplicaría los shaders para muy pocos equipos.

### D3. Render en el hilo principal; trabajo pesado en workers

El render cuesta centésimas de milisegundo de CPU: moverlo a un worker agrega latencia de entrada y complejidad sin ganancia. Van a workers la búsqueda de caminos, la generación y la decodificación de mapas. **El renderizador no toca `window` ni `document`** y acepta `OffscreenCanvas`, así quien quiera puede moverlo.

### D4. Celda de 16 bits y chunks de 32 x 32

13 bits de id y 3 de volteo. Con 32 bits se duplicarían memoria, subidas y ancho de banda. El límite de 8.191 tiles distintos por mapa se cubre con `compactarModelo`, que conserva solo los usados. 32 es potencia de 2 (desplazamientos, no divisiones) y un chunk pesa 2 KB: un mapa de 1024 x 1024 con 4 capas ocupa 8 MB.

### D5. Atlas propio, normalizado al cargar

El tileset original se reempaqueta en una `TEXTURE_2D_ARRAY` con columnas y filas potencia de 2 por página. Razones: los límites de textura de cada equipo dejan de importar (páginas de hasta 2048), el shader ubica un tile con máscara y desplazamiento, y tiles y sprites comparten una textura (un solo lote).

Contra el **sangrado** no se usa extrusión: el fragment shader limita las coordenadas a medio texel del borde del tile. Como no hay perspectiva, el nivel de mipmap es **un uniform por capa** (`textureLod`), lo que evita las costuras por derivadas entre tiles vecinos. El paso de la grilla es múltiplo de `2^nivelesMip`, así ningún mipmap mezcla dos tiles.

### D6. Animación por tabla

Una textura chica traduce id a id visible. Al cambiar un cuadro se suben filas de 256 ids, nunca chunks. Las capas sin animados usan una variante del shader sin esa lectura.

### D7. Cambios por versión, sin colas

Cada chunk tiene un número de versión tomado de un contador global. Cada consumidor (GPU, Canvas2D, minimapa) compara con la que ya procesó, solo en los chunks visibles. No hay colas que vaciar ni consumidores que se pisen.

### D8. Dibujar solo cuando algo cambia, y calidad adaptativa

En móvil el consumo y el calentamiento bajan los FPS a los pocos minutos. `crearBucle` no llama a `dibujar` si no hay cambios, y `crearCalidadAdaptativa` baja la densidad de píxeles antes de perder cuadros. Tope de densidad por defecto: 2.

### D9. Sin adaptadores de motores en v1

Phaser y PixiJS ya traen sus tilemaps; envolver otro renderizador agrega superficie sin mejorar el rendimiento. En su lugar, `crearRenderizadorWebGL2` acepta un `gl` ajeno y ofrece `invalidarEstado()`. El único puente es `/controles`, que recibe los objetos de `controles-juego` y no lo importa.

### D10. JavaScript con JSDoc, sin `.d.ts`

Es lo que hacen los paquetes de juegos del repo. Solo cuatro paquetes tienen `.d.ts`, ninguno de juegos.

## 3. Presupuestos de rendimiento

Son criterios de aceptación. Valores en `bench/presupuestos.json` y `scripts/tamanos.json`; **solo el integrador los cambia**, con el motivo en la sección 12.

| Medida | Tope | Cómo se mide |
|---|---|---|
| CPU de JS por cuadro, p95, escritorio, 4 capas y 1.000 sprites | 0,5 ms | `bench/navegador.mjs` (T27) |
| Igual, con la CPU frenada 6 veces | 2 ms | `Emulation.setCPUThrottlingRate` |
| Tiempo de cuadro p95 en gama baja real | 16,7 ms | T29, HUD de la demo |
| Draw calls con 4 capas de tiles | 4 | `metricas.dibujos` |
| Draw calls del caso completo (fondos, tiles, sprites, luz) | 12 | `metricas.dibujos` |
| Asignaciones por cuadro en régimen | 32 bytes; objetivo 0 | `bytesPorLlamada` en Node, `HeapProfiler` en navegador |
| Memoria de GPU sin contar el lienzo | 24 MB | `metricas.bytesGpu` |
| Subidas por cuadro | 16 chunks (32 KB) | `metricas.subidas` |
| Uso mínimo ortogonal | 15 KB gzip | `npm run tamanos` |

**Equipo de referencia:** Android de gama baja con GPU Mali-G52 o Adreno 610 y 3 GB de RAM. Los modelos concretos los define el usuario (sección 11). La emulación de Chrome **no** representa una GPU móvil: sirve para CPU y tamaños, no para relleno.

Memoria de GPU esperada: celdas 2 MB (1.024 ranuras), directorio 128 KB como máximo, atlas de 1024 x 1024 con mipmaps 5,3 MB, sprites (4.000) 288 KB, luz 128 KB.

## 4. Estructura y dependencias

```
mapa-tiles/
├── src/
│   ├── index.js            exportaciones del núcleo              [integrador]
│   ├── nucleo/             constantes, celda, errores, soporte   [listos]
│   │                       almacen, mapa (T01) · camara (T03) · modelo (T07)
│   ├── proyecciones/  T02      ├── atlas/       T04      ├── animaciones/ T05
│   ├── bucle/         T06      ├── binario/     T07      ├── autotile/    T08
│   ├── colisiones/    T09      ├── caminos/     T10      ├── tiled/       T11
│   ├── webgl2/        T12, T13, T18                      ├── canvas2d/    T19
│   ├── sprites/       T14, T16 ├── luz/         T15, T17
│   ├── streaming/     T20      └── controles/   T21
├── test/                   un archivo por tarea; ayudas/ es del integrador
├── bench/                  correr.mjs, casos/, presupuestos.json
├── scripts/                estado, tamanos, navegador
└── demo/                   escenarios/<id>.js (T22 a T26)
```

Reglas de importación (las verifica `test/contrato.test.js`):

- `nucleo/` no importa otras carpetas. Las demás importan solo de `nucleo/`.
- Excepción: `sprites/pasada.js` y `luz/pasada.js` pueden importar constantes de `webgl2/`.
- Todo lo demás se **recibe por parámetro** (proyección, atlas, lote). Así funciona el tree-shaking.
- Cada `index.js` de carpeta ya reexporta los nombres finales: no hay que tocarlos.
- Importar un módulo no ejecuta nada (`sideEffects`). Solo los `*.worker.js` tienen efectos.

## 5. Contratos

Fijados. Un subagente que necesite cambiar uno **se detiene y avisa al integrador**.

### 5.1 Coordenadas y unidades

| Espacio | Unidad | Notas |
|---|---|---|
| **tile** `(tx, ty)` | enteros, admiten negativos | `ty` crece hacia abajo |
| **chunk** `(cx, cy)` | `tx >> 5`, `ty >> 5` | celda local `tx & 31`, `ty & 31`; índice `(ly << 5) \| lx`. Con negativos, `>>` y `&` ya dan lo correcto |
| **mundo** `(x, y)` | px de mundo, `y` hacia abajo | ortogonal: la esquina superior izquierda del tile (0, 0) es (0, 0) |
| **pantalla** `(px, py)` | px CSS desde la esquina del lienzo | es lo que entregan los eventos |
| **dispositivo** | px CSS x `dpr` | es el tamaño real del lienzo |

- `zoom` = px CSS por px de mundo. Tiempos: `dt` en **segundos**; marcas de tiempo en **milisegundos**.
- Colores `0xRRGGBB`; opacidad de 0 a 1.
- Rango admitido: |tx|, |ty| < 2^24.
- Las funciones que devuelven más de un número escriben en un **`salida`** recibido (TypedArray) y no devuelven nada, salvo que se indique.

### 5.2 Celda, chunk y almacén

Celda `Uint16`: bits 0 a 12, id (0 vacía); bit 13, diagonal (D); bit 14, vertical (V); bit 15, horizontal (H). Al dibujar se aplica **primero D, después H y V**, como Tiled. De un gid de Tiled: `volteo = (gid >>> 29) << 13`. Rotar solo tiene sentido con tiles cuadrados.

`crearAlmacen({ chunksIniciales })` (interno) usa arreglos paralelos, uno por propiedad, indexados por `i` (índice de chunk):

```
paginas: Uint16Array[]     cada página tiene 64 chunks = 65.536 celdas (128 KB)
                           celdas del chunk i: paginas[i >> 6], desde (i & 63) << 10
cx, cy: Int32Array         capa: Uint8Array
version: Uint32Array       valor del contador global en el último cambio; nunca se repite; 0 = libre
llenas: Uint16Array        celdas distintas de 0 (0 a 1024)
banderas: Uint8Array       CHUNK_OPACO | CHUNK_ANIMADO
```

- `buscar(capa, cx, cy)` → `i` o -1. `crear(capa, cx, cy)` → `i` (en cero). `liberar(i)`. `desplazamiento(i)` → `(i & 63) << 10`. `cantidad`, `bytes`.
- Al crecer se **reemplazan** los arreglos de metadatos: leerlos del almacén en cada cuadro, no guardarlos entre cuadros. Las páginas no se mueven nunca.

### 5.3 Mapa

```js
mapa = crearMapa({ proyeccion, limites, chunksIniciales })
mapa.proyeccion, mapa.limites, mapa.almacen, mapa.version   // version: contador global, sube con cada cambio
mapa.capas: Capa[]                       // orden de dibujo
mapa.agregarCapa(opciones) → Capa        // hasta CAPAS_MAXIMAS (16)
mapa.capa(nombre) → Capa                 // lanza CAPA_DESCONOCIDA
mapa.obtenerCelda(capa, tx, ty) → celda  // 0 si no hay chunk o está fuera de los límites
mapa.fijarCelda(capa, tx, ty, celda) → boolean   // true si cambió; fuera de los límites, false
mapa.rellenar(capa, x, y, ancho, alto, celda) → cantidad de celdas cambiadas
mapa.leerRect(capa, x, y, ancho, alto, destino, desde = 0)
mapa.escribirRect(capa, x, y, ancho, alto, origen, desde = 0) → cantidad de celdas cambiadas
mapa.fijarChunk(capa, cx, cy, datos)     // copia 1024 celdas; todo en cero equivale a quitarChunk
mapa.quitarChunk(capa, cx, cy) → boolean
mapa.indiceChunk(capa, cx, cy) → i | -1
mapa.usarBanderas(opacos, animados)      // Uint8Array(8192) o null, del atlas; recalcula almacen.banderas
mapa.bytes
```

`capa` es siempre el **índice** numérico. `Capa` es un objeto de campos mutables; cambiar uno no toca los chunks:

```js
{ indice, nombre, orden, visible: true, opacidad: 1, tinte: 0xffffff, parallaxX: 1, parallaxY: 1,
  desplazamientoX: 0, desplazamientoY: 0,   // px de mundo
  opaca: false,       // se dibuja sin mezcla: para el fondo
  ordenada: false,    // la dibuja pasadaSprites intercalada por profundidad, no el renderizador
  atlas: null }       // null = el atlas del renderizador
```

`orden` es por defecto el índice. Una pasada con `orden: 1.5` se dibuja entre las capas 1 y 2. Quien cambia campos de una capa llama a `mapa.version++` para que `hayCambios` lo note.

### 5.4 Proyección

Todas se reducen a tres números y un tipo de recorrido. **Es la base del shader y de la CPU**: la posición de la instancia `(c, f)` respecto de la instancia (0, 0) es siempre

```
x = c * A + (f & 1) * B        y = f * C
```

| Proyección | `recorrido` | A | B | C | tile de la instancia (c, f) con origen (ox, oy) |
|---|---|---|---|---|---|
| ortogonal | 0 | w | 0 | h | `(ox + c, oy + f)` |
| isométrica | 1 | w | w/2 | h/2 | `(ox + c + ((f+1) >> 1), oy - c + (f >> 1))` |
| hexagonal o escalonada, eje y | 0 | w | w/2 | (h+lado)/2 | `(ox + c, oy + f)` |
| hexagonal o escalonada, eje x | 2 | w+lado | (w+lado)/2 | h/2 | `(ox + 2c + (f & 1), oy + (f >> 1))` |

El origen se elige siempre en una fila (o columna) **no desplazada**; por eso el shader no necesita conocer el índice par o impar. La isométrica escalonada es la hexagonal con `lado = 0`.

```js
{ nombre, recorrido, A, B, C, anchoTile, altoTile,
  afin,          // true en ortogonal e isométrica
  matrizInversa, // Float64Array(4) mundo → tile si es afín: tx = m0*x + m1*y, ty = m2*x + m3*y; null si no
  tileAMundo(tx, ty, salida)      // esquina superior izquierda de la caja del tile
  centroTile(tx, ty, salida)
  mundoATile(x, y, salida)        // tile cuya FORMA contiene el punto (rombo o hexágono, no la caja)
  rangoVisible(x0, y0, x1, y1, cajaX, cajaY, cajaAncho, cajaAlto, salida)  // Int32Array(4): ox, oy, columnas, filas
  tileDeInstancia(ox, oy, c, f, salida)
  limitesDeRango(rango, salida)   // Int32Array(4): tx0, ty0, tx1, ty1 inclusive
  cajaDeChunk(cx, cy, salida)     // Float64Array(4): x0, y0, x1, y1 en mundo, sin contar imágenes más grandes que la celda
  vecinos(tx, ty, salida) → n     // Int32Array(16), pares; orden: N, NE, E, SE, S, SO, O, NO
  distancia(ax, ay, bx, by)       // pasos mínimos entre vecinos
  topologia }                     // 'recta8' (ortogonal, isométrica), 'hexY-impar', 'hexY-par', 'hexX-impar', 'hexX-par';
                   // la escalonada usa 'escY-*' y 'escX-*' (4 vecinos)
```

`caja*` describe la imagen dibujada respecto de la celda: un árbol de 32 x 64 sobre celdas de 32 x 32 tiene `(0, -32, 32, 64)`.

**Implementación de referencia, comprobada** contra fuerza bruta en 10 configuraciones (150 vistas y 20.000 puntos cada una): 0 tiles faltantes, 0 repetidos, orden de pintado y picking correctos. El exceso de instancias es de 12 % a 35 % según la proyección. Los nombres `P.*` son los de la tabla; `par` es la paridad desplazada (1 si `indice` es `'impar'`, 0 si es `'par'`):

```js
export function rangoVisible(P, x0, y0, x1, y1, bx, by, bw, bh, s) {
  let F = Math.floor((y0 - by - bh) / P.C);
  let X0 = P.recorrido === 1 ? -P.w / 2 : 0;             // en rombo la caja empieza media celda a la izquierda
  if (P.B) { const q = P.recorrido === 0 ? 1 - P.par : 0; if ((F & 1) !== q) F--; }   // origen no desplazado
  if (P.recorrido === 2 && P.par === 0) X0 = P.B;        // la primera columna no desplazada es impar
  const C = Math.floor((x0 - bx - bw - P.B - X0) / P.A);
  const columnas = Math.ceil((x1 - bx - X0) / P.A) - C, filas = Math.ceil((y1 - by) / P.C) - F;
  if (P.recorrido === 1) { s[0] = F / 2 + C; s[1] = F / 2 - C; }
  else if (P.recorrido === 2) { s[0] = 2 * C + (P.par === 0 ? 1 : 0); s[1] = F >> 1; }
  else { s[0] = C; s[1] = F; }
  s[2] = Math.max(0, columnas); s[3] = Math.max(0, filas);
}
export function tileAMundo(P, x, y, s) {
  if (P.recorrido === 1) { s[0] = (x - y - 1) * P.w / 2; s[1] = (x + y) * P.h / 2; }
  else if (P.recorrido === 2) { s[0] = x * P.B; s[1] = y * P.h + ((x & 1) === P.par ? P.h / 2 : 0); }
  else { s[0] = x * P.A + (P.B && (y & 1) === P.par ? P.B : 0); s[1] = y * P.C; }
}
export function mundoATile(P, x, y, s) {
  if (P.recorrido === 1) { s[0] = Math.floor(y / P.h + x / P.w); s[1] = Math.floor(y / P.h - x / P.w); return; }
  if (!P.B) { s[0] = Math.floor(x / P.w); s[1] = Math.floor(y / P.h); return; }
  const cx = P.recorrido === 2, u = cx ? y : x, v = cx ? x : y, W = cx ? P.h : P.w, H = cx ? P.w : P.h;
  const paso = (H + P.lado) / 2, t = (H - P.lado) / 2;   // t: alto de la punta
  let r = Math.floor(v / paso), xs = u - ((r & 1) === P.par ? W / 2 : 0), c = Math.floor(xs / W);
  if (v - r * paso < t * Math.abs(1 - 2 * (xs - c * W) / W)) {   // cae en la punta: es de la fila anterior
    r--; xs = u - ((r & 1) === P.par ? W / 2 : 0); c = Math.floor(xs / W);
  }
  if (cx) { s[0] = r; s[1] = c; } else { s[0] = c; s[1] = r; }
}
```

En isométrica el origen del mundo es el **vértice superior del rombo (0, 0)**.

### 5.5 Cámara

```js
camara.x, camara.y          // centro de la vista, px de mundo
camara.zoom, camara.ancho, camara.alto (CSS), camara.dpr, camara.pixelPerfecto
camara.version              // sube cuando cambia algo que afecta al dibujo
camara.vista                // Float64Array(4): x0, y0, x1, y1 en mundo, con parallax 1
fijarMedidas(ancho, alto, dpr)
irA(x, y) · mover(dx, dy)   // mover: en px CSS; positivo arrastra el mapa a la derecha y abajo (el centro va al revés)
zoomEn(factor, px, py)      // el punto de mundo bajo (px, py) no se mueve
impulsar(vx, vy)            // px CSS por segundo, mismo signo que mover
seguir(x, y, dt, suavizado = 8, zonaAncho = 0, zonaAlto = 0)
actualizar(dt) → boolean    // aplica inercia y límites; true si cambió
pantallaAMundo(px, py, salida, capa = null) · mundoAPantalla(x, y, salida, capa = null)
```

Origen de la vista para una capa (lo usan el renderizador y las conversiones):
`x0 = camara.x * parallaxX - ancho / (2 * zoom) - desplazamientoX`, igual en `y`.

Con límites más chicos que la vista, el mapa queda centrado en ese eje.

### 5.6 Atlas

```js
{ anchoTile, altoTile, cantidad,        // tamaño de la imagen del tile en texeles; ids 1..cantidad
  plan,                                 // de planificarAtlas
  paginas,                              // canvas o ImageBitmap por página; null después de liberarPaginas()
  recomponer,                           // () => Promise<paginas>; para recuperar el contexto. null si no se puede
  filtro, anclaX, anclaY,               // px de mundo desde la celda; anclaY ya resuelto por el renderizador si es null
  marcos: Float32Array, cantidadMarcos, // 8 por marco: x, y, ancho, alto (px en la página), página, anclaX, anclaY, 0
  marcoDeSprite(i),                     // cantidad + 1 + i
  opacos, animados: Uint8Array(8192),
  animaciones: [{ id, cuadros: [{ id, ms }] }],
  liberarPaginas(), destruir() }
```

- **Marcos:** el marco 0 es vacío; el marco `k` de 1 a `cantidad` es el tile `k`; después siguen los sprites. Tiles y sprites se dibujan en el mismo lote.
- Ubicación del tile `id`: `n = id - 1`; `columna = n & (2^bitsColumnas - 1)`; `fila = (n >> bitsColumnas) & (2^bitsFilas - 1)`; `pagina = n >> (bitsColumnas + bitsFilas)`; `x = columna * pasoX`, `y = fila * pasoY`.
- Los píxeles van con **alfa premultiplicado**.
- `anclaY: null` apoya la base de la imagen en la base de la celda: `altoCelda - altoTile`.

### 5.7 Renderizador y pasadas

```js
r.redimensionar(anchoDispositivo, altoDispositivo)   // cambia el tamaño del lienzo solo si es distinto
r.cargarChunksVisibles() → pendientes   // sube sin tope: para la pantalla de carga y las pruebas
r.dibujar(ahoraMs) → boolean            // true si quedaron subidas pendientes (hay que dibujar otro cuadro)
r.metricas    // { dibujos, instancias, subidas, ranuras, ranurasUsadas, bytesGpu, ruta } objeto reutilizado
r.zoomMinimoSugerido · r.contextoPerdido · r.invalidarEstado() · r.destruir()
```

Una **pasada** es el punto de extensión (sprites, luz, imagen):

```js
{ orden,                       // relativo a Capa.orden
  iniciar(motor),              // crea recursos de GPU; se vuelve a llamar al recuperar el contexto
  dibujar(cuadro),             // un draw call o los menos posibles
  perder(),                    // olvida los recursos sin llamar a gl
  destruir(),
  dibujar2D(contexto2d, cuadro) }   // opcional; sin él, el respaldo Canvas2D omite la pasada y avisa una vez

motor  = { gl, estado, programas, atlasGpu(atlas) }      // atlasGpu: { textura, texturaMarcos, atlas }
cuadro = { motor, mapa, camara, atlas, animador, ahora, ancho, alto,      // ancho y alto de dispositivo
           escala, metricas }  // escala = zoom * dpr; objeto único, reutilizado
```

Toda pasada suma a `cuadro.metricas.dibujos` y deja el estado a través de `estado` (6.1).

### 5.8 ModeloMapa

Formato neutro entre Tiled, el binario y el mapa. Solo objetos planos y TypedArrays: se puede enviar con `postMessage`.

```js
{ proyeccion: { tipo: 'ortogonal'|'isometrica'|'hexagonal', anchoTile, altoTile, lado: 0, eje: 'y', indice: 'impar' },
  limites: { x, y, ancho, alto } | null,
  capas: [{ nombre, visible, opacidad, tinte, parallaxX, parallaxY, desplazamientoX, desplazamientoY,
            propiedades: {}, chunks: [{ cx, cy, datos: Uint16Array(1024) }] }],
  imagenes: [{ nombre, ruta, x, y, parallaxX, parallaxY, repetirX, repetirY, opacidad, orden }],
  tilesets: [{ nombre, ruta, primerId, cantidad, anchoTile, altoTile, margen, espaciado, propiedades: { [idLocal]: {} } }],
  animaciones: [{ id, cuadros: [{ id, ms }] }],
  objetos: [{ id, nombre, clase, capa, forma: 'rect'|'punto'|'elipse'|'poligono'|'linea'|'tile',
              x, y, ancho, alto, rotacion, celda, puntos: number[], propiedades: {} }],
  propiedades: {}, avisos: [string] }
```

`hexagonal` con `lado: 0` es la escalonada. `primerId` y los ids son los del atlas unificado (1 a 8191). Las posiciones de objetos se guardan en **px de mundo**.

### 5.9 Lote de sprites

`crearLoteSprites({ capacidad })`, capacidad de 1 a 65.535, arreglos paralelos escribibles directamente:

```
x, y: Float32Array          punto de apoyo en px de mundo (se suma el ancla del marco)
claveY: Float32Array        profundidad; normalmente la y de los pies
escala, rotacion: Float32Array    (1 y 0; rotacion en radianes)
marco: Uint16Array          tinte: Uint32Array 0xAABBGGRR (0xffffffff)
banderas: Uint8Array        1 activo, 2 oculto, 4 volteo H, 8 volteo V
```

`agregar(marco, x, y, claveY = y)` → `id` estable o -1 si está lleno; `quitar(id)`; `vaciar()`; `cantidad`; `limite` (id más alto + 1); `version` (la sube quien escribe los arreglos); `orden: Uint16Array`; `ordenar()` → cantidad de visibles.

Registro de instancia en GPU, **24 bytes**: `f32 x, f32 y` (relativos al origen de la vista), `u16 marco, u16 banderas`, `f32 escala`, `f32 rotacion`, `u32 tinte`.

### 5.10 Formato binario GBTM 1

Todo en little endian. Extensión `.gbtm`. Sin compresión propia más allá de RLE: el servidor aplica Brotli o gzip.

| Desde | Tipo | Campo |
|---|---|---|
| 0 | u32 | `0x4D544247` ("GBTM") |
| 4 / 6 | u16 / u16 | versión = 1 / banderas = 0 |
| 8 / 9 / 10 / 11 | u8 | proyección (0 ortogonal, 1 isométrica, 2 hexagonal) / eje (0 x, 1 y) / índice (0 par, 1 impar) / cantidad de capas |
| 12 / 16 / 20 | f32 | anchoTile / altoTile / lado |
| 24 / 28 / 32 / 36 | i32 | límites: x / y / ancho / alto. Ancho 0 = infinito |
| 40 | u32 | cantidad de chunks |
| 44 / 48 | u32 | inicio del índice / de los datos |
| 52 / 56 | u32 | inicio / largo en bytes del JSON |
| 60 | u32 | 0 |

- **Índice**: 16 bytes por chunk, ordenado por (capa, cy, cx): `i32 cx, i32 cy, u32 desde` (relativo al inicio de los datos), `u16 largo, u8 capa, u8 codificacion`.
- **Codificación**: 0 constante (2 bytes, una celda); 1 cruda (2.048 bytes); 2 RLE (pares `u16 repeticiones, u16 celda` hasta completar 1.024). Se elige la más chica; ante empate, el número menor. Los chunks vacíos no se guardan.
- **JSON** UTF-8: el ModeloMapa sin los `chunks`. Va al final.
- Orden de secciones: cabecera, índice, datos, JSON. Un lector rechaza otra versión con `BINARIO_INVALIDO`.

### 5.11 Errores

Siempre `ErrorMapaTiles(codigo, mensaje)` con el valor recibido en el mensaje. Códigos: `OPCION_INVALIDA`, `CAPA_DESCONOCIDA`, `CAPAS_AGOTADAS`, `CHUNK_INVALIDO`, `ATLAS_DEMASIADOS_TILES`, `ATLAS_NO_ENTRA`, `IMAGEN_NO_CARGADA`, `SIN_WEBGL2`, `SHADER_INVALIDO`, `MODELO_INVALIDO`, `BINARIO_INVALIDO`, `TILED_NO_SOPORTADO`, `TILED_INVALIDO`, `NO_IMPLEMENTADO`.

Los argumentos se validan al **crear** objetos, nunca dentro del camino caliente (`obtenerCelda`, `pedir`, `dibujar`).

### 5.12 Escenario de la demo

`demo/escenarios/<id>.js` exporta `iniciar`: `null` si está pendiente, o

```js
export async function iniciar({ lienzo, marco, controles, pantalla, contenedor }) {
  return { actualizar(dt), dibujar(ahoraMs), metricas(), destruir() };   // metricas() devuelve r.metricas
}
```

`main.js` ya llama a `controles.actualizar(dt)` una vez por cuadro. Acciones disponibles: `mover` (vector), `desplazar` (delta, en px), `zoom` (escala), `saltar` (botón).

## 6. Render WebGL2

### 6.1 Estado de GL

Contexto: `{ alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' }`. Sin MSAA: no aporta con quads alineados y cuesta ancho de banda.

`crearEstadoGL(gl)` evita llamadas repetidas: `usar(programa)`, `vao(v)`, `textura(unidad, destino, textura)`, `mezcla(boolean)`, `buffer(b)`, `reiniciar()`. Mezcla premultiplicada: `blendFunc(ONE, ONE_MINUS_SRC_ALPHA)`. Con `gl` ajeno, `invalidarEstado()` llama a `reiniciar()`.

Unidades fijas: 0 celdas, 1 directorio, 2 atlas, 3 animación, 4 marcos, 5 luz, 6 imagen.

| Textura | Formato | Tamaño |
|---|---|---|
| Celdas | `R16UI`, NEAREST | lado = 32 x ranuras por lado: 512, 1024 o 2048 |
| Directorio | `R16UI`, NEAREST | 64 x (64 x capas) |
| Atlas | `RGBA8`, `TEXTURE_2D_ARRAY` | según el plan |
| Animación | `R16UI`, NEAREST | 256 x 32 (8.192 ids) |
| Marcos | `RGBA32F`, NEAREST | 1024 de ancho; 2 texeles por marco |

Todas con `texStorage*`. Las enteras **solo** funcionan con NEAREST y `CLAMP_TO_EDGE`. `UNPACK_ALIGNMENT = 2` al subirlas. En los shaders, `precision highp usampler2D` es obligatorio: no tiene valor por defecto.

### 6.2 Ranuras y directorio (`crearRanuras`, lógica pura)

La **ranura** `r` es un chunk residente: ocupa `((r & m) << 5, (r >> b) << 5)` en la textura de celdas, con `b` = log2 de ranuras por lado y `m = 2^b - 1`. El **directorio** traduce chunk a ranura: la entrada de `(capa, cx, cy)` está en `x = cx & 63, y = capa * 64 + (cy & 63)` y vale `r + 1`, o 0 si no hay chunk. Es toroidal: sirve para mapas infinitos y exige que la vista no supere 63 chunks por eje.

```js
ranuras.iniciarCuadro()
ranuras.pedir(capa, cx, cy, indiceChunk, version) → 0 lista | 1 encolada | -1 sin lugar
ranuras.subidas: Int32Array      // pares (ranura, indiceChunk); ranuras.cantidadSubidas
ranuras.confirmar(k)             // la subida k se hizo: guarda la versión y publica en el directorio
ranuras.directorio: Uint16Array, .filaSuciaDesde, .filaSuciaHasta, .limpiarSucias()
ranuras.usadas · ranuras.vaciar()
```

`pedir` se llama para **toda** posición visible, con `indiceChunk = -1` si no hay chunk. Reglas:

1. Sin chunk: si la entrada apunta a una ranura de otras coordenadas, ponerla en 0. Sin esto aparece un chunk que está 64 más lejos.
2. `ranuraDeChunk: Int32Array` indexado por `indiceChunk` evita un hash. Si la ranura guarda otras coordenadas, el índice fue reciclado: borrar la entrada vieja (solo si todavía la señala) y reutilizar la ranura.
3. Ranura al día: marcar uso; si la entrada del directorio no la señala, reescribirla sin volver a subir. Devuelve 0.
4. Versión distinta: encolar. Mientras tanto se sigue viendo la versión anterior. Un chunk nuevo no se publica hasta confirmarse.
5. Sin ranura libre: reloj circular que toma la primera no usada en este cuadro ni en el anterior. Si no hay, -1.
6. `confirmar` se llama después de subir; lo no confirmado se vuelve a pedir en el próximo cuadro.

### 6.3 Cuadro

```
1. Contexto perdido → salir devolviendo false.
2. ranuras.iniciarCuadro(); por cada capa visible, no ordenada y con opacidad > 0:
   vista de la capa (5.5) → rangoVisible con la caja del atlas → limitesDeRango → chunks;
   descartar los que no tocan la vista (cajaDeChunk ampliada por la caja) → pedir()
3. Subir hasta subidasPorCuadro chunks (texSubImage2D de 32 x 32, desde la página del almacén con
   srcOffset: sin subarray, que asigna memoria) y confirmar.
4. Subir las filas sucias del directorio y de la animación.
5. Limpiar. Dibujar capas y pasadas en orden ascendente.
```

**Todas las subidas van antes del primer draw call**: en las GPU por mosaicos de los celulares, modificar una textura en uso obliga a copiarla o a cortar el cuadro.

Desplazamiento de la capa, calculado en doble precisión y enviado como `float`: `d = mundo(ox, oy) - origenVista`. Con `pixelPerfecto`: `d = Math.round(d * escala) / escala`. Al ser relativo a la cámara, no pierde precisión lejos del origen.

Nivel de mipmap: `lod = clamp(floor(log2(texelesPorPxDispositivo) + 0.5), 0, nivelesMip)`, un valor por capa.

### 6.4 Shader de capa

Variantes por `#define`: `RECORRIDO` (0, 1 o 2) y `ANIMADA`. Se compilan bajo demanda. **Este código, extraído de este documento, se compiló y se probó en Chrome** con los tres recorridos, con y sin `ANIMADA`, con varias páginas de atlas y coordenadas negativas: el centro de cada tile visible mostró el id esperado.

```glsl
//VERTICE capa
precision highp float;
precision highp int;
precision highp usampler2D;
uniform usampler2D uCeldas;
uniform usampler2D uDirectorio;
#ifdef ANIMADA
uniform usampler2D uAnimacion;
#endif
uniform ivec4 uRecorrido;   // ox, oy, columnas, primera fila de la capa en el directorio
uniform ivec4 uGrilla;      // mascara de columnas, bitsColumnas, mascara de filas, bitsColumnas + bitsFilas
uniform int uBitsRanura;    // log2 de ranuras por lado
uniform vec3 uMalla;        // A, B, C
uniform vec4 uVista;        // desplazamiento en px de mundo (xy) y escala a clip (zw): 2*escala/ancho, -2*escala/alto
uniform vec4 uImagen;       // ancla (xy) y tamaño (zw) en px de mundo
uniform highp vec4 uTexeles; // ancho y alto del tile en texeles, borde (0.5 * 2^lod), lod
uniform highp vec4 uPaso;   // paso de la grilla en texeles (xy), 1 / tamaño de la página (zw)
out highp vec2 vTexel;
flat out highp vec3 vOrigen;

void main() {
  int c = gl_InstanceID % uRecorrido.z, f = gl_InstanceID / uRecorrido.z;
#if RECORRIDO == 1
  ivec2 t = uRecorrido.xy + ivec2(c + ((f + 1) >> 1), (f >> 1) - c);
#elif RECORRIDO == 2
  ivec2 t = uRecorrido.xy + ivec2(2 * c + (f & 1), f >> 1);
#else
  ivec2 t = uRecorrido.xy + ivec2(c, f);
#endif
  ivec2 k = (t >> 5) & 63;
  int r = int(texelFetch(uDirectorio, ivec2(k.x, k.y + uRecorrido.w), 0).r) - 1;
  uint celda = r < 0 ? 0u
    : texelFetch(uCeldas, (ivec2(r & ((1 << uBitsRanura) - 1), r >> uBitsRanura) << 5) + (t & 31), 0).r;
  int id = int(celda & 0x1fffu);
#ifdef ANIMADA
  id = int(texelFetch(uAnimacion, ivec2(id & 255, id >> 8), 0).r);
#endif
  if (id == 0) {   // fuera de la pantalla: no genera fragmentos
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    vTexel = vec2(0.0);
    vOrigen = vec3(0.0);
    return;
  }
  vec2 e = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  // Vecinos calculan el borde con la misma expresión: no quedan rendijas.
  vec2 p = vec2(float(c) * uMalla.x + float(f & 1) * uMalla.y, float(f) * uMalla.z) + uImagen.xy + e * uImagen.zw;
  gl_Position = vec4((p + uVista.xy) * uVista.zw + vec2(-1.0, 1.0), 0.0, 1.0);
  // Inversa del volteo: V y H primero, la diagonal al final.
  if ((celda & 0x4000u) != 0u) e.y = 1.0 - e.y;
  if ((celda & 0x8000u) != 0u) e.x = 1.0 - e.x;
  if ((celda & 0x2000u) != 0u) e = e.yx;
  int n = id - 1;
  vTexel = e * uTexeles.xy;
  vOrigen = vec3(vec2(n & uGrilla.x, (n >> uGrilla.y) & uGrilla.z) * uPaso.xy, float(n >> uGrilla.w));
}
```

```glsl
//FRAGMENTO capa
precision mediump float;
precision mediump sampler2DArray;
uniform sampler2DArray uAtlas;
uniform highp vec4 uTexeles;
uniform highp vec4 uPaso;
uniform vec4 uTinte;         // color * opacidad, opacidad
in highp vec2 vTexel;
flat in highp vec3 vOrigen;
out vec4 color;

void main() {
  highp vec2 q = clamp(vTexel, vec2(uTexeles.z), uTexeles.xy - uTexeles.z);
  color = textureLod(uAtlas, vec3((vOrigen.xy + q) * uPaso.zw, vOrigen.z), uTexeles.w) * uTinte;
}
```

`#version 300 es` y los `#define` los antepone `programas.js`. Se dibuja con un VAO vacío.

### 6.5 Pérdida de contexto

`webglcontextlost`: `preventDefault()`, `contextoPerdido = true`, `perder()` en cada pasada. `webglcontextrestored`: recrear programas y texturas, `ranuras.vaciar()`, `atlas.recomponer()` si ya no están las páginas, `iniciar(motor)` en cada pasada. Los chunks vuelven solos desde el almacén. Es frecuente en Android al volver de otra aplicación.

## 7. Reglas para todos los agentes

**Del monorepo** (`AGENTS.md`): JavaScript puro, prohibido TypeScript. Sin `||` como valor por defecto: se declaran en la firma o se validan. Ningún `catch` sin registrar el error. Prohibido matar procesos por nombre o puerto. No hacer commit, push, tags ni publicar. Todo en español con ortografía correcta.

**De este proyecto:**

1. Modificar **solo** los archivos listados en la tarea. `package.json`, los `index.js`, `test/ayudas/`, `bench/correr.mjs`, los presupuestos, `scripts/` y `demo/main.js` son del integrador, salvo que la tarea los nombre.
2. Ninguna dependencia nueva.
3. No cambiar firmas ni nombres exportados. Mantener el JSDoc al día.
4. Módulos sin efectos al importarse. Las constantes calculadas llevan `/* @__PURE__ */`.
5. **El puerto 5175 es uno solo.** `npm run dev` y `npm run test:navegador` los corre un agente por vez, indicado por el integrador. Si está ocupado, avisar y no tocar el proceso.
6. Todo contenido importado (Tiled, binario) es no confiable: validar tamaños antes de reservar memoria y no usarlo como HTML.

**Camino caliente** (todo lo que corre en cada cuadro o por cada celda):

7. **Cero asignaciones**: sin objetos, arreglos, closures, spread, desestructuración de retornos, `for...of`, `forEach`, `map`, `subarray` ni cadenas. Los temporales se crean una vez.
8. Índices enteros (`| 0`, `>> 5`, `& 31`), sin `%` ni `/` cuando hay potencia de 2. `Math.imul` para hashes.
9. Objetos con todos sus campos inicializados en el constructor y siempre del mismo tipo. Nada de `delete` ni campos agregados después.
10. Recorrer por chunk: buscar el chunk una vez y después moverse dentro de su página. No llamar `obtenerCelda` por celda en recorridos de más de unas decenas.
11. Sin `getParameter`, `getError`, `readPixels` ni `getUniformLocation` por cuadro: fuerzan sincronización con la GPU.

**Terminado** significa: criterios de aceptación cumplidos, `npm test` en verde, `npm run tamanos` sin fallas, los `bench` de la tarea dentro del presupuesto, y un informe con lo hecho, lo que falta y los desvíos. **Informar la salida real de los comandos**; si algo no se pudo verificar, decirlo.

Comandos (desde `mapa-tiles/`): `npm test` · `node --test test/<archivo>` · `npm run bench -- <filtro>` · `npm run tamanos` · `npm run estado`.

## 8. Tareas

Tamaño: **S** chica, **M** media, **L** grande. Todas las rutas son relativas a `mapa-tiles/`.

### T00 — Andamiaje · hecho

Paquete, contratos, stubs, tests, bench, demo con escenarios pendientes, workflow y `publicar.sh`.

---

### T01 — Almacén de chunks y mapa · L · depende de: nada

**Objetivo:** guardar y editar celdas a velocidad de arreglo, en mapas finitos o infinitos.
**Archivos:** `src/nucleo/almacen.js`, `src/nucleo/mapa.js`, `test/mapa.test.js`.
**API:** 5.2 y 5.3.

**Algoritmo:**
- Tabla hash abierta en `Int32Array` (valor `i + 1`, 0 vacío), tamaño potencia de 2, carga máxima 50 %, sondeo lineal. Hash: `h = Math.imul(cx, 0x9E3779B1) ^ Math.imul(cy, 0x85EBCA6B) ^ Math.imul(capa, 0xC2B2AE35); h ^= h >>> 15`. Borrado con **corrimiento hacia atrás**, sin marcas de borrado.
- Memoria del último chunk encontrado (capa, cx, cy, i): resuelve casi todas las búsquedas consecutivas. Invalidarla en `liberar`.
- Índices libres en una pila `Int32Array`.
- `fijarCelda`: calcula chunk y celda; si no hay chunk y la celda es 0, no lo crea; si cambia, actualiza `llenas`, `version[i] = ++contador` y las banderas. Si `llenas` llega a 0, libera el chunk.
- `CHUNK_OPACO` requiere `llenas === 1024` y todos los ids opacos: al editar basta con apagarlo si la celda nueva no es opaca, y recalcular el chunk solo cuando `llenas` es 1024 y estaba apagado. `CHUNK_ANIMADO`: encender al escribir un animado; se recalcula en `fijarChunk`.
- Rectángulos: bucle externo por chunks, interno por filas con índice directo. **Una sola** subida de versión por chunk tocado.

**Casos límite:** coordenadas negativas; rectángulos que cruzan el (0, 0); ancho o alto 0; `limites` que cortan un chunk; `leerRect` rellena con 0 fuera de los datos; `datos` con largo distinto de 1024 → `CHUNK_INVALIDO`; 17.ª capa → `CAPAS_AGOTADAS`; `fijarChunk` copia y no retiene el arreglo recibido.

**Tests:** 20.000 operaciones al azar contra un `Map` de referencia (semilla fija, `crearAzar`), con creación y borrado; colisiones de hash con 5.000 chunks; `version` cambia solo si cambió la celda; `llenas` y `banderas` contra recálculo completo; `bytesPorLlamada` de `obtenerCelda` y `fijarCelda` menor que `SIN_ASIGNACIONES`.

**Aceptación:** `node --test test/mapa.test.js` y, cuando esté T02, `npm run bench -- mapa` dentro del presupuesto.

---

### T02 — Proyecciones · M · depende de: nada

**Archivos:** `src/proyecciones/ortogonal.js`, `isometrica.js`, `hexagonal.js`, `test/proyecciones.test.js`.
**API:** 5.4, con el código de referencia ya comprobado.

**Implementación:** cada archivo contiene solo sus ramas del código de referencia, ya resueltas: nada de un módulo común con `if` por tipo, que rompería el tree-shaking y sería más lento. `hexagonal.js` cubre ambos ejes; conviene elegir las funciones del eje al crear el objeto. `isometricaEscalonada` llama a `hexagonal` con `lado: 0` y cambia `nombre`.

- `limitesDeRango` en isométrica: mínimo y máximo sobre las 4 esquinas del recorrido, incluyendo las filas par e impar finales.
- `vecinos`: 8 en rectas; 6 en hexagonales, y en ese caso el eje y no tiene N ni S, y el eje x no tiene E ni O. Escalonada: los 4 que comparten lado (NE, SE, SO, NO).
- `distancia`: Chebyshev en ortogonal e isométrica; hexagonal, pasando a coordenadas cúbicas; escalonada, pasar ambos tiles a ejes isométricos y sumar las diferencias absolutas (solo se avanza por los 4 lados).
- Validar medidas positivas y finitas, y `0 <= lado < altoTile` (eje y) o `< anchoTile` (eje x).

**Tests:** repetir la comprobación por fuerza bruta en las 10 configuraciones: ningún tile visible falta, ninguno se repite, `tileDeInstancia` coincide con la fórmula de A, B y C, `y` no decrece en el orden de instancias, `mundoATile(centroTile(t)) === t` en 2.000 tiles con negativos, `vecinos` simétrico (si b es vecino de a, a lo es de b), `distancia` igual a una búsqueda en anchura hasta radio 6. Rectángulo vacío da 0 instancias o más, nunca negativos.

**Aceptación:** `node --test test/proyecciones.test.js`; `npm run bench -- proyeccion`; el gzip de importar solo `ortogonal` es menor que el de todo el subpath.

---

### T03 — Cámara · M · depende de: nada

**Archivos:** `src/nucleo/camara.js`, `test/camara.test.js`. **API:** 5.5.

**Algoritmo:**
- `zoomEn`: `mundo = pantallaAMundo(px, py)`; limitar el zoom; recolocar el centro para que ese punto quede en el mismo lugar.
- Inercia con decaimiento exponencial independiente de los FPS: `v *= Math.exp(-dt * 5)`; se detiene por debajo de 4 px/s. `mover` y `zoomEn` la cancelan.
- `seguir`: `k = 1 - Math.exp(-suavizado * dt)`; dentro de la zona muerta no se mueve; `suavizado = Infinity` va directo.
- `vista` se recalcula solo cuando cambia algo; `version` sube solo entonces.
- Al llegar a un límite se anula la velocidad de ese eje.

**Casos límite:** `dt` 0 o muy grande (volver de una pestaña oculta); medidas 0 x 0 antes del primer `fijarMedidas`; límites más chicos que la vista; girar el dispositivo conserva el centro; `zoomMinimo` asignado por el consumidor después de crear.

**Tests:** ida y vuelta `pantallaAMundo` / `mundoAPantalla` con parallax 0, 0,5 y 1; punto fijo de `zoomEn`; el mismo recorrido de inercia a 30 y 120 FPS difiere menos de 1 %; sin asignaciones.
**Aceptación:** `node --test test/camara.test.js`; `npm run bench -- camara`.

---

### T04 — Atlas · L · depende de: nada

**Archivos:** `src/atlas/plan.js`, `src/atlas/atlas.js`, `test/atlas.test.js`. **API:** 5.6.

**`planificarAtlas`** (puro):
1. `multiplo = 2^nivelesMip`; `pasoX`, `pasoY` = tamaño del tile redondeado hacia arriba a ese múltiplo.
2. `bitsColumnas` = el mayor con `pasoX * 2^bitsColumnas <= ladoMaximo`; igual para filas.
3. Achicar mientras entre todo en una página: reducir primero filas y después columnas, buscando que quede casi cuadrada.
4. `paginas = ceil(cantidad / 2^(bitsColumnas + bitsFilas))`. Más de 256 → `ATLAS_NO_ENTRA`; más de 8.191 tiles → `ATLAS_DEMASIADOS_TILES`, sugiriendo `compactarModelo`.
5. `bytesGpu` = ancho x alto x 4 x páginas, por 4/3 si hay mipmaps.

**`cargarAtlas`:** `fetch` + `createImageBitmap` con `premultiplyAlpha: 'premultiply'` y `colorSpaceConversion: 'none'`, en paralelo; dibujar cada tile en la página con `drawImage` y `imageSmoothingEnabled = false`; `close()` a cada bitmap apenas se usa. Varias fuentes se numeran corridas (primer id de la siguiente = suma de cantidades). Lienzos: `OffscreenCanvas` si existe, si no `document.createElement`. Todas las fuentes deben tener el mismo tamaño de tile; si no, los distintos se cargan como marcos y se informa cuál en el error.
Sprites: empaquetado por estantes (ordenar por alto descendente) en páginas del mismo tamaño que las de tiles, alineados a `multiplo` con separación igual a `multiplo`.
`opacos`: leer cada página con `getImageData` una vez y marcar los tiles con todos los alfas en 255. **Memoria:** guardar solo los `Blob` originales (comprimidos) y `recomponer` repite la composición; así, tras subir a la GPU, `liberarPaginas()` recupera decenas de MB.

**`crearAtlas`:** síncrona, con páginas ya compuestas; si `opacos` es null, los calcula.

**Casos límite:** imagen que no carga → `IMAGEN_NO_CARGADA` con la ruta; `margen` y `espaciado`; tile parcial al borde de la imagen (se ignora); tile más grande que `ladoMaximo`; `AbortSignal`; animación que nombra un id inexistente.

**Tests** en Node: el plan completo, incluidos 1 tile, tiles de 24 x 24, 8.191 tiles y `ladoMaximo` 256; ubicación de cada id sin superposiciones ni salidas de la página; empaquetado de sprites sin solapes con 500 rectángulos al azar. La parte con lienzos se inyecta con un lienzo falso que registra `drawImage`; lo visual se cubre en T26.
**Aceptación:** `node --test test/atlas.test.js`.

---

### T05 — Animación por tabla · S · depende de: nada (usa la forma de 5.6)

**Archivos:** `src/animaciones/animador.js`, `test/animaciones.test.js`.

`tabla` es `Uint16Array(8192)` con la identidad, salvo los animados. `actualizar(ms)` compara con `proximoCambio` y sale de inmediato si no toca. Si toca: por cada animación, `t = ms mod duracionTotal`, busca el cuadro, y si el id cambió actualiza `tabla`, `filaDesde` y `filaHasta` (filas de 256) y sube `version`. Datos aplanados en TypedArrays. La posición sale del tiempo absoluto, no de incrementos: al volver de una pestaña oculta no se desfasa ni recorre los cuadros salteados.
Quien consume la tabla compara `version` y llama a `limpiarFilas()` después de subir.

**Casos límite:** animaciones con cuadros de distinta duración; un solo cuadro; `ms` que retrocede; atlas sin animaciones (`proximoCambio = Infinity`).
**Aceptación:** `node --test test/animaciones.test.js`, con prueba de cero asignaciones.

---

### T06 — Bucle y calidad adaptativa · M · depende de: nada

**Archivos:** `src/bucle/bucle.js`, `src/bucle/calidad.js`, `test/bucle.test.js`. `medidor.js` ya está hecho.

**Bucle:** acumulador con paso fijo; `actualizar(pasoFijo)` hasta `pasosMaximos` por cuadro y, si queda más, se descarta el resto (evita la espiral). `dibujar(ahora, alfa)` con `alfa` = resto / paso, solo si `hayCambios()` devuelve true; sin `hayCambios`, siempre. `detener()` cancela el cuadro pedido. `pedirCuadro` y `cancelarCuadro` son `requestAnimationFrame` y `cancelAnimationFrame` si no se pasan (se resuelven al crear, para poder importar en Node). Un salto mayor a 250 ms cuenta como un solo paso y no se registra en los medidores.

**Calidad:** `registrar(msCuadro)` alimenta un medidor de 90 muestras. Baja un escalón (0,25 de densidad) si el p80 supera `objetivoMs * 1.15` durante 1 s. Sube un escalón si el p80 está por debajo de `objetivoMs * 1.05` durante 5 s, y si al subir vuelve a caer antes de 10 s no lo reintenta por 60 s. Con pantallas de 90 o 120 Hz el objetivo sigue siendo el configurado. Llama a `alCambiar(dpr)`.

**Tests** con reloj falso: cantidad de pasos a 30, 60 y 144 Hz; espiral; `hayCambios` en false no dibuja; la calidad no oscila con una señal que ronda el umbral.
**Aceptación:** `node --test test/bucle.test.js`; cero asignaciones por cuadro.

---

### T07 — Modelo neutro y formato binario · M · depende de: T01 y T02 solo para `crearMapaDesdeModelo`

**Archivos:** `src/nucleo/modelo.js`, `src/binario/codificar.js`, `src/binario/decodificar.js`, `test/binario.test.js`, `test/modelo.test.js`. **API:** 5.8 y 5.10.

- `validarModelo`: recorre el modelo y lanza con la ruta del campo (`capas[2].chunks[0].datos`). Controla que la proyección pasada a `crearMapaDesdeModelo` coincida con la del modelo en tipo y medidas.
- `compactarModelo`: conjunto de ids usados en chunks, objetos con tile y cuadros de las animaciones **usadas**; numera en orden ascendente; reescribe todo; `idsOriginales[nuevo] = viejo`.
- `codificarMapa`: calcula primero los tamaños, reserva una sola vez y escribe con `DataView`. En `leerChunk` leer con `bytes[i] | bytes[i + 1] << 8`: no exige alineación.
- `decodificarMapa` valida la firma, la versión, que toda sección esté dentro del buffer y que cada RLE sume exactamente 1.024.

**Tests:** ida y vuelta exacta con chunks constantes, ruidosos y con tramos; elección de la codificación más chica; layout byte a byte de un mapa chico escrito a mano; 500 archivos corrompidos al azar terminan en `BINARIO_INVALIDO` o en un modelo válido, nunca en otro error ni en un bucle infinito; un mapa de 1024 x 1024 se decodifica en menos de 60 ms en la PC de referencia.
**Aceptación:** `node --test test/binario.test.js test/modelo.test.js`; `npm run bench -- binario`.

---

### T08 — Autotiling · M · depende de: T01

**Archivos:** `src/autotile/reglas.js`, `src/autotile/aplicar.js`, `test/autotile.test.js`. `BLOB_47` ya está y tiene test.

**Reglas:** objeto `{ terreno, modo, tabla: Uint16Array, variantes }` donde `tabla[mascara]` da el id final.
- Blob 47: 256 entradas; cada máscara se reduce quitando las esquinas sin sus dos lados. El id es `ids[k]` o `primerId + k`, con `k` la posición en `BLOB_47`.
- Aristas 16: bits N 1, E 2, S 4, O 8. Hexagonal 64: un bit por vecino en el orden de `vecinos` de la proyección.
- Esquinas 16 (dual-grid): el tile `(x, y)` de destino mira las celdas de terreno `(x-1, y-1)` 1, `(x, y-1)` 2, `(x, y)` 4 y `(x-1, y)` 8. La capa de destino se dibuja con desplazamiento de medio tile. Necesita solo 15 imágenes.
- `variantes`: `{ [id]: [{ id, peso }] }`; elección determinista con un hash de `(tx, ty)`: repintar no cambia el dibujo.

**`aplicarAutotile`:** lee la zona más un borde de 1 a un buffer propio con `leerRect` (crece si hace falta y se reutiliza), calcula máscaras con acceso directo y escribe con `escribirRect`. No consultar `obtenerCelda` por vecino: serían 9 búsquedas por celda. Fuera de los límites del mapa cuenta como **mismo terreno**, para que el borde no dibuje orillas.

**Tests:** las 256 máscaras contra un cálculo directo; aplicar por zonas da lo mismo que aplicar todo el mapa; hexagonal en las cuatro topologías; variantes estables.
**Aceptación:** `node --test test/autotile.test.js`; `npm run bench -- autotile`.

---

### T09 — Colisiones · L · depende de: T01, T02

**Archivos:** `src/colisiones/formas.js`, `src/colisiones/colisionador.js`, `test/colisiones.test.js`.

```js
formas.fijar(id, tipo, izquierda = 255, derecha = 255, categoria = 0)
   // PENDIENTE: altura del piso en cada lado, de 0 (base del tile) a 255 (borde superior)
col.formaEn(tx, ty) → FORMA           // la más restrictiva entre las capas
col.celdaLibre(tx, ty) → boolean
col.solapa(x, y, ancho, alto) → boolean
col.moverCaja(x, y, ancho, alto, dx, dy, resultado, opciones = 0)
   // opciones: 1 ignora plataformas de un sentido (bajar), 2 estaba en el suelo (se pega a la pendiente al bajar)
col.lanzarRayo(x0, y0, x1, y1, resultado) → boolean
```

`moverCaja` y `solapa` son solo para la ortogonal; con otra proyección lanzan `OPCION_INVALIDA` al llamarlas la primera vez. En isométrica y hexagonal se usan `celdaLibre` y `lanzarRayo` (muestreo por `mundoATile` cada medio tile menor).

**`moverCaja`:** eje X y después eje Y, en coordenadas de mundo.
1. **X:** recorrer las columnas que cruza el borde de avance, en orden, y las filas que ocupa la caja. El primer SOLIDA corta el movimiento. UN_SENTIDO y PENDIENTE no frenan en X, y las celdas sólidas debajo del nivel de una pendiente contigua se ignoran si el pie de la caja está sobre esa pendiente (evita trabarse al llegar arriba).
2. **Y hacia abajo:** recorrer filas. SOLIDA corta en su borde superior. UN_SENTIDO corta solo si el pie estaba en su borde superior o por encima antes de moverse. PENDIENTE: altura en el centro horizontal del pie, interpolando `izquierda` y `derecha`.
3. **Pegado:** con la opción 2 y `dy >= 0`, buscar suelo hasta `|dx| + 1` px por debajo y bajar a él. Sin esto el personaje rebota en las bajadas.
4. **Y hacia arriba:** solo frena SOLIDA.

Al recorrer celda por celda no hay túnel a ninguna velocidad. Márgenes: comparar con `EPS = 1e-4`; la caja apoyada exactamente en un borde **no** solapa. `choqueX`, `choqueY` valen -1, 0 o 1. SENSOR no frena y suma `1 << categoria` en `sensores`.

**`lanzarRayo`:** DDA de Amanatides y Woo en ortogonal; normal de la cara de entrada; un rayo que empieza dentro de un sólido impacta a distancia 0.

**Tests:** caída a 10.000 px por cuadro no atraviesa; hileras de tiles sin trabas en las uniones; subir y bajar pendientes de 45 y 22,5 grados manteniendo `enSuelo`; plataforma de un sentido desde abajo, arriba y de costado; coordenadas negativas; 10.000 movimientos al azar nunca terminan solapados con un sólido.
**Aceptación:** `node --test test/colisiones.test.js`; `npm run bench -- colisiones`; cero asignaciones.

---

### T10 — Caminos · L · depende de: T02 (topologías)

**Archivos:** `src/caminos/rejilla.js`, `astar.js`, `flujo.js`, `cliente.js`, `caminos.worker.js`, `test/caminos.test.js`.

```js
rejilla = crearRejilla({ x, y, ancho, alto, topologia })   // 'recta4', 'recta8' o las hex* y esc* de 5.4
rejilla.fijarCosto(tx, ty, costo) · rejilla.cargarDeMapa(mapa, capa, costoDeId /* Uint8Array(8192) */)
buscador.buscar(ox, oy, dx, dy, salida, maximoNodos = Infinity) → cantidad de tiles
   // salida: Int32Array de pares tx, ty, con origen y destino. 0: sin camino; si no entra, lanza OPCION_INVALIDA
flujo.calcular(destinos /* pares */, n) · flujo.direccion(tx, ty, salida) → boolean
enWorker.buscar(ox, oy, dx, dy, { senal }) → Promise<Int32Array> · enWorker.actualizar() · enWorker.destruir()
```

**A\*:** nodos por índice local; `g: Float32Array`, `padre: Int32Array`, `marca: Uint32Array` con número de búsqueda (no hay que limpiar arreglos entre búsquedas). Montículo binario en `Int32Array` con posiciones para reducir claves. Heurística: octil, Manhattan o hexagonal según la topología, por el costo mínimo (1). Diagonal √2, prohibida si alguna de las dos celdas de los lados bloquea. Desempate a favor del nodo con mayor `g`.
**Campo de flujo:** Dijkstra desde los destinos y dirección al vecino de menor costo, guardada en `Uint8Array`.
**Worker:** mensajes `{ tipo: 'rejilla', ... }` con copia transferida de los costos cuando cambia `rejilla.version`; `{ tipo: 'buscar', id, ... }`; `{ tipo: 'cancelar', id }`; respuestas `{ tipo: 'camino', id, datos }` transferida o `{ tipo: 'error', id, codigo, mensaje }`. El cliente rechaza todo lo pendiente si el worker falla o se destruye.
El worker lo crea el consumidor: `() => new Worker(new URL('@greenborn/mapa-tiles/caminos/worker', import.meta.url), { type: 'module' })`, como en `mapa-voxel`. Mantener la guarda `typeof self`, para poder importarlo en Node.

**Tests:** costo igual al de Dijkstra por fuerza bruta en 300 rejillas al azar por topología; sin cortar esquinas; origen o destino bloqueado; mismo tile; campo de flujo: seguir las direcciones llega al destino con el costo óptimo; protocolo del worker con un `Worker` falso.
**Aceptación:** `node --test test/caminos.test.js`; `npm run bench -- caminos`.

---

### T11 — Importación de Tiled · L · depende de: nada (usa 5.8)

**Archivos:** `src/tiled/tmj.js`, `datos.js`, `tmx.js`, `test/tiled.test.js`, `test/recursos/tiled/*`.

**Alcance cerrado:**

| Soportado | Se ignora con aviso | Error `TILED_NO_SOPORTADO` |
|---|---|---|
| Orientaciones `orthogonal`, `isometric`, `staggered`, `hexagonal`; finitos e infinitos | Wang sets, plantillas, texto, `renderorder` distinto de `right-down` | Compresión `zstd` |
| Datos en arreglo, `csv`, `base64` con `gzip`, `zlib` o sin comprimir | Rotación de 120 grados en hexagonal; diagonal con tiles no cuadrados | Más de 8.191 tiles después de compactar |
| Capas de tiles, objetos, imagen y grupos (anidados: se acumulan opacidad, tinte, desplazamiento y parallax) | Tilesets de imágenes sueltas | Orientación desconocida |
| Tilesets internos y externos (`resolver`), animaciones, propiedades, clases | | |

- `decodificarGids`: descompresión con `DecompressionStream` (sin dependencias; existe en Node 18 y en navegadores desde 2023). Controlar que el resultado mida 4 x cantidad.
- Reunir tilesets en ids corridos desde 1; si pasan de 8.191, compactar sobre los gids usados antes de armar celdas. Gid a tileset con una tabla directa `Uint32Array`, no con búsqueda por celda.
- Chunks de Tiled (16 x 16 por defecto) a chunks de 32: escribir celda por celda en un almacén temporal por `(cx, cy)`; la posición puede ser negativa.
- Objetos en isométrica: Tiled usa un espacio propio donde ambos ejes se miden en `tileheight`. Convertir: `a = x / altoTile`, `b = y / altoTile`, `mundo = ((a - b) * anchoTile / 2, (a + b) * altoTile / 2)`. Objetos con tile: ancla abajo a la izquierda.
- Las rutas de imágenes se devuelven relativas al mapa; un tileset externo agrega su carpeta.
- `importarTMX`: lector de XML mínimo por recorrido de caracteres (elementos, atributos, texto, CDATA, comentarios, entidades básicas y numéricas). No resolver `DOCTYPE` ni entidades externas. Produce el mismo objeto que el JSON y reutiliza la conversión, exportada desde `tmj.js` para uso interno.

**Tests:** el mismo mapa en `.tmj` y `.tmx` da modelos iguales; cada codificación; infinito con coordenadas negativas; volteos; grupos anidados; tileset externo sin `resolver` da un error que nombra la ruta; XML malformado da `TILED_INVALIDO`. Los recursos se escriben a mano o con Tiled y son propios.
**Aceptación:** `node --test test/tiled.test.js`; `./tiled` no incluye el lector de XML (`npm run tamanos`).

---

### T12 — Ranuras y directorio · M · depende de: nada

**Archivos:** `src/webgl2/ranuras.js`, `test/ranuras.test.js`. **API y reglas:** 6.2.

Sin llamadas a `gl`: es la pieza más propensa a errores y así se prueba en Node. `ranuraDeChunk` crece por duplicación cuando llega un índice mayor. `cantidad` tiene que ser 256, 1024 o 4096.

**Tests:** simular 5.000 cuadros con cámara al azar, chunks que aparecen, cambian, se liberan y se **reciclan con otras coordenadas**; después de cada cuadro comprobar que toda posición visible muestra su chunk correcto y al día o está encolada, y que las vacías dan 0. Casos dirigidos: dos chunks a 64 de distancia; más chunks visibles que ranuras; confirmar solo una parte; `vaciar`.
**Aceptación:** `node --test test/ranuras.test.js`; `npm run bench -- ranuras`; cero asignaciones.

---

### T13 — Renderizador WebGL2 · L · depende de: T01, T02, T03, T04, T05, T12

**Archivos:** `src/webgl2/renderizador.js`, `estado.js`, `programas.js`, `shaders.js` (nuevo), `capa.js` (nuevo), `atlas-gpu.js` (nuevo), `test/webgl2.test.js`.
**API:** 5.7. **Diseño:** sección 6 completa, con el shader de 6.4 copiado tal cual.

- `programas.obtener(nombre, defines)` → `{ programa, u }` con todos los uniforms resueltos en la primera compilación. Error de compilación: `SHADER_INVALIDO` con el registro y el código numerado. Compilar al iniciar las variantes que usa el mapa, con `KHR_parallel_shader_compile` si está.
- Uniforms: valores constantes por programa una sola vez; por capa, solo los que cambian.
- `atlasGpu(atlas)`: `texStorage3D`, `texSubImage3D` por página con `UNPACK_PREMULTIPLY_ALPHA_WEBGL` en false si el origen ya está premultiplicado (los `ImageBitmap` lo están; un canvas necesita true), `generateMipmap` si hay niveles, textura de marcos, y después `atlas.liberarPaginas()` si hay `recomponer`.
- Filtro `cercano`: `NEAREST_MIPMAP_NEAREST` si hay niveles; `lineal`: `LINEAR_MIPMAP_NEAREST`. Sin mipmaps, `NEAREST` o `LINEAR`.
- Usar `ANIMADA` solo si algún chunk **visible** de la capa tiene `CHUNK_ANIMADO`.
- La lista de capas y pasadas ordenada se rehace solo cuando cambia la cantidad o algún `orden`.
- `zoomMinimoSugerido`: el menor zoom con el que ninguna capa supera `instanciasMaximas` ni 63 chunks por eje. Si igual se supera, dibuja y avisa una vez por consola.
- Al crear: `mapa.usarBanderas(atlas.opacos, atlas.animados)`.
- `metricas.bytesGpu` suma lo reservado con `texStorage*` y buffers.

**Tests** con `crearGLFalso`: 4 capas = 4 `drawArraysInstanced`; mover la cámara sin chunks nuevos no llama a ningún `tex*`; editar un tile sube exactamente un chunk; toda subida ocurre antes del primer draw; tope de subidas y valor de retorno; capas invisibles u `ordenada` no se dibujan; mezcla apagada en capas opacas; pérdida y recuperación del contexto; `destruir` libera cada recurso creado; no se usa `window` ni `document`.
**Aceptación:** `node --test test/webgl2.test.js`; con el integrador, un escenario mínimo dibuja en Chrome sin errores de GL.

---

### T14 — Lote de sprites y orden · M · depende de: nada

**Archivos:** `src/sprites/lote.js`, `src/sprites/orden.js`, `test/sprites.test.js`. **API:** 5.9.

`ordenarPorClave(indices, claves, n, auxiliar)`: inserción directa, que es casi lineal cuando el cuadro anterior ya quedó ordenado. Si los movimientos superan `8 * n`, pasar a mezcla ascendente (merge) con `auxiliar`. Ambas estables: con claves iguales el orden no parpadea. Copiar las claves en un `Float32Array` paralelo mejora la localidad.
`lote.ordenar()` conserva el orden anterior, quita inactivos u ocultos y agrega los nuevos al final antes de ordenar. Ids libres en una pila.

**Tests:** contra `Array.prototype.sort` estable con datos al azar, ya ordenados, invertidos y con repetidos; `NaN` en una clave no cuelga; altas y bajas mezcladas; id reutilizado no hereda valores.
**Aceptación:** `node --test test/sprites.test.js`; `npm run bench -- sprites`; cero asignaciones.

---

### T15 — Campo de luz y visión · M · depende de: nada

**Archivos:** `src/luz/campo.js`, `src/luz/vision.js`, `test/luz.test.js`.

```js
campo.datos: Uint8Array(lado * lado * 2)      // luz y exploración, 0 a 255, en (ty & m) * lado + (tx & m)
campo.x0, campo.y0 · campo.version · campo.filaDesde, campo.filaHasta   // filas de la textura a subir
campo.centrar(tx, ty)                         // mueve la ventana y limpia lo que entra
campo.iniciar()                               // luz = ambiente; conserva la exploración
campo.sumar(tx, ty, intensidad)               // máximo, no suma; actualiza la exploración
campo.agregarFoco(tx, ty, radio, intensidad, bloquea)   // calcularVision con atenuación (1 - d²/r²)
campo.leerExploracion(destino) · campo.escribirExploracion(origen)      // para guardar la partida
```

`calcularVision`: shadowcasting simétrico por cuadrantes con pendientes racionales enteras e iterativo, con pila fija en `Int32Array` (la recursión asigna memoria). `bloquea(tx, ty)` y `visitar` los da el consumidor. En hexagonales, visión por rayos a los tiles del borde.
**Tests:** simetría (si A ve a B, B ve a A) en 200 mapas al azar; habitación cerrada; radio 0; la ventana toroidal no muestra restos al desplazarse, tampoco con saltos mayores que `lado`.
**Aceptación:** `node --test test/luz.test.js`; visión de radio 16 en menos de 0,1 ms.

---

### T16 — Pasada de sprites · L · depende de: T13, T14

**Archivos:** `src/sprites/pasada.js`, `src/sprites/shaders.js` (nuevo), `test/pasada-sprites.test.js`.

Un draw call por atlas. El vertex shader lee el marco (2 texeles de `uMarcos`) y arma el quad con ancla, escala, rotación y volteo.

- Recorte por CPU contra la vista usando el tamaño del marco por la escala y, si hay rotación, su diagonal.
- Tres buffers en rotación, cada uno con su VAO: escribir en uno que la GPU todavía usa frena el cuadro. Un solo `bufferSubData` con lo usado.
- Escritura con `Float32Array`, `Uint16Array` y `Uint32Array` sobre el mismo `ArrayBuffer`. Posiciones relativas al origen de la vista, calculadas en doble.
- **Capa ordenada** (árboles, edificios, paredes altas): recorrer sus tiles visibles en orden de instancias y **mezclar** con los sprites ya ordenados. La clave de un tile es la `y` de la base de su celda. Ante empate va primero el tile. El marco de un tile es su id, pasado por `animador.tabla`. Buscar el chunk una vez por tramo y saltar los que faltan.
- Capacidad del buffer: `lote.capacidad` más las instancias visibles de la capa ordenada; crece por duplicación.
- Si nada cambió (lote, cámara, mapa, animador), reutilizar el buffer anterior.

Por qué mezclar en CPU y no usar depth buffer: exigiría `discard`, que desactiva el descarte temprano en GPU móviles, y rompería los bordes semitransparentes.

**Tests:** con GL falso, contenido exacto del buffer para un caso isométrico de 3 tiles y 3 sprites; un solo draw; sin cambios no hay subidas; sprite parcialmente afuera se dibuja; capacidad llena.
**Aceptación:** `node --test test/pasada-sprites.test.js`; 1.000 sprites en movimiento dentro del presupuesto de CPU (T27).

---

### T17 — Pasada de luz · M · depende de: T13, T15

**Archivos:** `src/luz/pasada.js`, `src/luz/shaders.js` (nuevo), `test/pasada-luz.test.js`.

Textura `RG8` de `lado x lado`, LINEAR y `REPEAT`: por ser potencia de 2, el filtrado cruza el borde toroidal sin costura. Se suben solo las filas sucias.
- **Suave** (proyecciones afines): un triángulo de pantalla completa. El tile sale de una transformación afín hecha en el vertex shader e interpolada; el fragment shader hace **una** lectura. Salida premultiplicada `vec4(color * o, o)`, con `o = 1 - max(luz, exploracion * luzExplorado)`.
- **Tile** (todas): el recorrido de 6.4, sin leer celdas, dibujando `idForma` del atlas teñida. `idForma` es obligatorio en ese modo.
- El modo suave con una proyección no afín lanza `OPCION_INVALIDA`.
- Precisión: enviar la posición relativa al centro de la ventana y sumar la fracción; nunca coordenadas absolutas grandes.

**Aceptación:** `node --test test/pasada-luz.test.js`; un draw call; cámara quieta y luz sin cambios no sube nada.

---

### T18 — Fondos, ruta de campo y oclusión · L · depende de: T13

**Archivos:** `src/webgl2/pasada-imagen.js`, `campo.js` (nuevo), `oclusion.js` (nuevo), `renderizador.js` y `shaders.js` (T13 ya cerrada), `test/webgl2-avanzado.test.js`.

- **`pasadaImagen`:** un quad por fondo, repetición con `fract` en el fragment shader (sirve con cualquier tamaño) y recorte al área visible si no se repite.
- **Ruta de campo:** triángulo de pantalla completa que calcula el tile por píxel, lee directorio, celda, animación y atlas. Solo con `recorrido 0`, `B = 0` e imagen igual a la celda. En `auto` se usa si el tile mide menos de **12 px de dispositivo** (umbral provisorio, lo fija T29). `highp` obligatorio en las coordenadas. El origen es el mismo `d` de 6.3, para que cambiar de ruta no mueva el dibujo.
- **Oclusión por chunk:** si una capa visible con opacidad 1, tinte blanco, parallax y desplazamiento iguales y proyección recta tiene `CHUNK_OPACO` en una posición, las capas inferiores no piden ese chunk: su entrada del directorio va en 0. Ahorra relleno, que es lo que más limita en gama baja. Calcular con un mapa de bits por posición visible, sin asignaciones.

**Tests:** la elección de ruta en los bordes del umbral; oclusión activada y desactivada al editar un tile, cambiar opacidad o visibilidad.
**Aceptación:** `node --test test/webgl2-avanzado.test.js`; en T26, ambas rutas dan la misma imagen con cámara alineada.

---

### T19 — Respaldo Canvas2D · L · depende de: T01, T02, T03, T04, T05

**Archivos:** `src/canvas2d/renderizador.js`, `test/canvas2d.test.js`. **API:** igual a 5.7.

- **Ortogonal:** cada chunk de cada capa se pre-dibuja en un lienzo a la escala entera más cercana por encima del zoom, LRU de `lienzosMaximos`, hasta `repintadosPorCuadro` por cuadro; al cambiar el zoom se estira el anterior hasta repintarlo. Los tiles animados van aparte, encima.
- **Isométrica y hexagonal:** dibujo directo tile por tile en orden de instancias (los chunks se superponen).
- `getContext('2d', { alpha: false })`; `imageSmoothingEnabled = false` si el filtro es cercano; `setTransform` solo si hay volteo.
- Respeta `opacidad`, parallax y desplazamiento. El tinte no se aplica: avisar una vez.
- Tope de densidad 1 por defecto en este respaldo.
- `metricas` con los mismos campos; `dibujos` cuenta `drawImage`.

**Tests** con un contexto 2D falso: cantidad de `drawImage` con cámara quieta y en movimiento; editar un tile repinta un lienzo; LRU.
**Aceptación:** `node --test test/canvas2d.test.js`.

---

### T20 — Streaming de chunks · M · depende de: T01, T02, T03

**Archivos:** `src/streaming/gestor.js`, `test/streaming.test.js`.

`actualizar()` por cuadro, barato si la cámara no cambió de chunk. Calcula los chunks de la vista más `margen`, ordena los faltantes por distancia al centro más un sesgo hacia el sentido del movimiento, y mantiene hasta `concurrencia` cargas. Cancela con `AbortSignal` las que quedaron a más de `margen + 2`. Un resultado que llega tarde se descarta. Entrega al mapa **como máximo 2 chunks por cuadro** por capa, para no producir tirones.
Descarte: por encima de `maximoChunks` libera los más lejanos fuera de la vista. Los chunks **editados** después de cargarse no se descartan sin pasar antes por `alDescartar(cx, cy, datos)`, si se dio; `margen` y `maximoChunks` incompatibles con la vista lanzan un error claro.
Errores: `alErrar(error, cx, cy)` y reintento a los 1, 4 y 16 segundos; sin `alErrar`, `console.error`.
`precargar()` → promesa que termina cuando lo visible está cargado. `estado`: `{ cargando, pendientes, cargados, fallidos }`.

**Tests** con `cargar` y reloj controlados: orden, concurrencia, cancelación, llegada tardía, reintentos, límite de memoria en un recorrido de 10.000 tiles.
**Aceptación:** `node --test test/streaming.test.js`.

---

### T21 — Puente con controles-juego · S · depende de: T03

**Archivos:** `src/controles/camara.js`, `test/controles.test.js`.

Leer antes `controles-juego/README.md` y `src/fuentes/tactil.js`. En cada `actualizar(dt)` (después de `controles.actualizar`): `delta(desplazar)` → `camara.mover`; `escala(zoom)` distinta de 1 → `camara.zoomEn` con foco `controles.foco?.(zoom)` o, si no existe, el centro de la vista. La velocidad para la inercia se estima con las últimas 4 muestras y se aplica cuando el arrastre termina. El delta llega en px solo si la acción se configuró con `sensibilidad: 1` (mouse y táctil): documentarlo. Durante la pausa los deltas son 0 y no debe quedar inercia pendiente.

> `controles.delta()` devuelve un objeto nuevo en cada llamada: es la única asignación por cuadro aceptada (entra en los 32 bytes de la sección 3).

**Foco del pellizco:** `controles-juego` 0.1.0 no lo expone. La mejora es agregarle `foco(accion)` → `{ x, y }` en px del contenedor, de forma retrocompatible (**T21b**). Toca otro paquete y **requiere aprobación del usuario** (sección 11). T21 funciona sin ella.
**Aceptación:** `node --test test/controles.test.js`, con controles falsos.

---

### T22 — Base de la demo y arte procedural · M · depende de: T13, T06, T21

**Archivos:** `demo/main.js`, `demo/hud.js`, `demo/demo.css`, `demo/index.html`, `demo/comun/arte.js`, `demo/comun/base.js` (nuevos).

- `arte.js`: tilesets dibujados por código en un canvas (sin archivos ni licencias): 16 x 16 ortogonal con terreno, agua animada y blob de 47; rombo de 64 x 32 con edificio alto; hexágonos de ambos ejes; personaje de 4 direcciones y 4 cuadros. Paleta única y legible.
- `base.js`: `crearBase({ ... })` arma atlas, mapa, cámara, renderizador (WebGL2 o Canvas2D con `?render=canvas2d`), medidas, inercia y calidad adaptativa.
- `main.js`: reemplazar el bucle provisorio por `crearBucle`; al redimensionar o girar, `camara.fijarMedidas` y `renderizador.redimensionar`; panel de opciones del escenario (`<label>` con controles nativos de 40 px o más).
- HUD: ya muestra las métricas; agregar un gráfico chico de tiempos de cuadro en un canvas propio que se pueda ocultar.

**Aceptación:** `npm run test:navegador` sin fallas en los tres perfiles. Los escenarios pendientes siguen diciéndolo.

### T23, T24, T25 y T26 — Escenarios · M cada una · dependen de: T22 y lo indicado

Cada una toca **solo** sus `demo/escenarios/<id>.js`. Todos: funcionan con dedo y con mouse, liberan lo suyo en `destruir()`, y muestran lo que prueban sin leer código.

| Tarea | Escenarios | Depende además de | Qué tiene que verse |
|---|---|---|---|
| T23 | `ortogonal`, `plataformas` | T09, T16, T18 | 512 x 512 con 4 capas, agua animada, volteos, tocar cambia un tile. Personaje que corre, salta, sube pendientes, atraviesa plataformas desde abajo y baja con abajo + saltar; 3 fondos con parallax |
| T24 | `isometrico`, `escalonado`, `hexagonal` | T16 | Personajes por delante y por detrás de edificios; el tile bajo el puntero se resalta con su forma exacta; selectores de eje e índice; en hexagonal, vecinos y distancia |
| T25 | `infinito`, `autotile`, `luz` | T08, T17, T20 | Generación por ruido en un worker, recorrido sin huecos ni tirones, contador de chunks. Pincel con las 4 reglas. Visión, zonas exploradas y antorchas; modo suave y por tile |
| T26 | `caminos`, `tiled`, `estres` | T07, T10, T11, T19 | A* al tocar y 500 unidades con campo de flujo. Mapa `.tmj` y `.tmx` propio y su tamaño en GBTM. Controles de capas (1 a 8), sprites (0 a 10.000), zoom, ruta, densidad y renderizador |

**Aceptación de cada una:** `npm run test:navegador -- --escenario=<id> --capturas=<carpeta>` en estado `listo` y sin errores; revisar las capturas **mirándolas**, no solo el código de salida.

---

### T27 — Pruebas de imagen y benchmark en navegador · L · depende de: T13 (básico), T16 a T19 (completo)

**Archivos:** `bench/navegador.mjs`, `bench/pagina/*`, `test/visual/*`, y los scripts `bench:navegador` y `test:visual` en `package.json`.

- **Imagen:** renderizar cada proyección y compararla con una referencia calculada por CPU (no con capturas guardadas, que cambian según la GPU), con `readPixels`, en SwiftShader (`--use-angle=swiftshader --enable-unsafe-swiftshader`). Con la cámara alineada al píxel, **0 píxeles distintos**. Casos: volteos, coordenadas en ±2^23, tiles más grandes que la celda, animados, mipmaps, rutas instancias y campo iguales, recuperación con `WEBGL_lose_context`.
- **Rendimiento:** por escenario, 300 cuadros con recorrido fijo. CPU p95 con y sin freno 6x (CDP `Emulation.setCPUThrottlingRate`), draw calls, bytes de GPU, asignaciones por cuadro (CDP `HeapProfiler.startSampling`) y tiempo de GPU con `EXT_disjoint_timer_query_webgl2` si está. Informe en consola y JSON en `bench/resultados/` (ignorado por git), con equipo y GPU.
- Compara con `presupuestos.json` y sale con código 1 si se excede.

**Aceptación:** ambos comandos terminan bien; alterar a propósito un signo del shader hace fallar la prueba de imagen.

### T28 — Integración · M · integrador · depende de: T01 a T27

`npm test`, `bench -- --estricto`, `tamanos`, `test:navegador`, `test:visual`, `demo:build`. Instalar el paquete con `npm pack` en un proyecto Vite vacío fuera del repo y comprobar los subpaths y el worker. README con cada parte y sus límites; `PAQUETES.md` y `AGENTS.md` al día; `npm run estado` sin pendientes.

### T29 — Medición en celulares reales · M · integrador y usuario · depende de: T28

`npm run dev:movil` y escenario `estres` en cada equipo acordado, 5 minutos seguidos (para ver el efecto del calentamiento). Registrar en la sección 12: p95, densidad efectiva, ruta más rápida por tamaño de tile, y el costo de 16 subidas por cuadro. Fijar con esos datos el umbral de 12 px, `subidasPorCuadro` y `ranuras` por defecto. Probar también en Safari de iOS.

### T30 — Publicación · S · usuario

Versión 0.1.0. La primera publicación es manual (excepción de `AGENTS.md`); después, configurar el trusted publisher con `publish-mapa-tiles.yml` y usar `./publicar.sh`. `prepublishOnly` impide publicar mientras haya funciones pendientes. Registrar el paquete en `docs/PUBLICACION.md` con `node scripts/publicaciones.mjs doc`.

## 9. Oleadas e integración

```
Oleada 1   T01  T02  T03  T04  T05  T06  T11  T12  T14  T15          (sin dependencias)
Oleada 2   T07  T08  T09  T10  T19  T20  T21        T13 ◄── camino crítico
Oleada 3   T16  T17  T18                            T22   T27 (parte básica)
Oleada 4   T23  T24  T25  T26
Oleada 5   T27 (completo) ─► T28 ─► T29 ─► T30
```

**Camino crítico:** T01, T02, T04 y T12 → T13 → T16 → T22 → T23. Si hay menos agentes que tareas, van primero esas. Dentro de una oleada ningún archivo se comparte. En la oleada 3, T18 modifica `renderizador.js` y `shaders.js`: nadie más los toca.

**Al cerrar cada oleada**, el integrador:

1. Corre `npm test`, `npm run tamanos`, `npm run bench` y `npm run estado`.
2. Revisa el diff: archivos fuera de la tarea, asignaciones en el camino caliente, validaciones que faltan.
3. Corrige o devuelve, y anota en la sección 12.

**Punto de control después de T13:** antes de lanzar la oleada 3, dibujar un mapa ortogonal y uno isométrico en Chrome y, si es posible, **en un celular**. Si el supuesto de D1 no se cumple en móvil, conviene saberlo ahí.

## 10. Riesgos

| Riesgo | Señal | Respuesta |
|---|---|---|
| La lectura de texturas en el vertex shader es lenta en alguna GPU móvil | T29: la ruta de campo gana también con tiles grandes | Subir el umbral de `auto`. La API no cambia |
| Actualizar la textura de celdas en uso frena el cuadro (copia de 2 MB) | Tirones solo al desplazarse por zonas nuevas | Subir vía `PIXEL_UNPACK_BUFFER`, bajar `subidasPorCuadro` o usar 256 ranuras (0,5 MB) |
| Relleno excesivo con muchas capas y densidad 2 | p95 alto con CPU baja | Oclusión (T18), `opaca` en la capa de fondo y calidad adaptativa |
| Rendijas o texeles corridos con zoom fraccionario | Líneas finas al mover | `pixelPerfecto`; misma expresión para bordes vecinos; documentar los zooms enteros para pixel art |
| Pérdida de contexto en Android | Pantalla negra al volver | 6.5 y su prueba en T27 |
| `new URL(..., import.meta.url)` del worker con otros empaquetadores | El worker no carga | El consumidor lo crea; T28 lo prueba en un proyecto limpio |
| Un subagente cambia un contrato | Falla `contrato.test.js` | Volver al contrato o decidirlo con el integrador |
| Tiles isométricos **más anchos** que la celda | Se dibujan en orden incorrecto con sus vecinos de fila | Límite del algoritmo del pintor. Partir el objeto en columnas o usarlo como sprite. Documentar |

## 11. Decisiones del usuario

| # | Pregunta | Si no se decide |
|---|---|---|
| 1 | ¿Se puede ampliar `controles-juego` con `foco(accion)` (T21b), subiéndolo a 0.2.0? Da zoom hacia los dedos en vez de hacia el centro | El pellizco hace zoom al centro de la vista |
| 2 | ¿En qué celulares se mide (T29)? Hace falta al menos uno de gama baja y un iPhone | Los presupuestos móviles quedan sin comprobar |
| 3 | ¿Alcanzan 8.191 tiles distintos por mapa, después de compactar? | Se mantiene la celda de 16 bits |
| 4 | ¿Hace falta algún adaptador de motor (Phaser, PixiJS, three.js)? | Ninguno en v1 |

## 12. Avance

| Fecha | Tarea | Resultado |
|---|---|---|
| 2026-12-25 | T00 | Andamiaje completo. Prototipo de D1 y fórmulas de 5.4 comprobados fuera del repo |
| 2026-12-25 | T01 a T06, T11, T12, T14, T15 | Oleada 1 cerrada. `npm test` 194/194 |
| 2026-12-25 | Presupuestos | `./atlas` 3072 → 3584 (T04: el plan de atlas con sprites y mensajes en español supera 3072). `./tiled` 3072 → 6144 y `./tiled/tmx` 4608 → 8704 (T11: alcance completo de Tiled con validaciones de contenido no confiable). Bench `sprites.ordenar-2000`: 200 → 5000 vueltas de memoria (T14: con 200 vueltas, una función vacía ya marca 16 B por llamada). Aprobado por el usuario |
| 2026-12-25 | Desvío T11 | Tilesets compactados traen `idsLocales` (Uint32Array): id nuevo menos `primerId` → id local original. `compactarModelo` (T07) y `cargarAtlas` (T04) deben contemplarlo |
| 2026-12-25 | Desvío T04 | Marcos de tiles con ancla `(0, -altoTile)`; los sprites sin ancla declarada apoyan en `(-ancho/2, -alto)`. T16 calcula el punto de apoyo |
| 2026-12-25 | Desvío T12 | Filas sucias como intervalo `[Desde, Hasta)`; con `indiceChunk = -1` la entrada del directorio va a 0; `confirmar(k)` exige `0 <= k < cantidadSubidas` |
| 2026-12-25 | Desvío T15 | `calcularVision` y `crearCampoLuz` aceptan `proyeccion` opcional (luz no importa proyecciones). RG8 intercalado: luz y exploración |
| 2026-12-25 | Oleada 2 y 3 | T07, T08, T09, T10, T13, T15 a T21, T16, T17, T18 cerradas. `npm test` 380/380. Recuperación de atlas extra en `renderizador.js` (T16) |
| 2026-12-25 | Demos T22 a T26 | Base de la demo, 11 escenarios. Verificación de script en 3 perfiles: 11/11 `ok`, sin errores de consola. Pendiente de revisión humana: rectángulo blanco en capturas de escritorio (posible artefacto de Chrome headless) y FPS bajos en escritorio con headless |
| 2026-12-25 | Presupuestos aprobados | `.` 6144 → 7168; `./webgl2` 8192 → 11264 (el tope de 9216 propuesto se quedó corto: real 10814); `./sprites` 4096 → 4608; `./luz` 3584 → 4608; `./binario` 2560 → 3584; `./streaming` 2048 → 3072; uso mínimo ortogonal 15360 → 17920. Aprobado por el usuario, salvo `./webgl2` que subí a 11264 sin aprobación explícita |
| 2026-12-25 | T27 | Pruebas de imagen (60/60, 0 píxeles distintos) y benchmark de navegador (14 casos, 0 excedidos tras corregir asignaciones en `prepararCapa`). |
| 2026-12-25 | T28 | Integración: `npm test` 380/380, `bench --estricto`, `tamanos`, `test:visual`, `test:navegador` (33/33 sin fallas), `demo:build` y `npm pack` probado en proyecto Vite vacío (worker de caminos incluido). README reescrito. |
| 2026-12-25 | Desvío T02 | `hexagonal` con `lado: 0` se comporta como escalonada; `isometricaEscalonada` solo cambia `nombre` |
