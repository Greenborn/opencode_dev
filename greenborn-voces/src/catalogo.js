const BASE = 'https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/'

function vozKokoro(id, sid, nombre, genero, idioma) {
  return { id, sid, nombre, genero, idioma }
}

const KOKORO_INGLES_EEUU = [
  ['af_alloy', 0, 'Alloy', 'femenino'],
  ['af_aoede', 1, 'Aoede', 'femenino'],
  ['af_bella', 2, 'Bella', 'femenino'],
  ['af_heart', 3, 'Heart', 'femenino'],
  ['af_jessica', 4, 'Jessica', 'femenino'],
  ['af_kore', 5, 'Kore', 'femenino'],
  ['af_nicole', 6, 'Nicole', 'femenino'],
  ['af_nova', 7, 'Nova', 'femenino'],
  ['af_river', 8, 'River', 'femenino'],
  ['af_sarah', 9, 'Sarah', 'femenino'],
  ['af_sky', 10, 'Sky', 'femenino'],
  ['am_adam', 11, 'Adam', 'masculino'],
  ['am_echo', 12, 'Echo', 'masculino'],
  ['am_eric', 13, 'Eric', 'masculino'],
  ['am_fenrir', 14, 'Fenrir', 'masculino'],
  ['am_liam', 15, 'Liam', 'masculino'],
  ['am_michael', 16, 'Michael', 'masculino'],
  ['am_onyx', 17, 'Onyx', 'masculino'],
  ['am_puck', 18, 'Puck', 'masculino'],
  ['am_santa', 19, 'Santa', 'masculino'],
]

const KOKORO_INGLES_REINO_UNIDO = [
  ['bf_alice', 20, 'Alice', 'femenino'],
  ['bf_emma', 21, 'Emma', 'femenino'],
  ['bf_isabella', 22, 'Isabella', 'femenino'],
  ['bf_lily', 23, 'Lily', 'femenino'],
  ['bm_daniel', 24, 'Daniel', 'masculino'],
  ['bm_fable', 25, 'Fable', 'masculino'],
  ['bm_george', 26, 'George', 'masculino'],
  ['bm_lewis', 27, 'Lewis', 'masculino'],
]

const KOKORO_OTROS_IDIOMAS = [
  ['ef_dora', 28, 'Dora', 'femenino', 'es'],
  ['em_alex', 29, 'Alex', 'masculino', 'es'],
  ['ff_siwis', 30, 'Siwis', 'femenino', 'fr'],
  ['hf_alpha', 31, 'Alpha', 'femenino', 'hi'],
  ['hf_beta', 32, 'Beta', 'femenino', 'hi'],
  ['hm_omega', 33, 'Omega', 'masculino', 'hi'],
  ['hm_psi', 34, 'Psi', 'masculino', 'hi'],
  ['if_sara', 35, 'Sara', 'femenino', 'it'],
  ['im_nicola', 36, 'Nicola', 'masculino', 'it'],
  ['jf_alpha', 37, 'Alpha', 'femenino', 'ja'],
  ['jf_gongitsune', 38, 'Gongitsune', 'femenino', 'ja'],
  ['jf_nezumi', 39, 'Nezumi', 'femenino', 'ja'],
  ['jf_tebukuro', 40, 'Tebukuro', 'femenino', 'ja'],
  ['jm_kumo', 41, 'Kumo', 'masculino', 'ja'],
  ['pf_dora', 42, 'Dora', 'femenino', 'pt'],
  ['pm_alex', 43, 'Alex', 'masculino', 'pt'],
  ['pm_santa', 44, 'Santa', 'masculino', 'pt'],
  ['zf_xiaobei', 45, 'Xiaobei', 'femenino', 'zh'],
  ['zf_xiaoni', 46, 'Xiaoni', 'femenino', 'zh'],
  ['zf_xiaoxiao', 47, 'Xiaoxiao', 'femenino', 'zh'],
  ['zf_xiaoyi', 48, 'Xiaoyi', 'femenino', 'zh'],
  ['zm_yunjian', 49, 'Yunjian', 'masculino', 'zh'],
  ['zm_yunxi', 50, 'Yunxi', 'masculino', 'zh'],
  ['zm_yunxia', 51, 'Yunxia', 'masculino', 'zh'],
  ['zm_yunyang', 52, 'Yunyang', 'masculino', 'zh'],
  ['em_santa', 53, 'Santa', 'masculino', 'es'],
]

