# @greenborn/greenborn-voces

Generación de voz local (TTS) para Node.js: catálogo de modelos Supertonic, Kokoro, Pocket TTS (Kyutai), Kitten TTS 2 Mini y Piper con nivel de humanidad/roboticidad, CLI para instalar modelos con barra de progreso, múltiples voces e idiomas, y exportación a WAV. Pensado para usarse desde un backend Node o por línea de comandos.

**Estado: 0.3.0.** Usa `sherpa-onnx-node` 1.13.8 para Supertonic/Kokoro/Piper (compilado para Linux, macOS y Windows). Pocket TTS descarga su propio binario de Kyutai y Kitten TTS 2 Mini usa un entorno Python aislado. Después de instalar, la generación es local y sin servicios externos ni claves.

## Instalación

```bash
npm install @greenborn/greenborn-voces
```

Cuando no está en npm:

```bash
npm install ./greenborn-voces
```

La primera instalación baja el binario nativo de `sherpa-onnx-node` para la plataforma. Node >= 20. Para descomprimir los modelos se usa el comando `tar` del sistema con soporte bzip2 (Linux y macOS lo traen).

Los modelos no se incluyen en el paquete: se instalan aparte y se guardan fuera de `node_modules` (por defecto en `.greenborn-voces/` dentro del directorio actual, o donde indique `GREENBORN_VOCES_DIR` / `--directorio`). Instalar un modelo nunca reemplaza ni borra los demás: cada uno queda en su propia carpeta y todos los instalados aparecen en el catálogo y en la selección interactiva.

Requisitos adicionales según el modelo:
- **Pocket TTS**: se descarga un binario oficial de Kyutai por plataforma (Linux x64/arm64, macOS x64/arm64, Windows x64) desde GitHub Releases y los pesos desde Hugging Face. En Unix necesita `tar` con gzip y `unzip` para el paquete `.zip` de Windows (en Windows usa `tar`). La instalación deja precargado el modelo español (~215 MB en caché); al generar por primera vez en otro idioma descarga los pesos de ese idioma dentro de la carpeta del modelo (la caché puede crecer ~100-215 MB por idioma).
- **Kitten TTS 2 Mini**: requiere **Python 3.10+ con `venv`** (`python3-venv` en Debian/Ubuntu) y acceso a PyPI solo durante la instalación. Crea un entorno aislado dentro de la carpeta del modelo con `onnxruntime`, `numpy`, `phonemizer` y `espeakng_loader` (sin PyTorch) y descarga ~55 MB de pesos de Hugging Face. La carpeta instalada ocupa ~240 MB.

## CLI

Invocado sin parámetros en una terminal, abre un menú interactivo (instalar modelos, ver voces, elegir modelo/voz, escribir el texto y exportar el WAV). También se abre con `greenborn-voces interactivo`. Con argumentos ejecuta el comando indicado:

```bash
greenborn-voces        # menú interactivo
greenborn-voces --ayuda

# Catálogo e instalados
greenborn-voces modelos                # ordenados por humanidad (el menos robótico primero)
greenborn-voces modelos --instalados
greenborn-voces modelos --orden id    # también: humanidad (por defecto) o tamano
greenborn-voces voces --modelo kokoro-int8-multi-lang-v1_0 --idioma es
greenborn-voces voces --modelo sherpa-onnx-supertonic-3-tts-int8-2026-05-11

# Instalar modelo (muestra barra de progreso y extrae)
greenborn-voces instalar sherpa-onnx-supertonic-3-tts-int8-2026-05-11   # el menos robótico
greenborn-voces instalar vits-piper-es_ES-davefx-medium-int8
greenborn-voces instalar kokoro-int8-multi-lang-v1_0
greenborn-voces instalar pocket-tts-multilingue
greenborn-voces instalar kitten-tts-2-mini-es        # requiere Python 3.10+

# Generar y exportar WAV
greenborn-voces generar "Hola, ¿cómo estás?" --modelo sherpa-onnx-supertonic-3-tts-int8-2026-05-11 --voz F1 -o hola.wav
greenborn-voces generar "Hello, how are you?" --modelo sherpa-onnx-supertonic-3-tts-int8-2026-05-11 --voz M1 --idioma en -o hello.wav
greenborn-voces generar "Hola, ¿cómo estás?" --modelo kokoro-int8-multi-lang-v1_0 --voz ef_dora -o hola.wav
greenborn-voces generar "Hola, ¿qué tal?" --modelo pocket-tts-multilingue -o hola.wav
greenborn-voces generar "Good morning" --modelo pocket-tts-multilingue --idioma en -o hello.wav
greenborn-voces generar "Hola" --modelo kitten-tts-2-mini-es --voz lucia -o hola.wav
greenborn-voces generar "Texto desde archivo" --archivo texto.txt --modelo vits-piper-es_ES-davefx-medium-int8 -o salida.wav

# Prompt por stdin, o WAV por stdout
cat texto.txt | greenborn-voces generar --directorio demo/datos -o salida.wav
greenborn-voces generar "Hola" --directorio demo/datos -o - > salida.wav

# Limpiar
greenborn-voces eliminar vits-piper-es_ES-davefx-medium-int8
greenborn-voces ayuda
```

Opciones de `generar`:

| Opción | Descripción |
|---|---|
| `--texto <texto>` / argumento posicional | Texto del prompt. Si no se pasa, lee `--archivo` o stdin. |
| `--archivo <ruta>` | Lee el prompt de un archivo UTF-8. |
| `--modelo, -m <id>` | Modelo a usar. Si no se indica: el único instalado, o el que contiene `--voz`, o el instalado con mayor humanidad (el menos robótico). |
| `--voz <id>` | Voz del modelo (ver `voces`). Por defecto la del modelo (`F1` en Supertonic, `ef_dora` en Kokoro, `lola` en Pocket TTS, `lucia` en Kitten TTS 2, la única en Piper). |
| `--velocidad <n>` | Multiplicador de velocidad (1 por defecto). En Pocket TTS se aplica por remuestreo; en Kitten TTS 2 y Supertonic la usa el modelo. |
| `--idioma <código>` | Idioma para modelos multi-idioma (Supertonic y Pocket TTS; por defecto `es`). En Pocket TTS también elige la voz nativa del idioma (`alba` para inglés/neerlandés, `estelle` francés, `juergen` alemán, `rafael` portugués, `giovanni` italiano, `lola` español). Kitten TTS 2 Mini solo incluye español. En Kokoro el idioma lo define la voz. |
| `--salida, -o <ruta>` | WAV de salida; `-` escribe el binario por stdout. Por defecto `audio.wav`. |
| `--directorio <ruta>` | Directorio de datos (modelos). También `GREENBORN_VOCES_DIR`. |
| `--orden <humanidad\|id\|tamano>` | Orden de `modelos` (por defecto `humanidad`, descendente). |
| `--sin-progreso` | Oculta las barras de progreso. |
| `--json` | Resumen de salida en JSON (en `modelos` y `voces`, listado JSON). |

Las barras de progreso se dibujan en stderr, así que no ensucian el WAV cuando se exporta por stdout.

## Uso como librería (backend Node)

```js
import {
  instalarModelo,
  crearMotor,
  guardarWav,
  listarInstalados,
} from '@greenborn/greenborn-voces'

// Instalar un modelo (una sola vez; si ya está, no re-descarga)
await instalarModelo('vits-piper-es_ES-davefx-medium-int8', {
  directorioDatos: '/var/datos/voces',
  alProgresar: ({ etapa, fraccion, bytes }) => console.log(etapa, fraccion, bytes),
})

// Generar
const motor = await crearMotor({
  modelo: 'vits-piper-es_ES-davefx-medium-int8',
  directorioDatos: '/var/datos/voces',
  hilos: 4, // opcional, CPUs a usar
})

const audio = await motor.generar({
  texto: 'Hola, esto es una prueba.',
  velocidad: 1,
  alProgresar: ({ etapa, fraccion }) => console.log(etapa, fraccion),
})
// audio = { modelo, voz, muestras: Float32Array, frecuenciaMuestreo, duracion }

await guardarWav('/tmp/salida.wav', audio)
// o directamente:
await motor.generarWav({ ruta: '/tmp/salida.wav', texto: 'Hola' })
```

