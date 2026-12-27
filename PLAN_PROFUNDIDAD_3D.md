# Plan: `@greenborn/profundidad-3d`

Paquete para el navegador que detecta bordes en una imagen y que, con dos imágenes desfasadas de la misma escena, calcula la profundidad y genera un modelo 3D visualizable y exportable. Incluye demo.

- **Estado (2026-12-26):** implementado e integrado (T00 a T20), sin commits ni publicación. Pendiente: T21 (fotos reales), T22 (publicación) y lo anotado al final de la sección 12.
- **Para quién es:** un integrador (agente principal) y subagentes sin contexto previo.
- **Cómo usarlo:** cada subagente recibe el texto de su tarea (sección 7) y lee **antes de empezar** las secciones 2, 4, 5 y 6. Las tareas con algoritmo de referencia leen también el anexo A.
- **Modelo de los subagentes:** `sonnet`, por preferencia del usuario. Única excepción propuesta: T05 (ver sección 8).

## Índice

1. Alcance · 2. Arquitectura y algoritmos · 3. Presupuestos y calidad · 4. Estructura · 5. Contratos · 6. Reglas para los agentes · 7. Tareas · 8. Oleadas e integración · 9. Verificación final · 10. Limitaciones y riesgos · 11. Decisiones del usuario · 12. Avance · Anexo A. Código de referencia

---

## 1. Alcance

**Entrada:** dos fotos de una escena **quieta**, tomadas con la misma cámara desplazada hacia un costado (o hacia arriba). Pueden tener giro, inclinación y desalineación vertical leves. También se puede usar una sola imagen, solo para bordes.

**Salida:** mapa de bordes; mapa de disparidad; mapa de profundidad (métrica si se conocen focal y línea base, relativa si no); malla con textura o nube de puntos; archivos PLY, OBJ y GLB; visor en el navegador.

**Fuera de la v1:**

| Fuera | Motivo |
|---|---|
| Más de dos imágenes, modelo de 360° | Es fotogrametría (SfM y MVS): otro problema. Con dos vistas se obtiene un **relieve** visto desde la cámara, sin la parte trasera de los objetos |
| Calibración con patrón y corrección de distorsión de lente | Se asume distorsión baja. Se puede sumar después sin cambiar contratos |
| Video o tiempo real | El presupuesto es de segundos por par |
| Avance de la cámara hacia la escena | No produce disparidad horizontal |
| Profundidad con una sola imagen | Requiere un modelo de ML (ver 2.8) |

## 2. Arquitectura y algoritmos

### 2.1 Solo front

Todo corre en el navegador: no hay secretos, ni base de datos, ni un cálculo que lo exija, y las fotos del usuario no salen de su equipo. El núcleo es JavaScript puro **sin DOM ni three.js**, así que funciona igual en un Web Worker, en Node (pruebas) y en un backend si algún día hace falta. No se crea paquete `express-*`.

- **Sin dependencias en el núcleo.** `three` se **recibe por parámetro** (patrón de `mapa-voxel/three`), declarado como peer opcional. `@greenborn/controles-juego` es peer opcional, solo para `/visor`.
- El paquete es agnóstico de framework. La **demo** usa Vue 3 para aprovechar `@greenborn/vue-greenborn-image-viewer` (zoom y paneo de los mapas).
- JavaScript con JSDoc, sin `.d.ts` y sin TypeScript.

**Paquetes propios revisados:**

| Paquete | Uso |
|---|---|
| `controles-juego` | Órbita y zoom del visor 3D (`crearControles`, `crearCamaraOrbital`), con mouse y táctil |
| `vue-greenborn-image-viewer` | Demo: ver original, bordes, disparidad y profundidad |
| `mapa-voxel`, `mapa-tiles` | No aplican (bloques y tiles). Se copia su organización: subpaths, adaptador three por parámetro, prueba de contrato |
| `express-greenborn-ocr`, `vue-greenborn-image-editor`, `express-greenborn-imagenes` | No aplican: no calculan bordes ni estéreo |
| `vue-greenborn-webcam-viewer` | No en v1. Es la vía natural para tomar las dos fotos con la cámara más adelante |

### 2.2 Flujo

```
par RGBA ─► reducir a ladoMaximo ─► gris
   ─► registro: esquinas + descriptores + emparejado        (eje y orden de las fotos)
   ─► rectificación: RANSAC + ajuste de rotaciones ─► dos homografías ─► par rectificado
   ─► bordes Canny de la referencia
   ─► estéreo: Census ─► costo ─► SGM ─► mínimo + subpíxel ─► consistencia izquierda-derecha ─► regiones chicas
   ─► refinado: relleno de huecos ─► mediana guiada
   ─► profundidad ─► malla o nube (corte en discontinuidades) ─► three.js / PLY / OBJ / GLB
```

La **referencia es siempre la imagen izquierda rectificada**: mapas, malla y textura están en su marco.

### 2.3 Bordes

Sobel 3 x 3 sobre una gaussiana, y Canny completo (supresión de no máximos e histéresis). Los bordes son un producto en sí mismos y además se usan en el flujo: la malla se corta antes donde hay un borde. El relleno los admite como opción, pero `procesarPar` no los pasa (empeoraban el error, ver sección 12). El SGM usa la diferencia de gris entre vecinos, no el mapa de Canny: es continua y no depende de umbrales.

### 2.4 Rectificación

Un par tomado a mano **no se puede procesar sin rectificar**: en el prototipo, con 1° a 2° de giro, la densidad de aciertos cayó de 99 % a 6 %.

1. **Esquinas** de Shi-Tomasi, repartidas por celdas, con posición subpíxel.
2. **Descriptores** BRIEF de 256 bits orientados por el centroide de intensidad (soportan giro y cambio de exposición). Emparejado por distancia de Hamming, con prueba de razón y verificación cruzada.
3. **RANSAC** con un modelo lineal de 4 parámetros: `yi - yd = p0 + p1·xi + p2·xd + p3·yd`. Descarta emparejados falsos.
4. **Ajuste** por Gauss-Newton de 6 parámetros: giro `ry, rz` de la izquierda; `rx, ry, rz` de la derecha; escala relativa. Minimiza la diferencia vertical de los puntos ya rectificados. Las homografías son `K·R·K⁻¹`: rotaciones de una cámara real, que no deforman la escena de forma arbitraria.
5. **Recentrado**: el giro común a ambas cámaras queda casi indeterminado y puede correr la imagen fuera del cuadro. Se resta la misma traslación a las dos homografías y se corre el punto principal. En el prototipo la cobertura subió de 84 % a 93 % en el peor caso.

Alternativas descartadas: matriz fundamental de 8 puntos con rectificación de Hartley (inestable con escenas planas y deforma la imagen); solo traslación y giro 2D (deja errores de varios píxeles por la perspectiva).

**Eje y orden.** No se deciden con las medianas sin rectificar: con giro engañan (un cabeceo de 2° desplaza más en vertical que la línea base en horizontal). Con `eje: 'auto'` se ajusta una rectificación por cada eje (primero el que sugieren las medianas, que gana los empates; para el vertical se transponen los pares) y gana la que alinea, con menos de 1 px de diferencia vertical, más pares; el emparejado no se repite. Con `orden: 'auto'`, si la mediana de la disparidad rectificada de los inliers de ese eje es negativa, las fotos están al revés y se intercambian. Si los signos están mezclados (p10 < 0 < p90), se avisa `ORDEN_AMBIGUO` y la demo ofrece el orden contrario. Con eje vertical se transponen las imágenes, se procesa y se devuelven los mapas a la orientación original. Con `rectificar: false` no se detecta nada: `'auto'` equivale a horizontal y directo.

### 2.5 Disparidad

| Paso | Elección | Motivo |
|---|---|---|
| Costo | **Census 9 x 7** con tolerancia de 4 niveles, distancia de Hamming | Inmune a cambios de brillo y contraste entre fotos. La tolerancia evita que el ruido decida en zonas lisas |
| Optimización | **SGM**, 8 direcciones | Block matching falla en zonas lisas y engorda los bordes; los métodos globales (graph cuts) son demasiado lentos en JS |
| Penalizaciones | `P1 = 16`, `P2 = 200`, mínimo 60; `P2` baja donde cambia el gris | Los saltos de profundidad quedan sobre los bordes de la imagen |
| Subpíxel | Parábola por los tres costos vecinos al mínimo | Medida: 0,15 px de error medio contra 0,18 px de la interpolación equiangular |
| Consistencia | Izquierda-derecha desde el mismo volumen, tolerancia 1 px | Descarta oclusiones sin un segundo SGM |
| Limpieza | Regiones de menos de 100 px con disparidad continua | Quita manchas aisladas |
| Rango | Percentiles 1 y 99 de los emparejados, con margen | Achica el volumen (tiempo y memoria) sin que el usuario adivine |

**Relleno:** cada hueco horizontal toma la **menor** disparidad de sus dos extremos (lo oculto es fondo). Los huecos que tocan el borde de la imagen **no se rellenan**: en la franja izquierda no hay información de la segunda foto e inventarla arruina el modelo. Después, mediana ponderada por similitud de color, solo donde la ventana varía más de 1 px.

### 2.6 De disparidad a profundidad

- **Convención:** `d = xi - xd`, en píxeles del par rectificado. Mayor `d` = más cerca.
- **Métrica**, si se conocen focal `f` (px) y línea base `B`: `Z = f·B/d`, en la unidad de `B`. Con rectificación estimada es **aproximada**: 1° de error en el giro equivale a `f·0,0175` px de disparidad (11 px con `f = 640`). En el prototipo el error relativo mediano fue de 0,2 % con cámaras alineadas y hasta 3,5 % con giros fuertes. `d <= 0` queda inválido.
- **Relativa**, si falta alguno de los dos: `Z = 1/(d + d0)`, normalizada a mediana 1, con `d0 = (dmax - r·dmin)/(r - 1)` sobre los percentiles 98 y 2. `r` es la relación entre la profundidad lejana y la cercana (4 por defecto) y es el control "Exageración" de la demo. Sin calibrar no existe un valor correcto de `r`: el orden de los planos es real, las proporciones no.
- **Focal desconocida:** se asume `f = max(ancho, alto)` (campo visual de unos 53°) y se informa con `focalAsumida: true`. `focalDesde35mm` convierte la focal equivalente que informan los teléfonos.

### 2.7 Modelo 3D

Malla de grilla sobre la imagen, con un vértice cada `paso` píxeles (2 por defecto). Se descarta el triángulo que tiene un vértice inválido o cuya disparidad varía más que `corte`; si lo cruza un borde de Canny rige el menor entre `corteEnBorde` y `corte`. Sin ese corte aparecen "telas" entre el objeto y el fondo. El umbral va en disparidad y no en profundidad porque así equivale lo mismo cerca y lejos. La textura es la referencia rectificada en mayor resolución. La nube de puntos usa los mismos vértices, con color.

