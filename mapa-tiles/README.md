# @greenborn/mapa-tiles

Mapas tileados 2D para juegos web, pensados para rendir en celulares y en escritorio: ortogonal (cenital y
plataformas), isométrico, isométrico escalonado y hexagonal, finitos o infinitos por chunks.

> **Versión 0.0.1, sin publicar en npm.** Todas las partes están implementadas. Todavía **no se midió en celulares
> reales**: los presupuestos móviles y el umbral de la ruta de campo (12 px) son provisorios.
> Diseño y contratos en [`PLAN_MAPA_TILES.md`](../PLAN_MAPA_TILES.md).

- Sin dependencias en runtime. JavaScript ESM, sin paso de build. Node 20 o más para las pruebas y para usar sin DOM.
- Render WebGL2 con un draw call por capa: los tiles viven en una textura y la GPU arma la geometría. Mover la cámara
  no sube datos.
- Se importa por partes: un juego ortogonal no carga código hexagonal, de Tiled ni de luces.

## Uso

```js
import { crearMapa, crearCamara, soportaWebGL2 } from '@greenborn/mapa-tiles';
import { ortogonal } from '@greenborn/mapa-tiles/proyecciones';
import { cargarAtlas } from '@greenborn/mapa-tiles/atlas';
import { crearBucle } from '@greenborn/mapa-tiles/bucle';

const atlas = await cargarAtlas({ fuentes: [{ origen: '/tiles.png', anchoTile: 16, altoTile: 16 }] });
const mapa = crearMapa({ proyeccion: ortogonal({ anchoTile: 16, altoTile: 16 }) });
const suelo = mapa.agregarCapa({ nombre: 'suelo', opaca: true });
mapa.rellenar(suelo.indice, 0, 0, 100, 100, 1);

const camara = crearCamara({ x: 800, y: 800, zoom: 3 });
// El respaldo se descarga solo en los equipos que lo necesitan.
const crear = soportaWebGL2()
  ? (await import('@greenborn/mapa-tiles/webgl2')).crearRenderizadorWebGL2
  : (await import('@greenborn/mapa-tiles/canvas2d')).crearRenderizadorCanvas2D;
const lienzo = document.querySelector('canvas');
const renderizador = crear({ lienzo, mapa, camara, atlas });

const ancho = lienzo.clientWidth, alto = lienzo.clientHeight, dpr = Math.min(devicePixelRatio, 2);
camara.fijarMedidas(ancho, alto, dpr);
renderizador.redimensionar(Math.round(ancho * dpr), Math.round(alto * dpr));

// Solo se dibuja si algo cambió o quedan chunks por subir.
let pendiente = true, camaraVista = -1, mapaVisto = -1;
crearBucle({
  actualizar: dt => camara.actualizar(dt),
  hayCambios: () => pendiente || camara.version !== camaraVista || mapa.version !== mapaVisto,
  dibujar: ahora => {
    camaraVista = camara.version;
    mapaVisto = mapa.version;
    pendiente = renderizador.dibujar(ahora);
  },
}).iniciar();
```

El lienzo necesita un tamaño fijado por CSS. Con tiles animados se crea un animador (`crearAnimador`), se pasa al
renderizador y se dibuja en todos los cuadros (o cuando toque `animador.proximoCambio`).

La entrada (teclado, mouse, táctil, gamepad), la orientación y la pantalla completa las resuelve
`@greenborn/controles-juego`, que es un paquete aparte.

## Partes

El prefijo de todos los subpaths es `@greenborn/mapa-tiles`.