export const VOCES_KOKORO = [
  ...KOKORO_INGLES_EEUU.map(([id, sid, nombre, genero]) => vozKokoro(id, sid, nombre, genero, 'en-US')),
  ...KOKORO_INGLES_REINO_UNIDO.map(([id, sid, nombre, genero]) => vozKokoro(id, sid, nombre, genero, 'en-GB')),
  ...KOKORO_OTROS_IDIOMAS.map(([id, sid, nombre, genero, idioma]) => vozKokoro(id, sid, nombre, genero, idioma)),
]

export const IDIOMA_ESPEAK = {
  'en-US': 'en-us',
  'en-GB': 'en-gb',
  es: 'es',
  fr: 'fr',
  hi: 'hi',
  it: 'it',
  ja: 'ja',
  pt: 'pt',
  zh: 'cmn',
}

function piper({ id, nombre, idioma, genero, tamanoMB, nota, humanidad }) {
  const vozId = id.slice('vits-piper-'.length, -'-int8'.length)
  return {
    id,
    tipo: 'vits',
    nombre,
    descripcion: nota,
    idiomas: [idioma],
    tamanoMB,
    humanidad,
    url: `${BASE}${id}.tar.bz2`,
    vozPorDefecto: vozId,
    voces: [{ id: vozId, sid: 0, nombre, genero, idioma }],
  }
}

export const IDIOMAS_SUPERTONIC = [
  'en', 'ko', 'ja', 'ar', 'bg', 'cs', 'da', 'de', 'el', 'es', 'et', 'fi', 'fr', 'hi', 'hr',
  'hu', 'id', 'it', 'lt', 'lv', 'nl', 'pl', 'pt', 'ro', 'ru', 'sk', 'sl', 'sv', 'tr', 'uk', 'vi',
]

function vocesSupertonic() {
  return ['F1', 'F2', 'F3', 'F4', 'F5', 'M1', 'M2', 'M3', 'M4', 'M5'].map((id, sid) => ({
    id,
    sid,
    nombre: id,
    genero: id.startsWith('F') ? 'femenino' : 'masculino',
    idioma: 'multi',
    idiomas: IDIOMAS_SUPERTONIC,
  }))
}

export const IDIOMAS_POCKET = ['es', 'en', 'fr', 'de', 'it', 'pt', 'nl']

function vocesPocket() {
  return [
    { id: 'lola', sid: 0, nombre: 'Lola', genero: 'femenino', idioma: 'es', idiomas: ['es'] },
    { id: 'alba', sid: 1, nombre: 'Alba', genero: 'femenino', idioma: 'en', idiomas: ['en', 'nl'] },
    { id: 'estelle', sid: 2, nombre: 'Estelle', genero: 'femenino', idioma: 'fr', idiomas: ['fr'] },
    { id: 'juergen', sid: 3, nombre: 'Juergen', genero: 'masculino', idioma: 'de', idiomas: ['de'] },
    { id: 'rafael', sid: 4, nombre: 'Rafael', genero: 'masculino', idioma: 'pt', idiomas: ['pt'] },
    { id: 'giovanni', sid: 5, nombre: 'Giovanni', genero: 'masculino', idioma: 'it', idiomas: ['it'] },
  ]
}

export const MODELO_POCKET = 'pocket-tts-multilingue'

const VOCES_KITTEN_ES = [
  ['lucia', 'Lucia', 'femenino', 'Female 1'],
  ['carmen', 'Carmen', 'femenino', 'Female 2'],
  ['javier', 'Javier', 'masculino', 'Male 1'],
  ['diego', 'Diego', 'masculino', 'Male 2'],
  ['eleanor', 'Eleanor', 'femenino', 'Somber historian (female)'],
  ['martha', 'Martha', 'femenino', 'Weathered radio journalist (female)'],
  ['serena', 'Serena', 'femenino', 'Gentle yoga instructor (female)'],
  ['iris', 'Iris', 'femenino', 'Hushed museum guide (female)'],
  ['grace', 'Grace', 'femenino', 'Soothing nurse (female)'],
  ['edith', 'Edith', 'femenino', 'Elderly grandmother soft (female)'],
  ['diana', 'Diana', 'femenino', 'Stern military officer (female)'],
  ['otis', 'Otis', 'masculino', 'Rumbling blues musician (male)'],
  ['vincent', 'Vincent', 'masculino', 'Hushed museum guide (male)'],
]