`crearMotor` es asíncrona. Para Kokoro cada voz selecciona su idioma automáticamente. Para Supertonic y Pocket TTS pasá `idioma` (por ejemplo `es` o `en`; por defecto `es` al usar `generar`). `alProgresar` recibe `etapa` (`descargando`, `descargando-modelo`, `extrayendo`, `entorno`, `dependencias`, `verificando`, `generando`, `listo`) y `fraccion` 0..1 (o `null` si es indeterminada). `normalizar: true` (por defecto) lleva el pico a 0.95 para que Kokoro no suene bajo; `normalizar: false` deja las muestras crudas.

### Administración de modelos y paridad con el CLI

Para que otros paquetes administren los modelos instalados y usen las mismas opciones del CLI sin lanzar un proceso:

```js
import {
  listarModelos,
  listarInstalados,
  listarVoces,
  instalarModelos,
  eliminarModelos,
  elegirModelo,
  generarAudio,
  generarWav,
  leerTexto,
  estado,
  analizarArgumentos,
  ejecutar,
  textoAyuda,
} from '@greenborn/greenborn-voces'

// Catálogo ordenado (humanidad | id | tamano) y filtrable por instalados
const modelos = await listarModelos({ directorioDatos, orden: 'humanidad', instalados: false })
const instalados = await listarInstalados({ directorioDatos, orden: 'id' })
const voces = await listarVoces({ directorioDatos, modelo: 'kokoro-int8-multi-lang-v1_0', idioma: 'es' })

// Instalar/eliminar uno o varios modelos (mismas opciones que el CLI)
const resultados = await instalarModelos(
  ['vits-piper-es_ES-davefx-medium-int8', 'pocket-tts-multilingue'],
  { directorioDatos, forzar: false, silencioso: false, alProgresar },
)
const borrados = await eliminarModelos(resultados.map((r) => r.id), { directorioDatos })

// Elegir modelo automáticamente (por voz, único instalado o mayor humanidad)
const idModelo = await elegirModelo({ directorioDatos, voz: 'ef_dora' })

// Generar audio (devuelve muestras) o WAV (archivo o contenido en salida: '-')
const audio = await generarAudio({ texto: 'Hola', modelo: idModelo, voz: 'ef_dora', velocidad: 1, idioma: 'es', directorioDatos })
const wav = await generarWav({ texto: 'Hola', archivo: undefined, salida: '/tmp/hola.wav', directorioDatos, cwd: process.cwd() })
const texto = await leerTexto({ archivo: 'texto.txt', cwd: process.cwd() })

// Versión y directorio de datos en uso
const { version, directorioDatos: dir } = await estado({ directorioDatos })

// Todo el parser/ejecutor del CLI, para embeberlo o emular argumentos
const opciones = analizarArgumentos(['generar', 'Hola', '--voz', 'F1', '-o', 'hola.wav'])
await ejecutar(['modelos', '--json'], { stdout: process.stdout, stderr: process.stderr })
```

`listarModelos` acepta `directorioDatos`, `orden` (`humanidad`, `id` o `tamano`) e `instalados`. `instalarModelos` y `eliminarModelos` aceptan un id o un array y devuelven un array de resultados. `generarAudio` acepta `texto` o `archivo` (más `modelo`, `voz`, `velocidad`, `idioma`, `normalizar`, `hilos`, `proveedor`, `debug` y `alProgresar`) y `generarWav` agrega `salida` (por defecto `audio.wav`; `'-'` devuelve el WAV en `contenido`) y `cwd`.