### 2.8 Alternativas al motor propio

| Opción | A favor | Por qué no en v1 |
|---|---|---|
| **OpenCV.js** | Algoritmos probados, WASM | Son varios MB para usar una fracción, con API de C++ y memoria manual, y la compilación estándar no garantiza SGBM ni la rectificación sin calibrar: habría que mantener una propia. Contradice la regla de evitar terceros si se puede cubrir |
| **Modelo ML** (estéreo o monocular) | Mejor en zonas lisas y reflejos | Decenas de MB de pesos con su licencia, depende de WebGPU para ser ágil, y el monocular no usa la segunda foto. Un mapa externo se puede conectar: `crearMalla` acepta cualquier `Mapa` |
| **WASM o WebGPU propios** | Más velocidad | El prototipo en JS procesa 640 x 480 en menos de 2 s. No justifica un segundo lenguaje de compilación |

### 2.9 Prototipo que respalda los números

Se probó un prototipo descartable (fuera del repo) en Node 24 y Ryzen 7 5700G, un solo hilo, con escenas sintéticas trazadas por rayos con ruido (sigma 2) y 8 % de diferencia de exposición. Métricas sobre píxeles visibles en ambas fotos, **antes** del relleno:

| Escena, 640 x 480 | Densidad | Error > 1 px | Error > 2 px | Error medio |
|---|---|---|---|---|
| `escalones`, alineado | 99,1 % | 0,2 % | 0,1 % | 0,16 px |
| `esferas`, alineado | 99,1 % | 0,4 % | 0,1 % | 0,13 px |
| Ambas, "a mano" (giros de 1° a 2°) | 96 a 97 % | 0,6 a 0,9 % | 0,4 % | 0,20 px |
| Ambas, "fuerte" (giros de 2° a 5°) | 99,2 % | 0,3 a 0,6 % | 0,1 % | 0,19 px |
| `sinTextura` (caja lisa) | 79 a 85 % | 2 a 6 % | 2 a 4 % | 0,3 a 0,6 px |

Error vertical después de rectificar: p99 de 0,5 px o menos en todos los casos con focal correcta, y 0,85 px o menos con la focal errada en 20 a 30 %. Con relleno simple, sin la franja izquierda: 3 % de error > 2 px en `escalones`, 0,9 % en `esferas` y **20 % en `sinTextura`** (ver sección 10).

Tiempos en ms:

| Etapa | 640 x 480, 80 disparidades | 960 x 720, 112 disparidades |
|---|---|---|
| Esquinas, descriptores, emparejado y ajuste | 230 | sin medir |
| Canny | 30 | sin medir |
| Census de ambas | 100 | 210 |
| Costo | 115 | 350 |
| SGM, 8 direcciones | 980 | 2.900 |
| Mínimo, subpíxel, consistencia y regiones | 110 | 300 |
| Mediana guiada | 150 a 220 | sin medir |

**No se midieron:** fotos reales, navegadores, teléfonos, el eje vertical, el intercambio automático ni la malla.

## 3. Presupuestos y calidad

Son criterios de aceptación. Viven en `bench/presupuestos.json`; **solo el integrador los cambia**, con el motivo en la sección 12. Los tiempos se refieren al equipo del prototipo y se miden como mediana de 5 corridas tras una de calentamiento.

| Tiempo | Tope |
|---|---|
| `procesarPar` a 640 x 480, 64 disparidades, en Node | 2,5 s |
| `procesarPar` a 960 x 720, 112 disparidades, en Node | 7 s |
| Canny 640 x 480 | 60 ms |
| `crearMalla` 640 x 480, `paso` 2 | 60 ms |
| Exportar GLB de esa malla, sin contar la codificación de la textura | 100 ms |
| Tarea más larga del hilo principal durante `procesar` en el worker (Chrome, escritorio) | 50 ms |
| Visor con la malla de `paso` 1 (unos 600.000 triángulos), Chrome con GPU | 60 FPS |

| Memoria y tamaño | Tope |
|---|---|
| Volúmenes de costo (`3·W·H·D` bytes), 640 x 480 x 80 | 75 MB |
| Límite duro antes de reservar | 400 MB: error `MEMORIA_INSUFICIENTE` con una sugerencia de `ladoMaximo` |
| Núcleo más `procesarPar`, minificado y gzip | 20 KB |

Calidad a 640 x 480 con opciones por defecto, sobre píxeles visibles en ambas fotos:

| Escena y variante | Densidad mínima | Error > 1 px | Error > 2 px | Error medio |
|---|---|---|---|---|
| `escalones` y `esferas`, `alineado` | 97 % | 1 % | 0,5 % | 0,25 px |
| `escalones` y `esferas`, `vertical`, `giro`, `mano`, `fuerte` | 94 % | 2 % | 1 % | 0,30 px |
| `sinTextura`, `alineado` | 70 % | 8 % | 6 % | 0,8 px |
| Rellena, `alineado`: `escalones` / `esferas` | 99 % | 5 % / 3 % | 4 % / 1,5 % | 0,9 / 0,4 px |
| Rellena, `vertical`, `giro`, `mano`, `fuerte`: `escalones` / `esferas` | 98,5 % / 99 % | 5 % / 4 % | 4 % / 3 % | 0,9 / 0,6 px |

**Zona evaluada en las filas "Rellena" (T16):** píxeles de la referencia con información de la segunda foto. Se excluyen la franja izquierda (tan ancha como la mayor disparidad **verdadera**) y los píxeles cuya correspondencia verdadera cae fuera de la segunda foto rectificada: con giros o desplazamiento vertical también hay zonas sin información arriba, abajo y a la derecha. Los ocultos por otro objeto sí cuentan. Quitar solo la franja izquierda daba 96 a 97 % de densidad en `mano` y `fuerte`, con 7.000 a 10.000 huecos, la mayoría (72 a 99 %) fuera de la segunda foto.

**Por qué las desalineadas tienen fila propia** (los topes de `alineado` no cambian). Medido a 640 x 480 con esa zona:

| Desalineadas, peor valor | Densidad | Error > 1 px | Error > 2 px | Error medio |
|---|---|---|---|---|
| `escalones` | 98,9 % (`mano`) | 2,6 % | 2,3 % | 0,37 px |
| `esferas` | 99,7 % (`fuerte`) | 3,5 % (`mano`) | 2,5 % (`mano`) | 0,57 px (`mano`) |

El límite de `escalones` / `mano` (98,9 %) son 2.736 píxeles de oclusiones pegadas a la franja izquierda: a su izquierda no queda ningún píxel estimado en la fila y, por diseño (2.5), no se rellenan. El error de `esferas` viene de los ocultos (3 a 4 % de la zona, 4,5 a 7 px de error medio): el relleno les pone el fondo. En los visibles el error medio es de 0,31 px o menos. `procesarPar` ya no pasa `bordes` al relleno (T20); al hacerlo, el error medio baja en 9 de los 10 casos de `escalones` y `esferas`, pero `esferas` desalineadas siguen sin cumplir la fila de `alineado` (hasta 2,5 % > 2 px y 0,57 px).

`sinTextura` rellena **no tiene tope**: medido el 2026-12-27, en `alineado` da 8,7 % > 1 px, 7,5 % > 2 px y 1,52 px de error medio, y en las desalineadas hasta 10,8 %, 8,0 % y 1,55 px. `bench/calidad.mjs` muestra esas filas pero no las compara, así que su "Todo dentro de los presupuestos" no las incluye.

Los topes de tiempo que exige `npm test` son absolutos. Con la variable de entorno `PROFUNDIDAD_SIN_TOPES_DE_TIEMPO=1` las pruebas corren igual e informan la medida sin exigirla; la define el workflow de publicación (para el paso de pruebas y `prepublishOnly`).

`test/procesar.test.js` (320 x 240) toma los topes de `presupuestos.json`, duplica los de error > 2 px y admite en la densidad rellena 0,5 puntos menos (`escalones`/`mano` da 98,35 % contra un mínimo de 98,5 %).

Además: error vertical real tras rectificar, p99 de 1 px como máximo en las variantes desalineadas; con focal y línea base conocidas, error relativo mediano de Z de 1 % en `alineado` y 5 % en el resto.

## 4. Estructura

```
profundidad-3d/
├── src/
│   ├── index.js               exportaciones del núcleo             [integrador]
│   ├── nucleo/                errores.js, opciones.js, mapas.js    [T00]   imagen.js [T01]
│   ├── bordes/                T02      ├── sintetico/    T03
│   ├── registro/              emparejar.js y afines [T04] · rectificar.js y afines [T05]
│   ├── estereo/               coincidencia.js y afines [T06] · refinado.js [T07]
│   ├── malla/                 profundidad.js [T08] · malla.js [T09]
│   ├── exportar/              T10      ├── navegador/    T11
│   ├── three/                 T12      ├── visor/        T13
│   ├── procesar.js            T14      └── worker/       T15
├── test/                      un archivo por tarea; ayudas/ es del integrador
├── bench/                     correr.mjs, presupuestos.json        T16
├── scripts/                   estado.mjs [T00], tamanos.mjs [T16], navegador.mjs [T19]
├── demo/                      T17 y T18
├── package.json · README.md · LICENSE · .gitignore · publicar.sh
```

`exports`: `.`, `./bordes`, `./registro`, `./estereo`, `./malla`, `./exportar`, `./sintetico`, `./navegador`, `./worker` (cliente), `./worker/archivo` (el `*.worker.js`), `./three`, `./visor`, `./package.json`.

Reglas de importación (las verifica `test/contrato.test.js`):

- `nucleo/` no importa otras carpetas. Las demás importan solo de `nucleo/`.
- Excepciones: `procesar.js` importa de todas las puras; `worker/` importa `procesar.js`; `visor/` importa `three/` y `@greenborn/controles-juego`.
- `three` **no se importa nunca** en `src/`: se recibe. Solo `navegador/`, `visor/` y `worker/` usan API del navegador.
- Importar un módulo no ejecuta nada, salvo el `*.worker.js` (declarado en `sideEffects`).
- Los `index.js` de cada carpeta los crea T00 con los nombres finales y nadie más los toca.

## 5. Contratos

Fijados. Un subagente que necesite cambiar uno **se detiene y avisa al integrador**.

### 5.1 Datos

```js
ImagenRGBA { ancho, alto, datos: Uint8ClampedArray }   // 4 por píxel, alfa sin premultiplicar
ImagenGris { ancho, alto, datos: Uint8Array }
Mapa       { ancho, alto, datos: Float32Array }        // NaN = inválido
Mascara    { ancho, alto, datos: Uint8Array }          // 0 o 1
Homografia   Float64Array(9)                           // por filas; lleva (x, y, 1) del original al rectificado
Pares        Float64Array(4 * n)                       // xi, yi, xd, yd
```