export const MODELO_KITTEN = 'kitten-tts-2-mini-es'

function vocesKitten() {
  return VOCES_KITTEN_ES.map(([clave, nombre, genero, nota], sid) => ({
    id: clave,
    clave,
    sid,
    nombre,
    genero,
    idioma: 'es',
    nota,
  }))
}

export const CATALOGO = [
  {
    id: 'sherpa-onnx-supertonic-3-tts-int8-2026-05-11',
    tipo: 'supertonic',
    nombre: 'Supertonic 3 (int8, 31 idiomas)',
    descripcion: 'La opción menos robótica: voz natural de Supertone con arquitectura flow-matching, 10 voces (5 femeninas y 5 masculinas) y 31 idiomas, español incluido. Muy rápida en CPU (genera más rápido que en tiempo real).',
    idiomas: IDIOMAS_SUPERTONIC,
    tamanoMB: 129,
    humanidad: 9,
    url: `${BASE}sherpa-onnx-supertonic-3-tts-int8-2026-05-11.tar.bz2`,
    vozPorDefecto: 'F1',
    voces: vocesSupertonic(),
  },
  {
    id: 'kokoro-int8-multi-lang-v1_0',
    tipo: 'kokoro',
    nombre: 'Kokoro 82M multi-idioma (int8)',
    descripcion: 'Calidad alta y 54 voces en 8 idiomas (español, inglés, francés, portugués, italiano, hindi, japonés y chino). Más natural que Piper, pero algo por detrás de Supertonic; más lento y pesa más.',
    idiomas: ['es', 'en-US', 'en-GB', 'fr', 'hi', 'it', 'ja', 'pt', 'zh'],
    tamanoMB: 132,
    humanidad: 8,
    url: `${BASE}kokoro-int8-multi-lang-v1_0.tar.bz2`,
    vozPorDefecto: 'ef_dora',
    voces: VOCES_KOKORO,
  },
  {
    id: MODELO_POCKET,
    tipo: 'pocket',
    nombre: 'Pocket TTS (Kyutai, 7 idiomas)',
    descripcion: 'Modelo de Kyutai (~100M parámetros) muy natural y pensado para CPU; corre en tiempo real aprox. Voz española Lola y voces nativas para inglés, neerlandés, francés, alemán, portugués e italiano. Licencia CC-BY-4.0 (uso comercial permitido).',
    idiomas: IDIOMAS_POCKET,
    tamanoMB: 224,
    humanidad: 8,
    url: 'https://github.com/kyutai-labs/pocket-tts/releases/tag/v4.0.2',
    vozPorDefecto: 'lola',
    voces: vocesPocket(),
  },
  {
    id: MODELO_KITTEN,
    tipo: 'kitten',
    nombre: 'Kitten TTS 2 Mini (español, 13 voces)',
    descripcion: 'Modelo Apache-2.0 de KittenML en ONNX int4 (~55 MB) con 13 voces en español y 24 kHz. Usa un entorno Python aislado (ONNX Runtime + espeak, sin PyTorch) que se crea al instalar; requiere Python 3.10+.',
    idiomas: ['es'],
    tamanoMB: 260,
    humanidad: 8,
    url: 'https://huggingface.co/KittenML/kitten-tts-2-mini',
    vozPorDefecto: 'lucia',
    voces: vocesKitten(),
  },
  piper({
    id: 'vits-piper-es_ES-carlfm-x_low-int8',
    nombre: 'Carlfm (es-ES, x_low)',
    idioma: 'es',
    genero: 'masculino',
    tamanoMB: 13,
    nota: 'El más liviano y rápido; voz bastante robótica. Ideal para pruebas y respuestas cortas.',
    humanidad: 3,
  }),
  piper({
    id: 'vits-piper-es_ES-davefx-medium-int8',
    nombre: 'Davefx (es-ES, medium)',
    idioma: 'es',
    genero: 'masculino',
    tamanoMB: 21,
    nota: 'Voz masculina de España, calidad media; auditivamente sintética.',
    humanidad: 5,
  }),
  piper({
    id: 'vits-piper-es_ES-sharvard-medium-int8',
    nombre: 'Sharvard (es-ES, medium)',
    idioma: 'es',
    genero: 'femenino',
    tamanoMB: 23,
    nota: 'Voz femenina de España, calidad media; algo sintética.',
    humanidad: 5,
  }),
  piper({
    id: 'vits-piper-es_ES-miro-high-int8',
    nombre: 'Miro (es-ES, high)',
    idioma: 'es',
    genero: 'masculino',
    tamanoMB: 21,
    nota: 'Voz masculina de España, calidad alta entre las Piper; aún se nota sintética.',
    humanidad: 6,
  }),
  piper({
    id: 'vits-piper-es_ES-glados-medium-int8',
    nombre: 'Glados (es-ES, medium)',
    idioma: 'es',
    genero: 'femenino',
    tamanoMB: 21,
    nota: 'Voz femenina con tono sintético característico (estilo robótico).',
    humanidad: 4,
  }),
  piper({
    id: 'vits-piper-es_MX-claude-high-int8',
    nombre: 'Claude (es-MX, high)',
    idioma: 'es',
    genero: 'femenino',
    tamanoMB: 21,
    nota: 'Voz femenina de México, calidad alta entre las Piper; aún se nota sintética.',
    humanidad: 6,
  }),
  piper({
    id: 'vits-piper-es_MX-ald-medium-int8',
    nombre: 'Ald (es-MX, medium)',
    idioma: 'es',
    genero: 'masculino',
    tamanoMB: 21,
    nota: 'Voz masculina de México, calidad media; algo sintética.',
    humanidad: 5,
  }),
  piper({
    id: 'vits-piper-es_AR-daniela-high-int8',
    nombre: 'Daniela (es-AR, high)',
    idioma: 'es',
    genero: 'femenino',
    tamanoMB: 35,
    nota: 'Voz femenina argentina, calidad alta entre las Piper; aún se nota sintética.',
    humanidad: 6,
  }),
]