La API exporta también `eliminarModelo`, `instalarModelo`, `modeloPorId`, `modeloInstalado`, `resolverDirectorioDatos`, `codificarWav`, `decodificarWav`, `guardarWav`, `normalizarMuestras`, `crearBarraProgreso`, `roboticidadDe`, `ordenarPorHumanidad`, `ordenarModelos`, `ORDENES_MODELOS`, `NOTA_HUMANIDAD`, `VERSION`, `MODELO_POCKET`, `MODELO_KITTEN`, `IDIOMAS_POCKET`, `resolverVozPocket`, `resolverVozKitten` y los subpaths `./administracion`, `./cli`, `./catalogo`, `./instalar`, `./motor`, `./wav`, `./progreso`.

## Modelos del catálogo

Cada modelo tiene una **humanidad** de 0 a 10 (roboticidad = 10 - humanidad). Es una estimación orientativa según la arquitectura, la familia del modelo y la calidad conocida (no una medición MOS). El CLI muestra ambos valores y ordena el catálogo del menos robótico al más robótico.

| Id | Humanidad | Tipo | Tamaño | Voces | Detalle |
|---|---|---|---|---|---|
| `sherpa-onnx-supertonic-3-tts-int8-2026-05-11` | **9/10** (roboticidad 1/10) | Supertonic 3 (flow-matching) | ~129 MB | 10 (F1-F5, M1-M5) en 31 idiomas | **El menos robótico.** Muy natural, 31 idiomas incluido español (`--idioma es/en/fr/...`). Muy rápido en CPU: ~1 s por 5 s de audio (44.1 kHz). |
| `kokoro-int8-multi-lang-v1_0` | 8/10 (2/10) | Kokoro 82M | ~132 MB | 54 en 8 idiomas | Calidad alta; español: `ef_dora`, `em_alex`, `em_santa`. Más lento (~7 s por 9 s de audio en CPU). |
| `pocket-tts-multilingue` | 8/10 (2/10) | Pocket TTS (Kyutai) | ~224 MB (binario + pesos es) | 6 voces en 7 idiomas | Muy natural y rápida en CPU (~100M parámetros); español con `lola`, inglés/neerlandés `alba`, francés `estelle`, alemán `juergen`, portugués `rafael`, italiano `giovanni`. Caché extra al usar otros idiomas. Licencia CC-BY-4.0. |
| `kitten-tts-2-mini-es` | 8/10 (2/10) | Kitten TTS 2 Mini (ONNX int4) | ~260 MB (pesos + venv) | 13 en español | Modelo de KittenML con 13 voces españolas (femeninas y masculinas) a 24 kHz; entorno Python aislado sin PyTorch. Requiere Python 3.10+. Licencia Apache-2.0. |
| `vits-piper-es_ES-miro-high-int8` | 6/10 (4/10) | Piper VITS | ~21 MB | 1 (masculina, es-ES) | Calidad alta entre las Piper; aún se nota sintética. |
| `vits-piper-es_MX-claude-high-int8` | 6/10 (4/10) | Piper VITS | ~21 MB | 1 (femenina, es-MX) | Calidad alta entre las Piper. |
| `vits-piper-es_AR-daniela-high-int8` | 6/10 (4/10) | Piper VITS | ~35 MB | 1 (femenina, es-AR) | Calidad alta entre las Piper. |
| `vits-piper-es_ES-davefx-medium-int8` | 5/10 (5/10) | Piper VITS | ~21 MB | 1 (masculina, es-ES) | Buen equilibrio (~1 s por 4 s de audio en CPU); sintética. |
| `vits-piper-es_ES-sharvard-medium-int8` | 5/10 (5/10) | Piper VITS | ~23 MB | 1 (femenina, es-ES) | Calidad media; algo sintética. |
| `vits-piper-es_MX-ald-medium-int8` | 5/10 (5/10) | Piper VITS | ~21 MB | 1 (masculina, es-MX) | Calidad media; algo sintética. |
| `vits-piper-es_ES-glados-medium-int8` | 4/10 (6/10) | Piper VITS | ~21 MB | 1 (femenina, es-ES) | Tono sintético característico (estilo robótico). |
| `vits-piper-es_ES-carlfm-x_low-int8` | 3/10 (7/10) | Piper VITS | ~13 MB | 1 (masculina, es-ES) | El más liviano y rápido; voz bastante robótica. |