- Índice `y * ancho + x`, origen arriba a la izquierda, `y` hacia abajo. El **centro** del píxel (0, 0) está en (0, 0). Punto principal inicial: `((ancho - 1)/2, (alto - 1)/2)`.
- Al escalar por `s`, las coordenadas cumplen `x' = (x + 0,5)·s - 0,5`.
- `i` es izquierda (referencia) y `d` es derecha en los nombres; `d = xi - xd` es la disparidad.
- Ninguna función modifica sus entradas, salvo que su nombre termine en `EnSitio`.
- 3D: ejes de three.js y glTF. `X = (x - cx)·Z/f`, `Y = -(y - cy)·Z/f`, `z3d = -Z`. La cámara de referencia está en el origen y mira a -Z.

### 5.2 Núcleo (`.`)

```js
class ErrorProfundidad extends Error { codigo, detalle }
OPCIONES                                       // objeto congelado con los valores por defecto (5.9)
combinarOpciones(opciones) → opciones completas     // valida tipos y rangos; clave desconocida: OPCION_INVALIDA
crearMapa(ancho, alto, valor = NaN) → Mapa
crearMascara(ancho, alto) → Mascara
validarImagen(imagen, nombre)                  // lanza IMAGEN_INVALIDA
aGris(imagenRGBA) → ImagenGris                 // 0,299 R + 0,587 G + 0,114 B, redondeado
redimensionar(imagen, ancho, alto) → misma clase    // promedio de área al reducir, bilineal al ampliar; RGBA o gris
medidasParaLado(ancho, alto, ladoMaximo) → { ancho, alto, escala }    // nunca amplía
transponer(x) → misma clase                    // RGBA, gris, Mapa o Mascara
mapaAImagen(mapa, { minimo = null, maximo = null, paleta = 'turbo', invertir = false }) → ImagenRGBA
                                               // null: percentiles 2 y 98. Inválidos: alfa 0. Paletas: 'turbo', 'gris'
mascaraAImagen(mascara, { color = 0xffffff, fondo = null }) → ImagenRGBA
procesarPar(izquierda, derecha, opciones = {}, alProgresar = null) → Resultado    // síncrona (5.8)
```

### 5.3 Bordes (`./bordes`)

```js
suavizar(gris, sigma) → Mapa                                  // gaussiana separable, borde replicado
gradiente(mapa) → { gx: Mapa, gy: Mapa, magnitud: Mapa }      // Sobel 3 x 3 sin normalizar; magnitud L2 (0 a 1443)
detectarBordes(gris, { sigma = 1, umbralBajo = 40, umbralAlto = 100 } = {}) → { bordes: Mascara, magnitud: Mapa }
umbralesAutomaticos(magnitud, { fraccion = 0.1 } = {}) → { umbralBajo, umbralAlto }
                                     // umbralAlto deja `fraccion` de los píxeles por encima; umbralBajo = 0,4·umbralAlto
```

### 5.4 Registro (`./registro`)

```js
detectarEsquinas(gris, { maximo = 1500, celda = 16, margen = 20 } = {}) → { cantidad, x: Float32Array, y: Float32Array }
describir(gris, esquinas) → Uint32Array(8 * cantidad)
emparejar(gi, gd, { puntosMaximos = 1500, distanciaMaxima = 64, razon = 0.85 } = {}) → Pares
analizarDesplazamiento(pares) → { eje: 'horizontal' | 'vertical', invertido: boolean, ambiguo: boolean, medianaX, medianaY }

estimarRectificacion(pares, { ancho, alto, focalPx, umbral = 8, iteraciones = 500, semilla = 1, regularizacion = 1e-6 }) → Rectificacion
                                     // focalPx: number | null. null: no se conoce y se estima; Rectificacion.focalPx es la usada en HI y HD
rectificacionIdentidad({ ancho, alto, focalPx }) → Rectificacion
aplicarHomografia(H, x, y, salida)                            // salida[0], salida[1]
invertirHomografia(H) → Homografia
escalarHomografia(H, s) → Homografia                          // para la misma imagen a escala s, con la convención de 5.1
rectificar(imagen, H, ancho, alto) → { imagen, valida: Mascara }      // muestreo inverso bilineal; RGBA o gris
rangoDisparidad(pares, rectificacion, { margen = 0.15, multiplo = 16 } = {}) → { dispMin, numDisp }

Rectificacion { HI, HD, focalPx, cx, cy,                      // cx, cy: punto principal después de recentrar
  parametros: Float64Array(6), inliers: Pares, errorP50, errorP90 }   // px, diferencia vertical de los inliers
```

`dispMin` es entero y puede ser negativo; `numDisp` es múltiplo de `multiplo`. `semilla` es un entero mayor o igual que 0 (negativa: `OPCION_INVALIDA`, como en `combinarOpciones`).

### 5.5 Estéreo (`./estereo`)

```js
calcularDisparidad(gi, gd, { dispMin, numDisp, validaI = null, validaD = null, tolCensus = 4, P1 = 16, P2 = 200,
  P2min = 60, direcciones = 8, toleranciaLR = 1, minRegion = 100 }, alProgresar = null) → Mapa
bytesDeVolumen(ancho, alto, numDisp) → bytes                  // 3 * ancho * alto * numDisp

rellenarHuecos(disparidad, { bordes = null } = {}) → Mapa
medianaGuiada(disparidad, gris, { radio = 3, sigmaColor = 12 } = {}) → Mapa
```

`datos` se valida por tipo (5.1) y largo, o `IMAGEN_INVALIDA`: `detectarBordes`, `calcularDisparidad` y el gris de `medianaGuiada` exigen `Uint8Array`; `gradiente` y la disparidad del refinado, `Float32Array`; `suavizar` admite `Uint8Array` o `Float32Array`.

`calcularDisparidad` recibe imágenes **ya rectificadas** y devuelve disparidad con signo (incluye `dispMin`), sin rellenar. `direcciones` es 4 u 8.

### 5.6 Profundidad, malla y exportación (`./malla`, `./exportar`)

```js
focalDesde35mm(mm, ancho, alto) → px                          // mm / 43,267 * diagonal en px
aProfundidad(disparidad, { focalPx, lineaBase = null, relacion = 4 }) → { profundidad: Mapa, metrica: boolean, d0 }
crearMalla({ profundidad, disparidad, imagen, focalPx, cx, cy, bordes = null },
           { paso = 2, corte = 1.5, corteEnBorde = 0.75 } = {}) → Malla
crearNube(mismos datos, { paso = 1 } = {}) → Nube

Malla { posiciones: Float32Array(3n), normales: Float32Array(3n), uvs: Float32Array(2n), colores: Uint8Array(3n),
        indices: Uint32Array(3m), caja: { min: [x, y, z], max: [x, y, z] } }     // antihorario visto desde la cámara
Nube  { posiciones, colores, caja }

exportarPLY(mallaONube) → Uint8Array                          // binario little endian, con color por vértice
exportarOBJ(malla, { nombre = 'modelo', textura = null } = {}) → { obj: string, mtl: string | null }
exportarGLB(malla, { textura = null } = {}) → Uint8Array      // glTF 2.0; textura incrustada
Textura { bytes: Uint8Array, tipo: 'image/jpeg' | 'image/png', nombre: string }
```

- `imagen` es la referencia RGBA del tamaño de los mapas; da los colores. `corte` y `corteEnBorde`: px de disparidad por píxel de separación entre vértices, para que el resultado no dependa de `paso`; los dos deben ser finitos y mayores que 0 (si no, `OPCION_INVALIDA`), y sobre un borde rige `min(corte, corteEnBorde)`.
- `crearMalla` y `crearNube` exigen `Float32Array` en `profundidad` y `disparidad`, `Uint8ClampedArray` RGBA en `imagen` y `Uint8Array` en `bordes` (si no, `IMAGEN_INVALIDA`).
- `uvs` con **origen arriba a la izquierda** (convención glTF): `u = (x + 0,5)/ancho`, `v = (y + 0,5)/alto`. OBJ escribe `1 - v`; en three.js la textura va con `flipY = false`.
- Sin vértices sueltos: solo se guardan los usados por algún triángulo.

### 5.7 Sintético (`./sintetico`)

```js
ESCENAS = ['escalones', 'esferas', 'sinTextura']
VARIANTES = ['alineado', 'vertical', 'giro', 'mano', 'fuerte']
crearPar({ escena, variante = 'alineado', ancho = 640, alto = 480, semilla = 1, ruido = 2, exposicion = 1.08 }) → ParSintetico
ParSintetico { izquierda: ImagenRGBA, derecha: ImagenRGBA, focalPx, lineaBase,
  profundidad: Mapa,                    // Z de la izquierda original
  correspondenciaX, correspondenciaY: Mapa,   // posición de cada píxel izquierdo en la derecha original
  visible: Mascara }                    // 1 si también se ve en la derecha
disparidadEsperada(par, rectificacion) → { disparidad: Mapa, visible: Mascara, errorVertical: Mapa }
evaluarDisparidad(estimada, esperada, mascara, { borde = 5 } = {}) → { densidad, mal1, mal2, errorMedio }  // fracciones de 0 a 1
```

| Variante | Giro de la cámara derecha (rx, ry, rz) | Desplazamiento extra (y, z) |
|---|---|---|
| `alineado` | 0, 0, 0 | 0, 0 |
| `vertical` | 0, 0, 0 | 0,05, 0 |
| `giro` | 0, 0, 2° | 0, 0 |
| `mano` | 1°, -2°, 1,5° | 0,03, 0,03 |
| `fuerte` | -2°, 3°, 5° | -0,06, 0,05 |

Línea base 0,35; `focalPx = ancho`.

### 5.8 Resultado de `procesarPar`

```js
Resultado {
  referencia, secundaria: ImagenRGBA,          // rectificadas, tamaño de trabajo
  valida: Mascara,                             // píxeles de la referencia cubiertos por la foto original
  textura: ImagenRGBA,                         // referencia a `ladoTextura`; mismos uvs
  bordes: Mascara, disparidad: Mapa, disparidadRellena: Mapa, profundidad: Mapa,
  malla: Malla,
  calibracion: { focalPx, cx, cy, lineaBase, metrica, focalAsumida },     // en px de trabajo
  registro: { eje, invertido, coincidencias, inliers, errorP50, errorP90, HI, HD } | null,   // null con rectificar: false
  rango: { dispMin, numDisp },
  avisos: [{ codigo, detalle }],
  tiempos: { registro, rectificacion, bordes, estereo, refinado, malla, total } }            // ms
```

`alProgresar({ etapa, fraccion })`, con `fraccion` total de 0 a 1 que no retrocede; `etapa` es una clave de `tiempos`.

En modo métrico `d <= 0` no tiene profundidad: si no queda ninguna (por ejemplo, con el orden forzado al revés), se avisa `PROFUNDIDAD_VACIA` y la malla sale vacía.