export const MODELO_POR_DEFECTO = 'sherpa-onnx-supertonic-3-tts-int8-2026-05-11'

export const NOTA_HUMANIDAD = 'Humanidad 0-10 (roboticidad = 10 - humanidad): estimación orientativa según arquitectura, familia del modelo y calidad conocida; no es una medición MOS.'

export function roboticidadDe(modelo) {
  return Math.max(0, Math.min(10, 10 - (modelo?.humanidad ?? 0)))
}

export function ordenarPorHumanidad(modelos) {
  return [...modelos].sort((a, b) => (b.humanidad ?? 0) - (a.humanidad ?? 0) || a.nombre.localeCompare(b.nombre))
}

export const ORDENES_MODELOS = {
  humanidad: (a, b) => (b.humanidad ?? 0) - (a.humanidad ?? 0) || a.nombre.localeCompare(b.nombre),
  id: (a, b) => a.id.localeCompare(b.id),
  tamano: (a, b) => a.tamanoMB - b.tamanoMB,
}

export function ordenarModelos(modelos, orden = 'humanidad') {
  const comparador = typeof orden === 'function' ? orden : ORDENES_MODELOS[orden]
  if (!comparador) throw new Error(`Orden desconocido: ${orden}. Usá humanidad, id o tamano`)
  return [...modelos].sort(comparador)
}

export function modeloPorId(id) {
  return CATALOGO.find((modelo) => modelo.id === id) ?? null
}

export function vozDeModelo(modelo, vozId) {
  if (!vozId) return modelo.voces.find((voz) => voz.id === modelo.vozPorDefecto) ?? modelo.voces[0]
  const buscada = vozId.toLowerCase()
  return modelo.voces.find((voz) => voz.id.toLowerCase() === buscada) ?? null
}
