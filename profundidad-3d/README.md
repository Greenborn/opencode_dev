# @greenborn/profundidad-3d

Detección de bordes en una imagen y, con dos fotos desfasadas de la misma escena, profundidad y modelo 3D en el navegador, con visor y exportación a PLY, OBJ y GLB. JavaScript puro, sin dependencias en el núcleo; las fotos no salen del equipo del usuario.

**Estado: 0.0.1, sin publicar en npm.** Probado solo con pares sintéticos: falta probarlo con fotos reales y en teléfonos reales.

## Instalación

Mientras no esté en npm se referencia por ruta:

```bash
npm install ../profundidad-3d three @greenborn/controles-juego
```

`three` (>= 0.170) y `@greenborn/controles-juego` (^0.1.0) son peers opcionales: solo hacen falta para `./three` y `./visor`. `three` se recibe por parámetro. Node >= 20.

## Uso mínimo (worker y visor)

```js
import * as THREE from 'three';
import { cargarImagen } from '@greenborn/profundidad-3d/navegador';
import { crearProcesador } from '@greenborn/profundidad-3d/worker';
import { crearVisor } from '@greenborn/profundidad-3d/visor';

const procesador = crearProcesador();
const izquierda = await cargarImagen(archivoIzquierdo);   // File, Blob o URL
const derecha = await cargarImagen(archivoDerecho);
const resultado = await procesador.procesar(izquierda, derecha, {}, {
  alProgresar: ({ etapa, fraccion }) => console.log(etapa, fraccion),
});

const visor = crearVisor({
  THREE,
  contenedor: document.querySelector('#visor'),           // con tamaño propio y position: relative
  alFallar: error => console.error(error),
});
visor.mostrar(resultado.malla, { textura: resultado.textura });
```

Al terminar: `visor.destruir()` y `procesador.destruir()`. Probado con Vite (desarrollo y compilación) sin configuración extra. Con otro empaquetador que no resuelva `new URL('./profundidad.worker.js', import.meta.url)`, pasar `crearProcesador({ crearWorker })` usando el subpath `./worker/archivo`.

Sin worker (Node o un worker propio): `procesarPar(izquierda, derecha, opciones, alProgresar)`, síncrona.

## Partes

| Import | Contenido |
|---|---|
| `.` | `procesarPar`, `OPCIONES`, `combinarOpciones`, mapas, imagen, `ErrorProfundidad` |
| `./bordes` | `detectarBordes` (Canny), `suavizar`, `gradiente`, `umbralesAutomaticos` |
| `./registro` | esquinas, emparejado, rectificación y homografías |
| `./estereo` | `calcularDisparidad` (Census y SGM), `rellenarHuecos`, `medianaGuiada` |
| `./malla` | `aProfundidad`, `crearMalla`, `crearNube`, `focalDesde35mm` |
| `./exportar` | `exportarPLY`, `exportarOBJ`, `exportarGLB` |
| `./sintetico` | pares sintéticos con verdad conocida y métricas |
| `./navegador` | `cargarImagen` (aplica EXIF), `dibujarEnLienzo`, `codificarImagen`, `descargar` |
| `./worker`, `./worker/archivo` | cliente y archivo del worker |
| `./three`, `./visor` | adaptador three.js y visor con órbita y zoom |

Solo bordes, con una imagen: `detectarBordes(aGris(imagen)).bordes`.

## Opciones

Parciales; una clave desconocida o fuera de rango lanza `OPCION_INVALIDA`. `null` significa "calcular". Con `rectificar: false` no se detectan eje ni orden: `'auto'` equivale a `'horizontal'` y `'directo'`.

| Opción | Por defecto | Para qué |
|---|---|---|
| `ladoMaximo` | 640 | Lado mayor de trabajo (no amplía) |
| `ladoTextura` | 2048 | Lado mayor de la textura |
| `eje` | `'auto'` | `'horizontal'` o `'vertical'` |
| `orden` | `'auto'` | `'directo'` o `'invertido'` |
| `rectificar` | `true` | Corrige giro y desalineación |
| `focalPx` | `null` | Focal en px de la foto original |
| `lineaBase` | `null` | Distancia entre tomas; con `focalPx` la profundidad es métrica |
| `bordes` | `sigma 1, umbralBajo 40, umbralAlto 100` | Canny |
| `registro` | `puntosMaximos 1500, distanciaMaxima 64, razon 0.85, umbral 8, iteraciones 500, semilla 1, regularizacion 1e-6` | Emparejado y rectificación |
| `estereo` | `dispMin null, numDisp null, tolCensus 4, P1 16, P2 200, P2min 60, direcciones 8, toleranciaLR 1, minRegion 100` | SGM |
| `refinado` | `rellenar true, mediana true, radio 3, sigmaColor 12` | Huecos y suavizado |
| `profundidad` | `relacion 4` | Sin calibrar: cociente entre lo lejano y lo cercano |
| `malla` | `paso 2, corte 1.5, corteEnBorde 0.75` | Densidad y corte entre superficies; `corte` y `corteEnBorde` mayores que 0, y sobre un borde rige el menor |