Con eje vertical todo se devuelve en la **orientación original**: mapas transpuestos de vuelta, `cx` y `cy` intercambiados. `disparidad` sigue siendo la magnitud a lo largo del eje, y `HI` y `HD` quedan en el espacio transpuesto. `invertido: true` indica que la referencia es la segunda foto recibida.

### 5.9 Opciones

```js
OPCIONES = {
  ladoMaximo: 640, ladoTextura: 2048,
  eje: 'auto',                  // 'auto' | 'horizontal' | 'vertical'
  orden: 'auto',                // 'auto' | 'directo' | 'invertido'
  rectificar: true,
  focalPx: null, lineaBase: null,        // focalPx en px de la foto ORIGINAL; procesarPar la escala
  bordes: { sigma: 1, umbralBajo: 40, umbralAlto: 100 },
  registro: { puntosMaximos: 1500, distanciaMaxima: 64, razon: 0.85, umbral: 8, iteraciones: 500, semilla: 1, regularizacion: 1e-6 },
  estereo: { dispMin: null, numDisp: null, tolCensus: 4, P1: 16, P2: 200, P2min: 60, direcciones: 8, toleranciaLR: 1, minRegion: 100 },
  refinado: { rellenar: true, mediana: true, radio: 3, sigmaColor: 12 },
  profundidad: { relacion: 4 },
  malla: { paso: 2, corte: 1.5, corteEnBorde: 0.75 } }
```

`null` significa "calcular". `dispMin` y `numDisp` se dan juntos o ninguno.

### 5.10 Navegador, worker, three y visor

```js
// ./navegador
cargarImagen(origen, { ladoMaximo = 4096 } = {}) → Promise<ImagenRGBA>   // File, Blob o URL; aplica la orientación EXIF
dibujarEnLienzo(imagen, lienzo)                                        // ajusta el tamaño del lienzo
codificarImagen(imagen, { tipo = 'image/jpeg', calidad = 0.9, nombre } = {}) → Promise<Textura>
                                                                      // nombre por defecto: textura.jpg o textura.png según tipo
descargar(contenido, nombre, tipoMime)                                 // Uint8Array o string

// ./worker
crearProcesador({ crearWorker = null } = {}) → { procesar(izquierda, derecha, opciones, { alProgresar = null, senal = null } = {}) → Promise<Resultado>, destruir() }

// ./three — recibe el módulo THREE; no lo importa
crearObjeto3D(THREE, mallaONube, { modo = 'malla', textura = null, tamanoPunto = 0.01 } = {}) → Object3D   // 'malla' | 'alambre' | 'puntos'
liberarObjeto3D(objeto)                                                // geometría, material y textura
encuadre(caja, { posiciones = null, aspecto = 1, giro = 0, elevacion = 0, margen = 1.05 } = {}) → { objetivo: { x, y, z }, distancia }
// sin posiciones: esfera envolvente de la caja; con posiciones: ajuste a los vértices vistos desde (giro, elevacion)

// ./visor
crearVisor({ THREE, contenedor, fondo = 0x202428, alFallar }) → {
  mostrar(mallaONube, { modo, textura, conservarVista = false }), cambiarModo(modo), reiniciarVista(), capturar() → Promise<Blob>, destruir() }
```

- `codificarImagen` admite en `nombre` lo mismo que los exportadores: letras sin acentos, números, `.`, `_` y `-`, y no solo puntos (si no, `OPCION_INVALIDA`).
- `crearObjeto3D`: una `textura` que sea `ImagenRGBA` exige `datos` `Uint8ClampedArray` (si no, `IMAGEN_INVALIDA`).
- Worker: si un argumento no se puede clonar (una función, un `reactive` de Vue), `procesar` rechaza con `OPCION_INVALIDA` y `detalle.clave` (`'opciones'`, `'izquierda'` o `'derecha'`) y conserva el worker.
- Worker: `procesar` copia las entradas y transfiere las salidas. Una llamada nueva mientras hay otra en curso se rechaza con `OCUPADO`. `senal` (AbortSignal) termina el worker, rechaza con `CANCELADO` y crea otro en la llamada siguiente.
- Mensajes. Hacia el worker: `{ id, izquierda, derecha, opciones }`. Desde el worker: `{ id, tipo: 'progreso', etapa, fraccion }`, `{ id, tipo: 'resultado', resultado }`, `{ id, tipo: 'error', codigo, mensaje, detalle }`.
- Visor: dibuja solo cuando algo cambia. `alFallar(error)` es obligatorio (por ejemplo, sin WebGL).

### 5.11 Errores y avisos

**Errores** (`ErrorProfundidad.codigo`): `IMAGEN_INVALIDA`, `MEDIDAS_DISTINTAS`, `OPCION_INVALIDA`, `MEMORIA_INSUFICIENTE`, `POCAS_COINCIDENCIAS` (menos de 30 inliers: las fotos no se corresponden), `SIN_DISPARIDAD` (menos de 1 % de píxeles válidos), `CARGA_FALLIDA`, `OCUPADO`, `CANCELADO`, `WORKER_FALLIDO`, `SIN_WEBGL`.

**Avisos** (no cortan): `ORDEN_AMBIGUO`, `RECTIFICACION_POBRE` (`errorP90` mayor que 2 px), `POCO_DESFASE` (rango de los inliers menor que 4 px), `FOCAL_ASUMIDA`, `COBERTURA_BAJA` (menos de 60 % con disparidad antes del relleno), `PROFUNDIDAD_VACIA` (ningún píxel con profundidad: malla vacía; `detalle: { metrica, pixeles }`).

**`detalle`:** en `OPCION_INVALIDA`, `{ clave }`; en `POCAS_COINCIDENCIAS`, `{ cantidad, minimo }`.

## 6. Reglas para los agentes

**Del monorepo** (`AGENTS.md`): JavaScript puro, prohibido TypeScript. Sin `||` ni `??` para tapar un parámetro requerido: se declara en la firma o se valida. Ningún `catch` sin registrar o relanzar el error, incluidos `onerror` del worker y promesas. Prohibido `alert()`. Prohibido matar procesos por nombre o puerto. No hacer commit, push, tags ni publicar. Todo en español con ortografía correcta.

**De este proyecto:**

1. Modificar **solo** los archivos de la tarea. `package.json`, los `index.js`, `test/ayudas/`, `scripts/estado.mjs` y los presupuestos son del integrador. **No tocar otros paquetes**: hay cambios sin commitear ajenos en `express-greenborn-flujos`, `vue-greenborn-flujos` y `vue-table-editor`.
2. Ninguna dependencia nueva ni `npm install`: lo corre el integrador.
3. No cambiar firmas ni nombres exportados. JSDoc en todo lo exportado.
4. **Bucles por píxel o por disparidad:** arreglos tipados e índices enteros; sin objetos, closures, `forEach`, `map`, desestructuración ni `subarray` por píxel.
5. Todo lo aleatorio usa un generador con semilla. Mismas entradas, mismo resultado bit a bit. `Math.random` está prohibido en `src/`.
6. Las imágenes son contenido no confiable: validar medidas y largo de `datos` antes de reservar memoria.
7. **El puerto 5175 es uno solo.** La demo y `npm run test:navegador` los corre un agente por vez, indicado por el integrador. Si está ocupado, avisar y no tocar el proceso.
8. Las imágenes de prueba se generan con código. No agregar fotos al repo.

**Terminado** significa: criterios de aceptación cumplidos, prueba de la tarea y `test/contrato.test.js` en verde, y un informe con lo hecho, lo que falta y los desvíos. **Informar la salida real de los comandos**; si algo no se pudo verificar, decirlo.

Comandos (desde `profundidad-3d/`): `npm test` · `node --test test/<archivo>` · `npm run bench` · `npm run estado` · `npm run dev`.

## 7. Tareas

Tamaño: **S** chica, **M** media, **L** grande. Rutas relativas a `profundidad-3d/`. Salvo indicación, "depende de" incluye siempre T00.

### T00 — Andamiaje · M · integrador · depende de: nada

**Archivos:** `package.json`, `package-lock.json`, `.gitignore`, `LICENSE`, `publicar.sh`, `README.md` mínimo, todos los `index.js`, `src/nucleo/errores.js`, `opciones.js` y `mapas.js`, stubs del resto, `test/ayudas/`, `test/contrato.test.js`, `test/nucleo.test.js`, `scripts/estado.mjs`, `bench/presupuestos.json`.

- Partir de `mapa-tiles/`: `noImplementado(nombre, 'T0X')`, `estado.mjs`, `test/ayudas/contrato.js`. `prepublishOnly`: `node scripts/estado.mjs --exigir && npm test`. `version` 0.0.1; `repository`, `publishConfig` y `engines` (`node >= 20`) como `mapa-tiles`.
- Peers opcionales (`peerDependenciesMeta`): `three >= 0.170.0`, `@greenborn/controles-juego ^0.1.0`. Desarrollo: `three ^0.187.0`, `vite`, `vue`, `@vitejs/plugin-vue`, `playwright-core`, y por `file:` `controles-juego` y `vue-greenborn-image-viewer`.
- Completa: `ErrorProfundidad`, `OPCIONES`, `combinarOpciones`, `crearMapa`, `crearMascara`.
- `test/ayudas/pares.js`, para que las tareas de la oleada 1 no dependan de T03: `crearAzar(semilla)`; `parDesplazado({ ancho, alto, disparidadDe })`, ruido suave con disparidad entera por zona y verdad exacta; `puntosProyectados({ cantidad, giro, desplazamiento, ruido, falsos })`, puntos 3D proyectados en dos cámaras, sin imágenes.

**Aceptación:** `npm test` en verde (contrato completo: nombres exportados, reglas de importación, importación en Node sin DOM); `npm run estado` lista todos los pendientes con su tarea; clave desconocida en `combinarOpciones` lanza `OPCION_INVALIDA`.

---

### T01 — Imagen · S · depende de: T00

**Archivos:** `src/nucleo/imagen.js`, `test/imagen.test.js`.
**API:** 5.2 desde `validarImagen` hasta `mascaraAImagen`.

- `redimensionar` al reducir promedia por área con pesos fraccionarios (muestrear bilineal genera aliasing, que confunde al estéreo).
- Paleta turbo por polinomio o tabla de 256 calculada una vez; `/* @__PURE__ */`.

**Pruebas:** gris de los colores primarios; reducir una imagen constante la deja constante; reducir a la mitad equivale al promedio de 2 x 2; `transponer` dos veces es la identidad en las cuatro clases; `NaN` sale con alfa 0; mapa todo inválido o constante no divide por cero; `datos` de largo incorrecto lanza `IMAGEN_INVALIDA`.
**Aceptación:** prueba en verde; 1920 x 1080 a 640 en menos de 60 ms.

---

### T02 — Bordes · S · depende de: T00

**Archivos:** `src/bordes/filtros.js` (`suavizar`, `gradiente`), `src/bordes/canny.js`, `test/bordes.test.js`.
**API:** 5.3.

