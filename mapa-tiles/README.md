# @greenborn/mapa-tiles

Mapas tileados 2D para juegos web, pensados para rendir en celulares de gama baja y en escritorio:
ortogonal (cenital y plataformas), isométrico, isométrico escalonado y hexagonal, finitos o infinitos por chunks.

> **Estado: andamiaje (0.0.1), sin publicar.** Están fijados los contratos, los tests, los benchmarks y el armazón de la demo.
> El mapa todavía no se dibuja: las funciones pendientes lanzan `ErrorMapaTiles` con código `NO_IMPLEMENTADO`.
> `npm run estado` las lista. El plan de implementación está en [`PLAN_MAPA_TILES.md`](../PLAN_MAPA_TILES.md).

- Sin dependencias en runtime. JavaScript ESM, sin paso de build.
- Un draw call por capa: los tiles viven en una textura y la GPU arma la geometría. Mover la cámara no sube datos.
- Se importa por partes: un juego ortogonal no carga código hexagonal, de Tiled ni de luces.

## Partes

| Subpath | Contenido | Estado |
|---|---|---|
| `.` | Mapa por chunks, cámara, celdas, modelo neutro, `soportaWebGL2` | Celdas, errores y `soportaWebGL2` listos |
| `/proyecciones` | `ortogonal`, `isometrica`, `isometricaEscalonada`, `hexagonal` | Pendiente |
| `/atlas` | Carga y reempaquetado de tilesets y sprites | Pendiente |
| `/webgl2` | Renderizador principal y fondos con parallax | Pendiente |
| `/canvas2d` | Respaldo para equipos sin WebGL2 | Pendiente |
| `/sprites` | Lotes de sprites con orden por profundidad | Pendiente |
| `/animaciones` | Tiles animados en GPU | Pendiente |
| `/autotile` | Blob de 47, aristas, esquinas y hexagonal | Tabla `BLOB_47` lista |
| `/colisiones` | Cajas contra tiles, pendientes, plataformas de un sentido, rayos | Constantes listas |
| `/caminos`, `/caminos/worker` | A*, campo de flujo y versión en Web Worker | Pendiente |
| `/luz` | Niebla de guerra, visión y luz por tile | Pendiente |
| `/tiled`, `/tiled/tmx` | Importación de `.tmj` y `.tmx` | Pendiente |
| `/binario` | Formato propio compacto (GBTM) | Pendiente |
| `/streaming` | Carga y descarte de chunks alrededor de la cámara | Pendiente |
| `/bucle` | Bucle, calidad adaptativa y medidor de tiempos | `crearMedidor` listo |
| `/controles` | Puente con `@greenborn/controles-juego` | Pendiente |

## Uso previsto

Así va a usarse cuando esté implementado. **Hoy este código lanza `NO_IMPLEMENTADO`.**

```js
import { crearMapa, crearCamara, soportaWebGL2 } from '@greenborn/mapa-tiles';
import { ortogonal } from '@greenborn/mapa-tiles/proyecciones';
import { cargarAtlas } from '@greenborn/mapa-tiles/atlas';

const atlas = await cargarAtlas({ fuentes: [{ origen: '/tiles.png', anchoTile: 16, altoTile: 16 }] });
const mapa = crearMapa({ proyeccion: ortogonal({ anchoTile: 16, altoTile: 16 }) });
const suelo = mapa.agregarCapa({ nombre: 'suelo', opaca: true });
mapa.rellenar(suelo.indice, 0, 0, 100, 100, 1);

const camara = crearCamara({ x: 800, y: 800, zoom: 3 });
// El respaldo se descarga solo en los equipos que lo necesitan.
const crear = soportaWebGL2()
  ? (await import('@greenborn/mapa-tiles/webgl2')).crearRenderizadorWebGL2
  : (await import('@greenborn/mapa-tiles/canvas2d')).crearRenderizadorCanvas2D;
const renderizador = crear({ lienzo, mapa, camara, atlas });
```

La entrada (teclado, mouse, táctil, gamepad), la orientación y la pantalla completa las resuelve `@greenborn/controles-juego`.

## Desarrollo

```bash
npm install
npm run dev              # demo en http://localhost:5175
npm run dev:movil        # igual, visible desde la red local para probar con un celular
npm test                 # contrato, formato de celda y herramientas de prueba
npm run test:navegador   # demo en Chrome, en móvil y escritorio emulados
npm run bench            # tiempos y asignaciones contra bench/presupuestos.json
npm run tamanos          # gzip por subpath y tree-shaking contra scripts/tamanos.json
npm run estado           # qué falta implementar
```

`npm run test:navegador` usa el Chrome instalado; `CHROME_PATH` permite elegir otro ejecutable.

## Licencia

MIT.