Los modelos de Supertonic/Kokoro/Piper se descargan de los releases `tts-models` de `k2-fsa/sherpa-onnx` (Apache-2.0, voces Piper derivadas de rhasspy/piper-voices; Supertonic 3 es de Supertone, licencia MIT). Kitten TTS 2 Mini se descarga de `KittenML/kitten-tts-2-mini` (Apache-2.0) y su runtime Python son paquetes públicos de PyPI. Pocket TTS se descarga de los releases `kyutai-labs/pocket-tts` y sus pesos de Hugging Face (CC-BY-4.0, uso comercial permitido con atribución). Idiomas de Supertonic 3: 31 (en, ko, ja, ar, bg, cs, da, de, el, es, et, fi, fr, hi, hr, hu, id, it, lt, lv, nl, pl, pt, ro, ru, sk, sl, sv, tr, uk, vi). Idiomas de Kokoro: español, inglés (EE. UU. y Reino Unido), francés, hindi, italiano, portugués, japonés y chino. Idiomas de Pocket TTS: español, inglés, francés, alemán, portugués, italiano y neerlandés. Kitten TTS 2 Mini: español en este catálogo (el modelo completo soporta más idiomas, pero el integrador liviano usa espeak para español). Ver todos los ids con `greenborn-voces voces`.

## Demo

La demo instala sus modelos y guarda sus audios dentro de `greenborn-voces/demo/`, en `demo/datos/` y `demo/audios/`, ambas carpetas ignoradas por git:

```bash
npm install
npm run cli -- instalar sherpa-onnx-supertonic-3-tts-int8-2026-05-11 --directorio demo/datos
npm run demo
npm run demo -- "Texto propio para la demo."
```

`npm run demo` usa la API del paquete (`crearMotor`, `guardarWav`, `crearBarraProgreso`) y escribe `demo/audios/ejemplo.wav`.

## Pruebas

```bash
npm test
```

Las pruebas unitarias no descargan modelos. La de integración se ejecuta si hay al menos un modelo en `demo/datos/`; si no, se saltea.

## Limitaciones

- `sherpa-onnx-node` está fijado a `1.13.8`: la versión 2.0 quitó el fonemizador espeak-ng embebido para Piper VITS (los modelos Piper piden `piper_phonemize` externo).
- Pocket TTS y Kitten TTS 2 Mini son proveedores externos: Pocket usa un binario nativo descargado solo para las plataformas listadas y Kitten depende de Python 3.10+ con `venv`. Si esa plataforma o Python no está disponible, se informa el error al instalar ese modelo; los demás modelos siguen funcionando.
- Pocket TTS descarga los pesos de cada idioma por separado la primera vez que se genera en ese idioma; si no hay red en ese momento, hay que generar una vez con red o preinstalar los idiomas deseados. La caché de pesos queda dentro de la carpeta del modelo y se borra con `eliminar`.
- Kitten TTS 2 Mini (en este integrador) solo sintetiza español; no usa el normalizador inglés con BART/misaki para mantener la instalación liviana.
- Sin GPU: corre en CPU (`proveedor: 'cpu'`). La GTX 1080 y otras GPUs no se usan por ahora.
- Solo exporta WAV PCM 16 bits mono. Para MP3 u OGG conversionar con ffmpeg.
- El texto se sintetiza en un solo llamado (sin streaming de audio ni reproducción en vivo); Supertonic informa el progreso al terminar.
- Los idiomas japonés y chino de Kokoro no se probaron con lexicones; no se incluyen esos archivos en el instalador.
- Primer uso con Kokoro: la carga del modelo y las primeras oraciones tardan varios segundos en CPU. Supertonic carga rápido y genera 44.1 kHz.
- Si el proceso se corta durante una descarga, el archivo `.part` queda en `.descargas/` y se descarta en el próximo intento.