- Radio del núcleo `ceil(3·sigma)`; `sigma = 0` no suaviza. Histéresis con pila `Int32Array`, 8 vecinos, sin recursión.
- Supresión de no máximos por sector de 45°, con desempate asimétrico (`>` de un lado, `>=` del otro) para que un escalón perfecto dé una línea de 1 px.
- Los 2 px del contorno de la imagen no producen bordes.

**Pruebas:** escalón vertical, horizontal y a 45°: línea continua de 1 px a no más de 1 px de la posición real; círculo de radio 60: 95 % de los bordes a menos de 1,5 px del círculo; imagen constante: ninguno; un borde débil conectado a uno fuerte queda y uno aislado no; el resultado no cambia al sumar 20 a toda la imagen (sin saturar); `umbralBajo > umbralAlto` lanza error.
**Aceptación:** prueba en verde; 640 x 480 en menos de 60 ms.

---

### T03 — Pares sintéticos y métricas · M · depende de: T00

**Archivos:** `src/sintetico/trazador.js`, `escenas.js`, `verdad.js`, `test/sintetico.test.js`.
**API:** 5.7.

- Trazador de rayos mínimo: planos, esferas y cajas alineadas a los ejes; 2 x 2 muestras por píxel. Textura **sólida** (ruido de valor 3D de tres octavas, anclado al mundo), para que ambas cámaras vean el mismo dibujo. Sin luces ni reflejos.
- Escenas. Fondo: plano a Z = 8. `escalones`: tres cajas con caras frontales a Z = 3,6, 5 y 6. `esferas`: piso inclinado (plano y = 1,4) y dos esferas a Z = 4 y 5. `sinTextura`: piso, una caja lisa a Z = 4,6 y una esfera. Colores bien distintos entre objetos.
- `visible` se calcula trazando el rayo desde la cámara derecha (oclusión real), no comparando mapas.
- Ruido gaussiano independiente por imagen; `exposicion` multiplica la derecha.
- `disparidadEsperada`: para cada píxel rectificado, volver al original con `HI⁻¹`, interpolar la correspondencia (sin cruzar saltos de Z mayores que 3 %), llevarla con `HD` y restar. Necesita aplicar e invertir una matriz 3 x 3: helper local, **no importar `registro/`**.

**Pruebas:** en `alineado`, `correspondenciaY = y` y `x - correspondenciaX = focalPx·lineaBase/Z` con error menor que 1e-3; reproyectar píxeles visibles da un gris parecido en ambas fotos sin ruido; misma semilla, mismos bytes; `evaluarDisparidad` contra un caso calculado a mano, incluidos `NaN` y máscara vacía; con la identidad, `disparidadEsperada` coincide con la directa.
**Aceptación:** prueba en verde; `crearPar` a 640 x 480 en menos de 3 s.

---

### T04 — Esquinas, descriptores y emparejado · M · depende de: T00

**Archivos:** `src/registro/esquinas.js`, `descriptores.js`, `emparejar.js`, `desplazamiento.js`, `test/emparejar.test.js`.
**API:** 5.4 hasta `analizarDesplazamiento`.

- Esquinas: imagen suavizada con núcleo 1-4-6-4-1, menor autovalor del tensor de estructura suavizado igual, máximo local en 5 x 5, cupo por celda y selección final por respuesta. Subpíxel con parábola en cada eje, acotada a ±0,5.
- Descriptores: 256 pares de puntos con distribución gaussiana (sigma 6, acotada a ±13), generados con semilla fija; orientación por centroide en un disco de radio 9; se lee de la imagen suavizada dos veces. La rotación lleva los puntos hasta radio 18,4: de ahí el `margen` de 20.
- Emparejado: `Math.imul` y conteo de bits; mejor y segundo mejor; prueba de razón y verificación cruzada. Arreglo plano de descriptores.

**Pruebas:** `parDesplazado` con desplazamiento uniforme: 95 % de los pares con error menor que 1 px; imagen girada 10° por muestreo bilineal en la prueba: 85 % o más de pares correctos (error menor que 2 px) y al menos 100; exposición por 1,2: al menos 80 % de los pares del caso base; imagen lisa: 0 pares sin error; `analizarDesplazamiento` en los cuatro sentidos y en un caso ambiguo.
**Aceptación:** prueba en verde; 640 x 480 con 1.500 puntos en menos de 350 ms.

---

### T05 — Rectificación · L · depende de: T00 · modelo sugerido: `opus`

**Archivos:** `src/registro/homografia.js`, `ransac.js`, `rectificar.js`, `resolver.js`, `test/rectificar.test.js`.
**API:** 5.4 desde `estimarRectificacion`. **Código de referencia:** anexo A.1.

- RANSAC sobre el modelo lineal de 2.4, con coordenadas centradas y normalizadas por el ancho. Descartar muestras con giro mayor que ~27° (`|p1|`, `|p2|` > 0,5) o escala mayor que 30 %. Menos de 30 inliers: `POCAS_COINCIDENCIAS`.
- Ajuste del anexo A.1, regularización `1e-6`. En el prototipo, `1e-3` arruinaba los giros fuertes y `1e-5` dejaba 2 px de error.
- Recentrado: `t = HI·c - c`; restar `t` a ambas homografías; `cx = cx0 - tx`, `cy = cy0 - ty`. Mover las dos igual conserva disparidad y alineación.
- `rectificar` recorre el destino, invierte la homografía e interpola; fuera de la foto, 0 y `valida = 0`.
- `rangoDisparidad`: percentiles 1 y 99 de los inliers rectificados; margen `max(4, margen·(p99 - p1))`.
- **Focal desconocida** (decidido el 2026-12-26): `focalPx` acepta `null`, que significa "no se conoce"; la firma no cambia y omitirla sigue siendo `OPCION_INVALIDA`. Una focal numérica se respeta siempre. Con `null` se ajusta con la asumida, `max(ancho, alto)`, y además con ln(focal) como séptimo parámetro (entre la mitad y el doble, regularización `1e-8`). La estimada reemplaza a la asumida solo si el error vertical sobre los mismos candidatos baja a menos de 0,85 veces y no terminó contra el límite; si no, el resultado es idéntico al de la asumida. Sin esa condición, una escena plana o casi alineada, que no determina la focal, llegaba a decenas de px de error.
- `Rectificacion.focalPx` es la focal que usan `HI` y `HD`: la recibida o, con `null`, la asumida o la estimada. Quien llame con `null` debe tomar de ahí la focal para la malla y seguir informando `focalAsumida: true`. **No es una calibración**: la profundidad métrica solo corresponde con focal dada por el usuario.

**Pruebas:** con `puntosProyectados`, las cinco variantes de 5.7, ruido de 0,3 px y 20 % de pares falsos: p99 del error vertical **real** (puntos sin ruido) de 1 px como máximo; focal **dada** pero errada en ±25 %: 1,5 px, salvo `fuerte` con 25 % menos, 2 px (límite del modelo con focal fija: 1,6 px aun con pares perfectos); focal desconocida (`null`, con la verdadera en 0,75, 1 y 1,33 veces la asumida), con y sin un solo plano: 1 px; puntos en un solo plano: no falla y p99 de 1 px; identidad con pares perfectos: giros y escala sin efecto visible (error vertical menor que 0,05 px); el centro queda en el centro tras recentrar; `escalarHomografia` contra puntos transformados; `rectificar` con identidad devuelve la misma imagen salvo el contorno; mismo resultado con la misma semilla.
**Aceptación:** prueba en verde; `estimarRectificacion` con 800 pares en menos de 80 ms.

---

### T06 — Coincidencia SGM · L · depende de: T00

**Archivos:** `src/estereo/census.js`, `costo.js`, `agregacion.js`, `seleccion.js`, `coincidencia.js`, `test/coincidencia.test.js`.
**API:** `calcularDisparidad` y `bytesDeVolumen`. **Código de referencia:** anexo A.2.

- Census 9 x 7 en dos `Uint32Array` (31 bits cada uno): bit en 1 si `vecino < centro - tolCensus`. En el contorno de 4 y 3 px la ventana repite el borde de la imagen (sin calcular, arruinaba los emparejados vecinos).
- Costo `Uint8Array(W·H·D)`, con la disparidad como índice más rápido; 62 (el máximo) donde `x - d` cae fuera de la imagen o alguno de los dos píxeles es inválido según las máscaras.
- Agregación del anexo A.2. No hay desborde: el máximo por dirección es `62 + P2`, y `direcciones·(62 + P2)` debe ser menor que 65.536 (validarlo).
- Selección: mínimo por píxel; disparidad de la derecha leyendo el mismo volumen en diagonal; consistencia; parábola `0,5·(a - b)/(a - 2m + b)`, sin corrección si el mínimo está en un extremo o el denominador es 0.
- Regiones: componentes con salto entre vecinos de hasta 1 px, pila `Int32Array`.
- Píxeles con `validaI = 0`: `NaN`. Comprobar `bytesDeVolumen` contra el límite **antes** de reservar.
- Progreso: una llamada por dirección como máximo.

**Pruebas:** `parDesplazado` con disparidad 12 constante: 99 % con error menor que 0,5 px; tres zonas con disparidades distintas: 95 % con error menor que 1 px fuera de las oclusiones; `dispMin` negativo; exposición por 1,2 sin empeorar más de 1 punto; franja sin solape en `NaN`; máscaras respetadas; subpíxel con desplazamiento de 7,5: media entre 7,3 y 7,7; volumen excesivo lanza `MEMORIA_INSUFICIENTE` sin reservar.
**Aceptación:** prueba en verde; 640 x 480 x 80 con 8 direcciones en menos de 1,8 s.

---

### T07 — Refinado · M · depende de: T00

**Archivos:** `src/estereo/refinado.js`, `test/refinado.test.js`.
**API:** `rellenarHuecos` y `medianaGuiada`.

- Relleno por fila según 2.5, solo si el hueco tiene los **dos** extremos válidos. Con `bordes`: si hay exactamente un borde de Canny dentro del hueco y los extremos difieren más de 1 px, cada lado toma el valor de su extremo hasta el borde; si no, el mínimo.
- Mediana ponderada en ventana de `2·radio + 1`, peso `exp(-|Δgris|/sigmaColor)` con tabla de 256; saltear si la ventana varía menos de 1 px. No convierte inválidos en válidos ni al revés.

**Pruebas:** hueco entre 10 y 20 se llena con 10; con un borde intermedio, 10 y 20 a cada lado; huecos contra ambos márgenes siguen en `NaN`; fila completamente inválida; la mediana elimina un píxel suelto y conserva un escalón de disparidad que coincide con uno de gris; no modifica las entradas.
**Aceptación:** prueba en verde; ambas funciones a 640 x 480 en menos de 350 ms. T16 compara el relleno con y sin `bordes` sobre las escenas sintéticas: si no mejora, el integrador lo desactiva en `procesarPar`.