| Subpath | Exporta | Límites |
|---|---|---|
| `.` | `crearMapa`, `crearCamara`, `crearMapaDesdeModelo`, `validarModelo`, `compactarModelo`, `soportaWebGL2`, `ErrorMapaTiles`, `empaquetarCelda`, `idDeCelda`, `orientacionDeCelda`, `voltearH`, `voltearV`, `rotar90` y las constantes | Celda de 16 bits: 8.191 tiles distintos por mapa y 3 bits de volteo. Hasta 16 capas. Coordenadas de tile menores que 2^24 en valor absoluto. Sin rotación de cámara |
| `/proyecciones` | `ortogonal`, `isometrica`, `isometricaEscalonada`, `hexagonal` | Las imágenes isométricas más anchas que la celda se superponen mal con sus vecinas de fila: partirlas o usarlas como sprite |
| `/atlas` | `cargarAtlas`, `crearAtlas`, `planificarAtlas` | Todas las fuentes de tiles con el mismo tamaño de tile. Páginas de hasta 2048 px |
| `/webgl2` | `crearRenderizadorWebGL2`, `pasadaImagen` (fondos con parallax) | La vista no puede superar 63 chunks por eje: usar `zoomMinimoSugerido`. La ruta `campo` exige proyección recta e imagen igual a la celda |
| `/canvas2d` | `crearRenderizadorCanvas2D` | Respaldo reducido: **no dibuja sprites, capas `ordenada`, luz ni fondos** (esas pasadas no implementan `dibujar2D`), y no aplica el tinte de capa. Densidad máxima 1 por defecto |
| `/sprites` | `crearLoteSprites`, `pasadaSprites`, `ordenarPorClave` | Lote de 1 a 65.535 sprites de capacidad fija. Solo WebGL2. La capa ordenada tiene que usar el mismo atlas |
| `/animaciones` | `crearAnimador` | No compartir un animador entre renderizadores. Las capas con atlas propio no se animan |
| `/autotile` | `aplicarAutotile`, `reglasBlob47`, `reglasAristas16`, `reglasEsquinas16`, `reglasHex64`, `mascaraVecinos`, `BLOB_47` | Origen y destino son capas distintas |
| `/colisiones` | `crearFormas`, `crearColisionador`, `crearResultado`, `FORMA` | `moverCaja` y `solapa` solo en ortogonal. Ignora desplazamiento y parallax de capa. No es un motor de física |
| `/caminos` | `crearRejilla`, `crearBuscador`, `crearCampoFlujo`, `crearBuscadorEnWorker` | Rejilla de tamaño fijo (una ventana del mapa), costos de 0 a 255 |
| `/caminos/worker` | Script del Web Worker (no exporta nombres) | El worker lo crea el consumidor |
| `/luz` | `crearCampoLuz`, `calcularVision`, `pasadaLuz` | Ventana de `lado` potencia de 2 (hasta 1024). Modo `suave` solo en ortogonal e isométrica. Parallax 1. Solo WebGL2 |
| `/tiled` | `importarTMJ` | Ver [Tiled](#tiled) |
| `/tiled/tmx` | `importarTMX` | Ver [Tiled](#tiled) |
| `/binario` | `codificarMapa`, `decodificarMapa`, `leerIndice`, `leerChunk` | Formato propio GBTM 1. Sin compresión además de RLE: comprimir en el servidor (Brotli o gzip) |
| `/streaming` | `crearGestorChunks` | La función `cargar` la da el consumidor. Entrega como máximo 2 chunks por cuadro y por capa |
| `/bucle` | `crearBucle`, `crearCalidadAdaptativa`, `crearMedidor` | |
| `/controles` | `conectarCamara` (puente con `@greenborn/controles-juego`, sin importarlo) | `desplazar` tiene que configurarse con sensibilidad 1. Con `controles-juego` 0.1.0 el zoom por pellizco va al centro de la vista |

### Web Worker de caminos

```js
import { crearRejilla, crearBuscadorEnWorker } from '@greenborn/mapa-tiles/caminos';

const rejilla = crearRejilla({ x: 0, y: 0, ancho: 256, alto: 256, topologia: 'recta8' });
const buscador = crearBuscadorEnWorker({
  rejilla,
  crearWorker: () => new Worker(new URL('@greenborn/mapa-tiles/caminos/worker', import.meta.url), { type: 'module' }),
});
const camino = await buscador.buscar(0, 0, 20, 12); // Int32Array de pares tx, ty; vacío si no hay camino
```

Probado con `vite build` (Vite 8). Con otros empaquetadores no se comprobó.

### Tiled

`importarTMJ(datos, { resolver })` e `importarTMX(texto, { resolver })` devuelven un modelo neutro que se carga con
`crearMapaDesdeModelo(modelo, { proyeccion, atlas })`. `resolver(ruta)` hace falta para los tilesets externos.

- Soportado: orientaciones ortogonal, isométrica, escalonada y hexagonal; mapas finitos e infinitos; datos en arreglo,
  CSV o base64 (sin comprimir, gzip o zlib); capas de tiles, objetos, imagen y grupos; animaciones y propiedades.
- Se ignora, con un mensaje en `modelo.avisos`: Wang sets, plantillas, texto, formas de colisión de los tiles,
  `renderorder` distinto de `right-down`, tilesets de imágenes sueltas, entre otros.
- Error `TILED_NO_SOPORTADO`: compresión zstd, orientación desconocida o más de 8.191 tiles usados.

### Errores

Todos son `ErrorMapaTiles` con un `codigo` (`OPCION_INVALIDA`, `SIN_WEBGL2`, `BINARIO_INVALIDO`, etc.). Los argumentos
se validan al crear los objetos, no en el camino caliente.

## Tamaños

gzip medido con `npm run tamanos`; los topes están en `scripts/tamanos.json`. Un uso mínimo ortogonal (mapa, cámara,
atlas y WebGL2) pesa unos 17 KB; el renderizador `/webgl2` solo, unos 11 KB.

## Demo

Solo dentro del monorepo: usa `../controles-juego` como dependencia de desarrollo.

```bash
npm install
npm run dev              # http://localhost:5175 (puerto fijo)
npm run dev:movil        # igual, visible desde la red local para probar con un celular
npm run demo:build       # compila en demo/dist
```

El selector de arriba cambia de escenario (también `?escenario=<id>`). **Métricas** muestra tiempos, draw calls y
memoria de GPU; **Opciones**, los controles de cada escenario.

| Escenario | Qué muestra |
|---|---|
| `ortogonal` | Mapa de 512 x 512 con cuatro capas, animados, volteos y edición con el puntero |
| `plataformas` | Parallax, pendientes, plataformas de un sentido y personaje |
| `isometrico` | Edificios altos y personajes por delante y por detrás |
| `escalonado` | Isométrico escalonado en ambos ejes e índices |
| `hexagonal` | Ambos ejes, vecinos y distancia bajo el puntero |
| `infinito` | Terreno generado en un worker con carga y descarte de chunks |
| `autotile` | Pincel con las cuatro reglas |
| `luz` | Visión, zonas exploradas y antorchas |
| `caminos` | A* en un worker y campo de flujo |
| `tiled` | Importación de `.tmj` y `.tmx` y tamaño en formato binario |
| `estres` | Capas, sprites, zoom, ruta, densidad y renderizador ajustables |

Parámetros de la URL: `?render=canvas2d` fuerza el respaldo y `?ruta=instancias|campo` fija la ruta de dibujo.

## Desarrollo

```bash
npm test                   # pruebas en Node
npm run test:navegador     # demo en Chrome, móvil y escritorio emulados (-- --escenario=id, --capturas=carpeta)
npm run test:visual        # imagen en SwiftShader contra una referencia calculada por CPU
npm run bench              # tiempos y asignaciones contra bench/presupuestos.json (-- --estricto)
npm run bench:navegador    # rendimiento en Chrome con la GPU del equipo (-- --escena=id)
npm run tamanos            # gzip por subpath y tree-shaking
npm run estado             # exportaciones del contrato que faltan implementar
```

Las pruebas en navegador usan el Chrome instalado; `CHROME_PATH` permite elegir otro ejecutable.

## Licencia

MIT.