Errores (`error.codigo`): `IMAGEN_INVALIDA`, `MEDIDAS_DISTINTAS`, `OPCION_INVALIDA`, `MEMORIA_INSUFICIENTE`, `POCAS_COINCIDENCIAS`, `SIN_DISPARIDAD`, `CARGA_FALLIDA`, `OCUPADO`, `CANCELADO`, `WORKER_FALLIDO`, `SIN_WEBGL`. Avisos en `resultado.avisos`: `ORDEN_AMBIGUO`, `RECTIFICACION_POBRE`, `POCO_DESFASE`, `FOCAL_ASUMIDA`, `COBERTURA_BAJA`, `PROFUNDIDAD_VACIA` (ningún píxel con profundidad y malla vacía, por ejemplo con focal, línea base y el orden forzado al revés).

`error.detalle` es `{ clave }` en `OPCION_INVALIDA` y `{ cantidad, minimo }` en `POCAS_COINCIDENCIAS`. `datos` debe ser del tipo de arreglo que corresponde (imagen RGBA `Uint8ClampedArray`, gris y máscara `Uint8Array`, mapa `Float32Array`; `suavizar` admite gris o mapa): otro tipo lanza `IMAGEN_INVALIDA`.

- En el worker, un argumento que no se puede clonar (una función, un `reactive` de Vue: pasar `toRaw` o un objeto plano) rechaza con `OPCION_INVALIDA`.
- `codificarImagen` nombra la textura `textura.jpg` o `textura.png` según el tipo; un `nombre` propio solo admite letras sin acentos, números, `.`, `_` y `-`.

## Cómo tomar las fotos

- La misma cámara y el mismo zoom en las dos.
- Mover la cámara de costado entre 1/30 y 1/10 de la distancia al objeto (a 1 m, de 3 a 10 cm).
- Sin girar, inclinar, avanzar ni retroceder.
- Escena quieta y con textura; evitar vidrios, espejos y reflejos.

## Resultados medidos

Pares sintéticos de 640 x 480 con opciones por defecto, Node 24, Ryzen 7 5700G (26 de diciembre de 2026).

| Medida | Valor |
|---|---|
| `procesarPar` 640 x 480, 64 disparidades | 1,2 s |
| `procesarPar` 960 x 720, 112 disparidades | 3,8 s |
| Densidad, `escalones` y `esferas` (antes de rellenar) | 96,7 a 99,2 % |
| Error > 2 px, `escalones` y `esferas` (antes de rellenar) | 0,4 % o menos |
| Error > 2 px tras rellenar, `escalones` y `esferas` | 0,8 a 2,5 % |
| Error > 2 px tras rellenar, `sinTextura` (caja lisa) | 6 a 8 % |
| Error relativo mediano de Z, con focal y línea base | 0,2 a 3,7 % |
| Núcleo más `procesarPar`, minificado y gzip | 16 KB |

No medido: fotos reales, teléfonos reales y FPS del visor con GPU.

## Precisión y limitaciones

- Zonas lisas, repetitivas, brillantes o transparentes: huecos o errores; el relleno extiende el fondo sobre los objetos lisos.
- Lo que se mueve entre las dos fotos sale a una profundidad falsa.
- Se pierde una franja a la izquierda de la referencia, tan ancha como la mayor disparidad.
- Es un relieve de una sola vista: al girar el modelo se ven los huecos de lo que la cámara no veía.
- Sin focal ni línea base las proporciones de profundidad son estimadas. La rectificación estimada hace que la medida métrica sea aproximada.
- La focal estimada sin dato no sirve para medir. Una focal dada errada no se corrige (con giros de 5° y 25 % de error, hasta 2 px de error vertical).
- No corrige distorsión de lente: con gran angular aumenta el error hacia las esquinas.
- Quedan vértices aislados con profundidad errónea (en `escalones`, 103 de 73.111 más allá del fondo).

## Desarrollo

```bash
npm test
npm run bench -- --estricto   # tiempos
node bench/calidad.mjs        # calidad, 3 escenas x 5 variantes
npm run tamanos
PROFUNDIDAD_SIN_TOPES_DE_TIEMPO=1 npm test   # sin exigir los topes de tiempo (equipos lentos, CI)
npm run dev                   # demo en el puerto 5175
npm run test:navegador        # demo en Chrome; usa el puerto 5175
```

La demo usa `@greenborn/vue-greenborn-image-viewer` por `file:`, y su `dist` no está versionado: en un clon limpio, compilar ese paquete antes. Plan y contratos: [PLAN_PROFUNDIDAD_3D.md](https://github.com/Greenborn/opencode_dev/blob/main/PLAN_PROFUNDIDAD_3D.md) en el repositorio.