---

### T08 — Profundidad · S · depende de: T00

**Archivos:** `src/malla/profundidad.js`, `test/profundidad.test.js`.
**API:** `focalDesde35mm` y `aProfundidad`. Fórmulas en 2.6.

- Relativa: `d` se acota por abajo al percentil 2 antes de invertir, para que `d + d0` sea siempre positivo. Percentiles por histograma, no ordenando todo.
- Si `dmax - dmin < 1e-3`: profundidad 1 en todos los válidos. `relacion <= 1`: `OPCION_INVALIDA`.

**Pruebas:** métrica exacta con `Z = f·B/d`; `d <= 0` inválido en métrica; en relativa, mediana 1, monótona decreciente con `d`, y cociente entre las profundidades de los percentiles igual a `relacion` (±1 %); invariante a sumar una constante a la disparidad; disparidad constante; todo `NaN`; 26 mm en 4000 x 3000 da 3.005 px (±1).
**Aceptación:** prueba en verde.

---

### T09 — Malla y nube · M · depende de: T00

**Archivos:** `src/malla/malla.js`, `test/malla.test.js`.
**API:** `crearMalla` y `crearNube`.

- Dos pasadas: contar y después reservar exacto. Cada celda se parte por la **diagonal con menor salto de disparidad**; si solo tres vértices son válidos, un triángulo.
- Corte: por cada lado del triángulo, `|Δd| / distancia en px`. Usa `corteEnBorde` si hay un píxel de borde dentro de la caja del triángulo.
- Normales por acumulación de áreas, normalizadas; ninguna nula ni `NaN`.

**Pruebas:** plano frontal: cantidad exacta de vértices y triángulos, normales (0, 0, 1) y sentido antihorario; un píxel inválido quita solo sus triángulos; escalón de 10 px: ningún triángulo lo cruza; piso inclinado (0,25 px por píxel): no se corta; índices dentro de rango y sin vértices sueltos; reproyectar los vértices da su píxel; las proporciones no cambian con `paso` 1, 2 y 3; todo inválido: malla vacía sin error y `caja` en ceros.
**Aceptación:** prueba en verde; 640 x 480 con `paso` 2 en menos de 60 ms.

---

### T10 — Exportación · M · depende de: T00

**Archivos:** `src/exportar/ply.js`, `obj.js`, `glb.js`, `test/exportar.test.js`.
**API:** 5.6.

- GLB: encabezado, bloque JSON relleno con espacios y bloque BIN relleno con ceros, todo alineado a 4; `accessors` con `min` y `max` en `POSITION`; material `doubleSided`, `metallicFactor` 0, `KHR_materials_unlit` (la foto ya trae su luz). Sin textura: `COLOR_0` como `UNSIGNED_BYTE` normalizado de 4 componentes por la alineación. Textura con `TEXCOORD_0` sin invertir.
- PLY: `vertex` con posición y `uchar red green blue`, más normales y `face` si es malla. OBJ: `v x y z r g b`, `vt`, `vn`, índices desde 1, armado por bloques y no con `+=` por vértice.
- El `nombre` se usa en archivos y en texto: aceptar solo letras, números, `.`, `_` y `-`.

**Pruebas:** releer cada formato con un lector mínimo escrito en la prueba y comparar posiciones, índices y colores; largo total del GLB igual al encabezado; alineación de cada `bufferView`; textura recuperada byte a byte; GLB leído también con `GLTFLoader.parse` de three (sin textura, que en Node no se decodifica); malla vacía lanza `OPCION_INVALIDA`.
**Aceptación:** prueba en verde; GLB de 77.000 vértices y 153.000 triángulos en menos de 100 ms.

---

### T11 — Entrada y salida del navegador · S · depende de: T00

**Archivos:** `src/navegador/imagenes.js`, `test/navegador.test.js`.
**API:** `./navegador` (5.10).

- `createImageBitmap(blob, { imageOrientation: 'from-image' })` y lienzo con `willReadFrequently`; `OffscreenCanvas` si existe. Reducir al cargar si supera `ladoMaximo`. Cerrar el bitmap y revocar las URL de objeto.
- URL: `fetch` con verificación de `ok`; todo fallo termina en `CARGA_FALLIDA` con la causa.

**Pruebas (Node, con dobles inyectados en `globalThis` y restaurados):** medidas reducidas, limpieza de recursos también ante error, respuesta 404, archivo que no es imagen. La comprobación real se hace en T19.
**Aceptación:** prueba en verde.

---

### T12 — Adaptador three.js · S · depende de: T00 (usa la forma de `Malla`)

**Archivos:** `src/three/objeto.js`, `test/three.test.js`.
**API:** `./three` (5.10).

- `BufferGeometry` con los arreglos sin copiar. Malla: `MeshBasicMaterial` a doble cara, con textura (`flipY = false`, `SRGBColorSpace`) o colores por vértice. `textura` es una `ImagenRGBA` (se crea `DataTexture`) o una `THREE.Texture`.
- `encuadre`: objetivo en el centro de la caja y distancia para que entre con 50° de campo visual.

**Pruebas:** three corre en Node: cantidad de vértices e índices, atributos y tipos en los tres modos, `modo` inválido, `liberarObjeto3D` llama a `dispose` de geometría, material y textura; `src/three` no contiene `from 'three'`.
**Aceptación:** prueba en verde.

---

### T13 — Visor · M · depende de: T12

**Archivos:** `src/visor/visor.js`, `test/visor.test.js`.
**API:** `./visor` (5.10).

- `crearControles` y `crearCamaraOrbital` de `controles-juego`: acciones `mirar` (`delta`) y `zoom` (`escala`), mouse en `'arrastre'`, `elevacionMin` -1,4 y `elevacionMax` 1,4, distancias según `encuadre`. Leer su README antes de empezar. Si falta algo, **no modificar ese paquete**: avisar.
- Vista inicial: la de la cámara de referencia, con un giro leve para que se note el relieve. `ResizeObserver` para el tamaño; densidad máxima 2.
- Dibujar solo si cambió la cámara, el tamaño o el modelo. `destruir` quita observadores, controles, lienzo y recursos de GPU.
- `capturar` dibuja y lee en la misma tarea (sin `preserveDrawingBuffer`).

**Pruebas (Node, con dobles de THREE y DOM):** ciclo de vida, `destruir` dos veces, error de WebGL enviado a `alFallar` como `SIN_WEBGL`, ningún dibujo sin cambios. Lo visual se verifica en T19.
**Aceptación:** prueba en verde.

---

### T14 — Flujo completo · M · depende de: T01, T02, T04 a T09 (y T03 para las pruebas)

**Archivos:** `src/procesar.js`, `test/procesar.test.js`.
**API:** `procesarPar` (5.2, 5.8, 5.9).

Orden: validar (mismas medidas o `MEDIDAS_DISTINTAS`) → reducir → gris → emparejar → eje y orden → **transponer o intercambiar los pares ya calculados, sin repetir el emparejado** → rectificar → rango → bordes → disparidad → refinado → profundidad → malla → devolver a la orientación original.

- La malla se crea **después** de volver a la orientación original, para que el sentido de los triángulos sea correcto.
- La textura sale de la foto original reducida a `ladoTextura`, con `escalarHomografia`: nunca de la imagen de trabajo ampliada.
- Los bordes a menos de 2 px de una zona inválida se quitan: son el contorno de la rectificación, no de la escena.
- `focalPx` se escala junto con la imagen. Con `rectificar: false` y rango `null`: `dispMin` 0 y `numDisp` igual al 20 % del ancho, redondeado a 16.

**Pruebas:** la tabla de calidad de la sección 3 para `alineado` y `mano`, a 320 x 240 con los mismos topes de error > 2 px multiplicados por 2 (la versión completa es T16); fotos intercambiadas: mismo resultado que en orden; par transpuesto: disparidad igual a la del original transpuesta, con 95 % de los píxeles a menos de 1 px; dos escenas distintas: `POCAS_COINCIDENCIAS`; progreso monótono que termina en 1; `calibracion.metrica` con y sin línea base; dos corridas idénticas bit a bit.
**Aceptación:** prueba en verde en menos de 60 s.

---

### T15 — Worker y cliente · S · depende de: T14

**Archivos:** `src/worker/cliente.js`, `src/worker/profundidad.worker.js`, `test/worker.test.js`.
**API:** `./worker` (5.10).

- Por defecto, `new Worker(new URL('./profundidad.worker.js', import.meta.url), { type: 'module' })`; `crearWorker` permite otra forma. Transferir todos los `buffer` del resultado, sin repetidos.
- `onerror` y `onmessageerror` rechazan con `WORKER_FALLIDO` y registran en consola. `destruir` rechaza lo pendiente con `CANCELADO`.

**Pruebas (con un worker simulado que ejecuta el módulo real):** resultado igual al de `procesarPar`; progreso; error con su `codigo`; cancelar y volver a procesar; `OCUPADO`; las entradas siguen utilizables después de llamar.
**Aceptación:** prueba en verde.

---

### T16 — Calidad, rendimiento y tamaño · M · depende de: T03, T10, T14

**Archivos:** `bench/correr.mjs`, `bench/calidad.mjs`, `scripts/tamanos.mjs`, `test/calidad.test.js`.

- `bench/calidad.mjs`: 3 escenas x 5 variantes a 640 x 480, tabla con densidad, errores, error vertical y error de Z, marcando lo que excede. Compara además con y sin `bordes` en el relleno, y con y sin mediana.
- `bench/correr.mjs`: tiempos de la sección 3 por etapa. `--estricto` sale con código 1.
- `test/calidad.test.js`: las filas de `alineado` y `mano` a 640 x 480, para que `npm test` detecte una regresión.
- `tamanos.mjs`: empaqueta con Vite en memoria y mide gzip.

**Aceptación:** `npm run bench -- --estricto` dentro de los presupuestos. Si algo no llega, informar la medida y la causa; **no cambiar el tope**.

---

### T17 — Demo: base · M · depende de: T11, T13, T15

**Archivos:** `demo/index.html`, `demo/main.js`, `demo/App.vue`, `demo/estilos.css`, `demo/vite.config.js`, `demo/estado.js`, `demo/componentes/EntradaImagenes.vue`, `PanelMapas.vue`, `PanelModelo.vue`.

