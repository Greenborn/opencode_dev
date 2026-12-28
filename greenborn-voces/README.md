# @greenborn/greenborn-voces

Generación de voz local (TTS) para Node.js: catálogo de modelos Kokoro y Piper, CLI para instalar modelos con barra de progreso, multiples voces e idiomas, y exportación a WAV. Pensado para usarse desde un backend Node o por línea de comandos.

**Estado: 0.1.0, primera publicación pendiente (manual).** Usa `sherpa-onnx-node` 1.13.8 (compilado para Linux, macOS y Windows), sin servicios externos ni claves.

## Instalación

```bash
npm install @greenborn/greenborn-voces
```

Cuando no está en npm:

```bash
npm install ./greenborn-voces
```

La primera instalación baja el binario nativo de `sherpa-onnx-node` para la plataforma. Node >= 20. Para descomprimir los modelos se usa el comando `tar` del sistema con soporte bzip2 (Linux y macOS lo traen).

Los modelos no se incluyen en el paquete: se instalan aparte y se guardan fuera de `node_modules` (por defecto en `.greenborn-voces/` dentro del directorio actual, o donde indique `GREENBORN_VOCES_DIR` / `--directorio`).

## CLI

```bash
# Catálogo e instalados
greenborn-voces modelos
greenborn-voces modelos --instalados
greenborn-voces voces --modelo kokoro-int8-multi-lang-v1_0 --idioma es

# Instalar modelo (muestra barra de progreso y extrae)
greenborn-voces instalar vits-piper-es_ES-davefx-medium-int8
greenborn-voces instalar kokoro-int8-multi-lang-v1_0

# Generar y exportar WAV
greenborn-voces generar "Hola, ¿cómo estás?" --modelo kokoro-int8-multi-lang-v1_0 --voz ef_dora -o hola.wav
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
| `--modelo, -m <id>` | Modelo a usar. Si no se indica: el único instalado, o el que contiene `--voz`, o `kokoro-int8-multi-lang-v1_0` si está instalado. |
| `--voz <id>` | Voz del modelo (ver `voces`). Por defecto la del modelo (`ef_dora` en Kokoro, la única en Piper). |
| `--velocidad <n>` | Multiplicador de velocidad (1 por defecto). |
| `--salida, -o <ruta>` | WAV de salida; `-` escribe el binario por stdout. Por defecto `audio.wav`. |
| `--directorio <ruta>` | Directorio de datos (modelos). También `GREENBORN_VOCES_DIR`. |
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

`crearMotor` es asíncrona. Para Kokoro cada voz selecciona su idioma automáticamente. `alProgresar` recibe `etapa` (`descargando`, `extrayendo`, `generando`, `listo`) y `fraccion` 0..1 (o `null` si es indeterminada). `normalizar: true` (por defecto) lleva el pico a 0.95 para que Kokoro no suene bajo; `normalizar: false` deja las muestras crudas.

La API exporta también `listarModelos`, `listarInstalados`, `eliminarModelo`, `modeloInstalado`, `resolverDirectorioDatos`, `codificarWav`, `normalizarMuestras`, `crearBarraProgreso` y los subpaths `./catalogo`, `./instalar`, `./motor`, `./wav`, `./progreso`.

## Modelos del catálogo

| Id | Tipo | Tamaño | Voces | Detalle |
|---|---|---|---|---|
| `kokoro-int8-multi-lang-v1_0` | Kokoro 82M | ~132 MB | 54 en 8 idiomas | Mejor calidad; español: `ef_dora`, `em_alex`, `em_santa`. Más lento (~7 s por 9 s de audio en CPU). |
| `vits-piper-es_ES-carlfm-x_low-int8` | Piper VITS | ~13 MB | 1 (masculina, es-ES) | El más liviano y rápido; calidad básica. |
| `vits-piper-es_ES-davefx-medium-int8` | Piper VITS | ~21 MB | 1 (masculina, es-ES) | Buen equilibrio (~1 s por 4 s de audio en CPU). |
| `vits-piper-es_ES-sharvard-medium-int8` | Piper VITS | ~23 MB | 1 (femenina, es-ES) | Calidad media. |
| `vits-piper-es_ES-miro-high-int8` | Piper VITS | ~21 MB | 1 (masculina, es-ES) | Calidad alta. |
| `vits-piper-es_ES-glados-medium-int8` | Piper VITS | ~21 MB | 1 (femenina, es-ES) | Tono sintético característico. |
| `vits-piper-es_MX-claude-high-int8` | Piper VITS | ~21 MB | 1 (femenina, es-MX) | Calidad alta. |
| `vits-piper-es_MX-ald-medium-int8` | Piper VITS | ~21 MB | 1 (masculina, es-MX) | Calidad media. |
| `vits-piper-es_AR-daniela-high-int8` | Piper VITS | ~35 MB | 1 (femenina, es-AR) | Calidad alta. |

Los modelos se descargan de los releases `tts-models` de `k2-fsa/sherpa-onnx` (Apache-2.0, voces Piper derivadas de rhasspy/piper-voices). Idiomas de Kokoro: español, inglés (EE. UU. y Reino Unido), francés, hindi, italiano, portugués, japonés y chino. Ver todos los ids con `greenborn-voces voces`.

## Demo

La demo instala sus modelos y guarda sus audios dentro de `greenborn-voces/demo/`, en `demo/datos/` y `demo/audios/`, ambas carpetas ignoradas por git:

```bash
npm install
npm run cli -- instalar vits-piper-es_ES-davefx-medium-int8 --directorio demo/datos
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
- Sin GPU: corre en CPU (`proveedor: 'cpu'`). La GTX 1080 y otras GPUs no se usan por ahora.
- Solo exporta WAV PCM 16 bits mono. Para MP3 u OGG conversionar con ffmpeg.
- El texto se sintetiza en un solo llamado (sin streaming de audio ni reproducción en vivo); la barra avanza por oración.
- Los idiomas japonés y chino de Kokoro no se probaron con lexicones; no se incluyen esos archivos en el instalador.
- Primer uso con Kokoro: la carga del modelo y las primeras oraciones tardan varios segundos en CPU.
- Si el proceso se corta durante una descarga, el archivo `.part` queda en `.descargas/` y se descarta en el próximo intento.
