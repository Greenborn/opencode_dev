const BASE = 'https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/'

function modelo({ id, tipo, nombre, descripcion, idiomas, tamanoMB, calidad, velocidad, recomendado = false, nota = '' }) {
  return {
    id,
    tipo,
    nombre,
    descripcion,
    idiomas,
    tamanoMB,
    calidad,
    velocidad,
    recomendado,
    nota,
    url: `${BASE}${id}.tar.bz2`,
  }
}

export const CATALOGO = [
  modelo({
    id: 'sherpa-onnx-moonshine-base-es-quantized-2026-02-27',
    tipo: 'moonshine',
    nombre: 'Moonshine Base ES',
    descripcion: 'Modelo específico para español, muy liviano y rápido. Ideal para dictado, pruebas y equipos con poca memoria.',
    idiomas: ['es'],
    tamanoMB: 51,
    calidad: 4,
    velocidad: 5,
    recomendado: true,
    nota: 'Recomendado para empezar: buena precisión en español con solo ~51 MB.',
  }),
  modelo({
    id: 'sherpa-onnx-nemo-fast-conformer-ctc-es-1424-int8',
    tipo: 'nemoCtc',
    nombre: 'NeMo FastConformer CTC ES',
    descripcion: 'FastConformer CTC entrenado específicamente en español. Rápido y liviano.',
    idiomas: ['es'],
    tamanoMB: 104,
    calidad: 4,
    velocidad: 5,
    nota: 'No agrega puntuación: devuelve el texto en minúsculas y sin signos.',
  }),
  modelo({
    id: 'sherpa-onnx-nemo-fast-conformer-transducer-es-1424-int8',
    tipo: 'nemoTransducer',
    nombre: 'NeMo FastConformer Transducer ES',
    descripcion: 'FastConformer Transducer entrenado específicamente en español. Buen equilibrio entre precisión y velocidad.',
    idiomas: ['es'],
    tamanoMB: 107,
    calidad: 4,
    velocidad: 4,
    nota: 'No agrega puntuación: devuelve el texto en minúsculas y sin signos.',
  }),
  modelo({
    id: 'sherpa-onnx-nemo-canary-180m-flash-en-es-de-fr-int8',
    tipo: 'canary',
    nombre: 'NeMo Canary Flash 180M',
    descripcion: 'Modelo Flash multilingüe (español, inglés, alemán y francés) con puntuación incluida.',
    idiomas: ['es', 'en', 'de', 'fr'],
    tamanoMB: 154,
    calidad: 4,
    velocidad: 4,
    nota: 'El idioma de origen y destino se elige con --idioma; admite es, en, de y fr.',
  }),
  modelo({
    id: 'sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8',
    tipo: 'nemoTransducer',
    nombre: 'NVIDIA Parakeet TDT 0.6B v3',
    descripcion: 'Modelo de NVIDIA para 25 idiomas europeos (incluye español), muy preciso y rápido una vez cargado.',
    idiomas: ['multi'],
    tamanoMB: 488,
    calidad: 5,
    velocidad: 4,
    nota: 'Multilingüe (25 idiomas europeos, incluido español); la detección de idioma es automática.',
  }),
  modelo({
    id: 'sherpa-onnx-whisper-tiny',
    tipo: 'whisper',
    nombre: 'Whisper Tiny',
    descripcion: 'Whisper multilingüe mínimo, con puntuación. Rápido pero de menor precisión.',
    idiomas: ['multi'],
    tamanoMB: 116,
    calidad: 3,
    velocidad: 5,
    nota: 'Multilingüe; el idioma se fija con --idioma (por defecto es).',
  }),
  modelo({
    id: 'sherpa-onnx-whisper-base',
    tipo: 'whisper',
    nombre: 'Whisper Base',
    descripcion: 'Whisper multilingüe con puntuación. Buena precisión en español con consumo moderado.',
    idiomas: ['multi'],
    tamanoMB: 208,
    calidad: 4,
    velocidad: 4,
    nota: 'Multilingüe; el idioma se fija con --idioma (por defecto es).',
  }),
  modelo({
    id: 'sherpa-onnx-whisper-small',
    tipo: 'whisper',
    nombre: 'Whisper Small',
    descripcion: 'Whisper multilingüe con mejor precisión que Base, más lento en CPU.',
    idiomas: ['multi'],
    tamanoMB: 639,
    calidad: 4,
    velocidad: 2,
    nota: 'Multilingüe; el idioma se fija con --idioma (por defecto es).',
  }),
  modelo({
    id: 'sherpa-onnx-whisper-turbo',
    tipo: 'whisper',
    nombre: 'Whisper Large v3 Turbo',
    descripcion: 'La mejor relación calidad/velocidad de Whisper (large-v3-turbo) con puntuación.',
    idiomas: ['multi'],
    tamanoMB: 564,
    calidad: 5,
    velocidad: 2,
    nota: 'Multilingüe; el idioma se fija con --idioma (por defecto es). La carga inicial tarda unos segundos.',
  }),
  modelo({
    id: 'sherpa-onnx-whisper-large-v3',
    tipo: 'whisper',
    nombre: 'Whisper Large v3',
    descripcion: 'Máxima calidad de Whisper, con puntuación. Consume más memoria y es lento en CPU.',
    idiomas: ['multi'],
    tamanoMB: 1069,
    calidad: 5,
    velocidad: 1,
    nota: 'Multilingüe; el idioma se fija con --idioma (por defecto es).',
  }),
]

export const MODELO_POR_DEFECTO = 'sherpa-onnx-moonshine-base-es-quantized-2026-02-27'

export const IDIOMAS_CANARY = ['es', 'en', 'de', 'fr']

export function modeloPorId(id) {
  return CATALOGO.find((entrada) => entrada.id === id) ?? null
}

export function ordenarModelos(lista, orden = 'recomendado') {
  const copia = [...lista]
  if (orden === 'id') return copia.sort((a, b) => a.id.localeCompare(b.id))
  if (orden === 'tamano') return copia.sort((a, b) => a.tamanoMB - b.tamanoMB)
  if (orden === 'calidad') return copia.sort((a, b) => b.calidad - a.calidad || a.tamanoMB - b.tamanoMB)
  if (orden === 'velocidad') return copia.sort((a, b) => b.velocidad - a.velocidad || a.tamanoMB - b.tamanoMB)
  return copia.sort((a, b) => Number(b.recomendado) - Number(a.recomendado) || b.calidad - a.calidad || a.tamanoMB - b.tamanoMB)
}