- Vite en el puerto 5175 con `strictPort`; alias de `exports` al código local, como `mapa-tiles/demo/vite.config.js`.
- `EntradaImagenes`: dos zonas para elegir o arrastrar archivos, vista previa, botón "Intercambiar", y selector de pares de ejemplo (3 escenas x 5 variantes, generados en el momento). Fotos de distinta medida: mensaje claro.
- `PanelMapas`: pestañas Originales, Bordes, Rectificadas, Disparidad y Profundidad, con `GbImageViewer`. En Rectificadas, líneas horizontales de guía sobre las dos imágenes. Bordes funciona **con una sola imagen**. En los ejemplos, además, mapa de error contra la verdad y sus métricas.
- `PanelModelo`: `crearVisor`, modos malla, alambre y puntos, reiniciar vista, y descargas PLY, OBJ (con MTL y textura) y GLB.
- `estado.js` es un `reactive` con entradas, opciones, resultado, progreso y error; los componentes no se llaman entre sí. Los arreglos grandes van con `shallowRef` o `markRaw`: Vue no debe hacerlos reactivos.
- Barra de progreso por etapa, botón Cancelar, avisos y errores en texto comprensible dentro de la página. `document.documentElement.dataset.estado`: `listo`, `procesando`, `terminado` o `error` (lo usa T19).
- Sirve en 390 px de ancho y en escritorio; controles de 40 px o más.

**Aceptación:** `npm run dev` y `vite build demo` sin errores; el ejemplo `escalones` llega al modelo 3D; sin errores en la consola.

---

### T18 — Demo: parámetros y ayuda · S · depende de: T17

**Archivos:** `demo/componentes/PanelParametros.vue`, `demo/componentes/Ayuda.vue`. (T17 deja ambos creados y montados, vacíos.)

- **Bordes:** sigma y umbrales, con botón "Automático"; se recalculan al mover, sin procesar el estéreo.
- **Estéreo:** calidad (480, 640, 960), eje, orden, rectificar, rango manual, `P1`, `P2`, relleno y mediana.
- **Profundidad y malla:** exageración (`relacion`), focal en mm equivalentes, línea base, `paso` y `corte`. Cambiarlos rehace **solo** profundidad y malla desde `disparidadRellena`, sin repetir el SGM.
- "Restablecer" vuelve a `OPCIONES`. Aplicar el estéreo requiere un botón.
- Ayuda breve sobre cómo tomar las fotos: misma cámara y zoom, mover de costado 1/30 a 1/10 de la distancia al objeto, sin girar, escena quieta con textura, sin vidrios ni reflejos.

**Aceptación:** mover "Exageración" actualiza el modelo en menos de 300 ms a 640 x 480; valores inválidos se informan sin romper la página.

---

### T19 — Prueba en navegador · M · depende de: T17, T18

**Archivos:** `scripts/navegador.mjs` (partir del de `mapa-tiles`).

Con Chrome y `playwright-core`, en escritorio (1366 x 768) y móvil emulado (390 x 844): cargar cada escena en `alineado` y `mano` hasta `terminado`; cargar dos PNG generados por el script como archivos; bordes con una sola imagen; JPEG con orientación EXIF; cancelar; par sin correspondencia muestra el error; el lienzo 3D no está vacío (varianza de la captura) y cambia al arrastrar; las tres descargas tienen la firma y el tamaño esperados; tarea más larga del hilo principal con `PerformanceObserver`; sin errores en consola ni desborde horizontal. Capturas en la carpeta que se indique.

**Aceptación:** `npm run test:navegador` sin fallas, y revisión visual de las capturas por el integrador. El FPS se mide con GPU real y visible, no con SwiftShader; si no se puede, se informa como no verificado.

---

### T20 — Integración y documentación · M · integrador · depende de: T01 a T19

**Archivos:** `README.md` del paquete, `.github/workflows/publish-profundidad-3d.yml`, `PAQUETES.md`, `AGENTS.md`, `PROYECTOS_PAQUETES_GREENBORN.md`, `docs/PUBLICACION.md` (generado), este plan.

- README: instalación, uso mínimo con worker y visor, tabla de opciones, cómo tomar las fotos, precisión y limitaciones, resultados medidos.
- Workflow copiado de `publish-mapa-tiles.yml`: tag `profundidad-3d-v*`, `id-token: write`, sin tokens.
- `PAQUETES.md`: fila en una sección nueva "Imagen y visión". `AGENTS.md`: fila "Detectar bordes, profundidad con dos fotos y modelo 3D" en la guía, y entrada en "Paquetes internos". `PROYECTOS_PAQUETES_GREENBORN.md`: paquete con 0 consumidores (ignorado por git: no se commitea).
- `PAQUETES.md` ya tiene cambios ajenos sin commitear: editar solo lo propio y no revertir nada.
- `node scripts/publicaciones.mjs doc`. `npm pack` e instalación en un proyecto Vite vacío, con el worker funcionando.

**Aceptación:** sección 9 completa.

---

### T21 — Prueba con fotos reales · S · usuario e integrador · depende de: T20

El usuario toma 3 a 5 pares propios (interior, exterior, objeto cercano). Se anotan aciertos, avisos y fallas en la sección 12. Las fotos **no** se agregan al repo. Es la única validación fuera de lo sintético: puede ajustar valores por defecto, no los contratos.

### T22 — Publicación · S · usuario · depende de: T20 (recomendado: T21)

Subir a 0.1.0. El paquete no existe en npm (consultado el 2026-12-26): la **primera** publicación es manual, con un token granular usado solo en ese momento y sin guardarlo. Después, configurar el trusted publisher en npmjs.com (owner `Greenborn`, repo `opencode_dev`, archivo `publish-profundidad-3d.yml`). Las siguientes, con `./publicar.sh`. Ningún subagente publica, crea tags ni hace commits.

## 8. Oleadas e integración

```
Oleada 0   T00                                             (integrador)
Oleada 1   T01  T02  T03  T04  T05  T06  T07  T08  T09  T10  T11  T12      (en paralelo)
Oleada 2   T14 ◄── camino crítico        T13
Oleada 3   T15        T16
Oleada 4   T17 ─► T18
Oleada 5   T19 ─► T20 ─► T21 ─► T22
```

- **Camino crítico:** T00 → T05 y T06 → T14 → T15 → T17 → T18 → T19 → T20. Si hay menos agentes que tareas, primero T05, T06, T04 y T03; después T07, T09, T01, T02 y T08; al final T10, T11 y T12.
- Dentro de una oleada ningún archivo se comparte. Las tareas de la oleada 1 se prueban con `test/ayudas/`, sin esperar a otras.
- **Modelos:** `sonnet` en todas. **T05 justifica `opus`**: es ajuste numérico no lineal, donde un signo o una normalización equivocados dan resultados plausibles pero malos, y todo lo demás depende de ella. T06 es más larga pero su parte delicada está resuelta en el anexo. Si T06 o T14 no cumplen calidad en el segundo intento, pasarlas también a `opus`.

**Al cerrar cada oleada**, el integrador corre `npm test`, `npm run estado` y `git status`; revisa que no haya archivos fuera de la tarea, objetos en bucles por píxel ni errores silenciados; y anota en la sección 12.

**Control después de T14:** correr las 15 combinaciones sintéticas y, si el usuario ya tiene un par de fotos, probarlo ahí. Si la rectificación o el SGM no rinden con fotos reales, conviene saberlo antes de hacer la demo.

## 9. Verificación final

1. `npm run estado -- --exigir`, `npm test`, `npm run bench -- --estricto`, `npm run tamanos` y `npm run test:navegador` sin fallas.
2. `vite build demo` sin errores; `npm pack` probado en un proyecto limpio.
3. GLB abierto en un visor externo (por ejemplo Blender): orientación, escala y textura correctas.
4. Búsquedas en `src/` sin resultados: `from 'three'`, `Math.random`, `alert(`, `catch {`, archivos `.ts`.
5. `git status`: solo `profundidad-3d/`, el workflow, los documentos de T20 y este plan, además de los cambios ajenos previos, intactos.
6. Capturas de la demo entregadas al usuario.

## 10. Limitaciones y riesgos

**Limitaciones conocidas** (van al README):

- Zonas lisas, repetitivas, brillantes o transparentes: huecos o errores. En `sinTextura`, el relleno deja 6 a 8 % de píxeles con más de 2 px de error (20 % en el prototipo), porque extiende el fondo sobre el objeto liso.
- La escena debe estar quieta. Lo que se mueve entre fotos sale a una profundidad falsa.
- Se pierde la franja izquierda de la referencia, tan ancha como la mayor disparidad.
- Es un relieve de una sola vista: al girar mucho aparecen los huecos de lo que no se veía.
- Sin focal ni línea base, las proporciones de profundidad son estimadas por el usuario.
- Lentes gran angular con distorsión marcada: aumenta el error vertical hacia las esquinas.
- Una focal dada por el usuario no se corrige: con giros fuertes (5°) y 25 % de error queda hasta 2 px de error vertical y empeora la disparidad. Si no se conoce, conviene no darla.
- Quedan vértices aislados con profundidad errónea: en el GLB de `escalones`/`alineado`, 103 de 73.111 (0,14 %) quedan más allá de Z = 8,3 (fondo en 8; máximo 10,2).
- Solo se probó con pares sintéticos, en un equipo de escritorio y con móvil emulado: sin fotos reales, teléfonos ni FPS con GPU.
- La focal estimada sin dato del usuario no sirve para medir. Con giros leves o una escena plana no se puede determinar y se conserva la asumida. También se conserva si los puntos se concentran en el centro y la mejora no es clara: en `esferas`/`fuerte` recortada, con la verdadera 33 % mayor que la asumida, quedan 2 px de p99.

| Riesgo | Señal | Respuesta |
|---|---|---|
| Las fotos reales rinden peor que lo sintético | Control después de T14 o T21 | Subir `tolCensus`, revisar `errorP90`; si domina la distorsión, sumar un parámetro radial al ajuste |
| Memoria en teléfonos | La pestaña se recarga al procesar | Calidad 480 por defecto en móvil y 4 direcciones; el límite se comprueba antes de reservar |
| Tiempo en teléfonos (sin medir) | Más de 10 s a 480 | Repartir las direcciones del SGM en varios workers; el contrato no cambia |
| `vue-greenborn-image-viewer/dist` no está versionado | La demo no compila en un clon limpio | Compilar ese paquete antes o usar `^1.0.4` de npm |
| El worker no carga con otro empaquetador | `WORKER_FALLIDO` | `crearWorker` y el subpath `./worker/archivo`; T20 lo prueba |
| Un subagente cambia un contrato | Falla `contrato.test.js` | Volver al contrato o decidirlo con el integrador |

## 11. Decisiones del usuario

| # | Pregunta | Recomendación, y qué se hace si no se decide |
|---|---|---|
| 1 | ¿Nombre `@greenborn/profundidad-3d`? | Sí. Alternativa: `@greenborn/estereo-3d`. Hay que confirmarlo **antes de T00** |
| 2 | ¿Solo front y motor propio, sin OpenCV.js ni ML? | Sí. Una segunda etapa puede sumar un modelo ML como fuente opcional de profundidad |
| 3 | ¿T05 con `opus` y el resto con `sonnet`? | Sí. Sin respuesta, `sonnet` en todas, según la preferencia registrada |
| 4 | ¿Demo en Vue para reutilizar `GbImageViewer`? | Sí. El paquete sigue sin depender de Vue |
| 5 | ¿Puede aportar pares de fotos propias para T21, idealmente uno ya después de T14? | Sí: es la única validación real. Sin fotos, el README aclara que solo se probó con pares sintéticos |
| 6 | ¿En qué teléfono se mide? | Uno de gama media. Sin dato, el rendimiento móvil queda como no verificado |
| 7 | ¿Publicar en npm al terminar? | Después de T21. Requiere un token puntual del usuario; hasta entonces se usa por `file:` |

## 12. Avance

| Fecha | Tarea | Resultado |
|---|---|---|
| 2026-12-26 | Plan | Redactado. Algoritmos de 2.4 y 2.5 y código del anexo A comprobados con un prototipo descartable (2.9) |
| 2026-12-26 | T00 a T12 | Hechas. `npm test`: 157 en verde, 0 fallos, 1 `todo` (T05, variante `fuerte` con focal 25 % corta, en decisión) |
| 2026-12-26 | T13, T14 | En curso |
| 2026-12-26 | T16 | Criterio de las filas "Rellena" precisado en la sección 3: zona con información de la segunda foto y fila propia para las variantes desalineadas (`rellenaDesalineadas` en `presupuestos.json`, clave nueva; no cambia ningún tope existente) |
| 2026-12-26 | T13 a T19 | Hechas (registradas al integrar). |
| 2026-12-26 | T20 | `procesarPar` deja de pasar `bordes` a `rellenarHuecos` (previsto en T07, recomendado por T16); `rellenarHuecos` conserva la opción. `bench/calidad.mjs` compara ahora "con bordes". En `test/procesar.test.js`, `esferas`/`mano` rellena pasa de 3 % a 6 % de error > 2 px a 320 x 240 (dio 3,20 %): el tope anterior salía de la fila `alineado`; es el de `rellenaDesalineadas` por 2. `presupuestos.json` sin cambios. README, workflow y documentos del monorepo |
| 2026-12-26 | Verificación (9) | `estado --exigir` 53/53; `npm test` 204/204; `bench --estricto` y `calidad --estricto` dentro; `tamanos` 16.416 bytes gzip; `test:navegador` sin fallas; `vite build demo` sin errores; `npm pack` en proyecto Vite vacío con worker y visor (compilado y desarrollo); GLB importado en Blender 4.3.2 (orientación, textura y escala correctas); búsquedas en `src/` sin resultados |
| 2026-12-27 | Auditoría y correcciones (lotes A a G) | Contratos cambiados: aviso `PROFUNDIDAD_VACIA` (5.8, 5.11); `corte` y `corteEnBorde` finitos > 0 en `crearMalla` y `min` de ambos sobre bordes; `detalle` uniforme en `OPCION_INVALIDA` (`{ clave }`) y `POCAS_COINCIDENCIAS` (`{ cantidad, minimo }`); `semilla` negativa rechazada en `estimarRectificacion`; nombre restringido y `textura.png` por defecto en `codificarImagen`; argumento no clonable en el worker: `OPCION_INVALIDA`; tipos de arreglo estrictos en la validación; `PROFUNDIDAD_SIN_TOPES_DE_TIEMPO` en el workflow. `test/procesar` usa `mascaraRellena` del bench y los topes de `presupuestos.json`, con 0,5 puntos menos de densidad rellena. `presupuestos.json` sin cambios |

**Pendiente:**

- **Defecto en `vue-greenborn-image-viewer` (no se tocó).** `escalaActual` redondea `escala de ajuste x devicePixelRatio` al entero más cercano cuando es 1 o más: puede redondear hacia arriba y, en "Ajustar", la imagen queda más grande que el contenedor (en el móvil emulado se ve al 125 % y recortada). La demo lo compensa con `overflow: auto`. Corregirlo en ese paquete (versión nueva y publicación).
- Tareas largas de 70 a 150 ms en el hilo principal **al mostrar** el resultado (durante `procesar` no hubo ninguna de más de 50 ms, que es lo que fija la sección 3).
- FPS del visor con GPU real y visible, teléfonos reales y fotos reales (T21).
- El bundle de la demo pesa 898 KB (246 KB gzip) y Vite avisa por el tamaño.

---

## Anexo A. Código de referencia

Ejecutado en el prototipo con los resultados de 2.9. Se puede reorganizar en los archivos de cada tarea; si se cambia la matemática, volver a medir.

### A.1 Ajuste de la rectificación (T05)

`parametros = [ryI, rzI, rxD, ryD, rzD, ln(escala)]`. Falta aplicar el recentrado descrito en T05.

```js
// Rz · Ry · Rx, por filas
const rotacion = (rx, ry, rz) => {
  const ca = Math.cos(rx), sa = Math.sin(rx), cb = Math.cos(ry), sb = Math.sin(ry), cc = Math.cos(rz), sc = Math.sin(rz);
  return [cc * cb, cc * sb * sa - sc * ca, cc * sb * ca + sc * sa, sc * cb, sc * sb * sa + cc * ca, sc * sb * ca - cc * sa, -sb, cb * sa, cb * ca];
};
// Original → rectificada: K · Q · K⁻¹ · E(escala alrededor del centro)
const homografia = (Q, f, cx, cy, e) => {
  const m = [];
  for (let i = 0; i < 3; i++) m.push(Q[3 * i] * e / f, Q[3 * i + 1] * e / f, Q[3 * i + 2] - (Q[3 * i] * cx + Q[3 * i + 1] * cy) * e / f);
  return Float64Array.of(f * m[0] + cx * m[6], f * m[1] + cx * m[7], f * m[2] + cx * m[8],
    f * m[3] + cy * m[6], f * m[4] + cy * m[7], f * m[5] + cy * m[8], m[6], m[7], m[8]);
};
const filaY = (H, x, y) => (H[3] * x + H[4] * y + H[5]) / (H[6] * x + H[7] * y + H[8]);
export const homografias = (p, f, cx, cy) => [homografia(rotacion(0, p[0], p[1]), f, cx, cy, 1), homografia(rotacion(p[2], p[3], p[4]), f, cx, cy, Math.exp(p[5]))];

// pares: Float64Array [xi, yi, xd, yd, ...] ya filtrados por RANSAC. Gauss-Newton con pesos de Tukey y regularización.
export function ajustarRectificacion(pares, f, cx, cy, resolver, regularizacion = 1e-6) {
  const n = pares.length / 4, p = new Float64Array(6);
  const residuos = q => {
    const [A, B] = homografias(q, f, cx, cy), r = new Float64Array(n);
    for (let i = 0; i < n; i++) r[i] = filaY(A, pares[4 * i], pares[4 * i + 1]) - filaY(B, pares[4 * i + 2], pares[4 * i + 3]);
    return r;
  };
  let r = residuos(p);
  for (let it = 0; it < 30; it++) {
    const J = [];
    for (let k = 0; k < 6; k++) { const q = p.slice(); q[k] += 1e-5; J.push(residuos(q).map((v, i) => (v - r[i]) / 1e-5 / f)); }
    const mediana = r.map(Math.abs).sort()[n >> 1], piso = it < 4 ? 4 : it < 8 ? 1.5 : 0.5;   // px: primero tolerante, después estricto
    const c = 4.685 * Math.max(piso, 1.4826 * mediana);
    const w = r.map(v => Math.abs(v) < c ? (1 - (v / c) ** 2) ** 2 : 0);
    const A = new Float64Array(36), b = new Float64Array(6);
    for (let i = 0; i < 6; i++) {
      let s = 0; for (let k = 0; k < n; k++) s += w[k] * J[i][k] * r[k] / f;
      b[i] = -s / n - regularizacion * p[i];
      for (let j = 0; j < 6; j++) { let t = 0; for (let k = 0; k < n; k++) t += w[k] * J[i][k] * J[j][k]; A[6 * i + j] = t / n + (i === j ? regularizacion : 0); }
    }
    const paso = resolver(A, b, 6);          // eliminación de Gauss con pivoteo; null si es singular
    if (paso === null) return null;
    for (let i = 0; i < 6; i++) p[i] += paso[i];
    r = residuos(p);
    if (Math.hypot(...paso) < 1e-7) break;
  }
  return { parametros: p, residuos: r };
}
```

Modelo de RANSAC, con `X = (x - cx)/ancho` e `Y = y - cy`: `Yi - Yd = p0 + p1·Xi + p2·Xd + p3·Yd/ancho`. Cuatro pares por muestra, 500 iteraciones, umbral 8 px. En estas unidades los límites de T05 equivalen a `|p1|, |p2| <= 0,5·ancho` y `|p3| <= 0,3·ancho`.

### A.2 Agregación SGM (T06)

```js
// C: Uint8Array(W*H*D), índice (y*W + x)*D + d. Devuelve S con el mismo índice.
export function agregar(C, gris, W, H, D, { P1, P2, P2min, direcciones }) {
  const S = new Uint16Array(W * H * D), paso = D + 2;            // una celda de guarda a cada lado de d
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
  for (let k = 0; k < direcciones; k++) {
    const dx = DIRS[k][0], dy = DIRS[k][1];
    let previa = new Uint16Array(W * paso).fill(65535), actual = new Uint16Array(W * paso).fill(65535);
    let minPrevia = new Uint16Array(W), minActual = new Uint16Array(W);
    const alReves = dy < 0, derecha = dx >= 0;
    for (let yy = 0; yy < H; yy++) {
      const y = alReves ? H - 1 - yy : yy;
      for (let xx = 0; xx < W; xx++) {
        const x = derecha ? xx : W - 1 - xx, i = y * W + x, o = i * D, q = x * paso + 1, px = x - dx, py = y - dy;
        let m = 65535;
        if (px < 0 || px >= W || py < 0 || py >= H) {
          for (let d = 0; d < D; d++) { const c = C[o + d]; actual[q + d] = c; S[o + d] += c; if (c < m) m = c; }
          minActual[x] = m; continue;
        }
        const L = dy === 0 ? actual : previa, m0 = (dy === 0 ? minActual : minPrevia)[px], p = px * paso + 1;
        const salto = Math.abs(gris[i] - gris[py * W + px]);
        let p2 = (P2 * 8 / (8 + salto)) | 0; if (p2 < P2min) p2 = P2min;   // cambiar de profundidad es barato donde hay borde
        const tope = m0 + p2;
        let a = 65535, b = L[p];
        for (let d = 0; d < D; d++) {
          const c = L[p + d + 1];
          let v = b;
          if (a + P1 < v) v = a + P1;
          if (c + P1 < v) v = c + P1;
          if (tope < v) v = tope;
          v += C[o + d] - m0;
          actual[q + d] = v; S[o + d] += v; if (v < m) m = v;
          a = b; b = c;
        }
        minActual[x] = m;
      }
      if (dy !== 0) { let t = previa; previa = actual; actual = t; t = minPrevia; minPrevia = minActual; minActual = t; }
    }
  }
  return S;
}
```
