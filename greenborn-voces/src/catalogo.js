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

function piper({ id, nombre, idioma, genero, tamanoMB, nota }) {
  const vozId = id.slice('vits-piper-'.length, -'-int8'.length)
  return {
    id,
    tipo: 'vits',
    nombre,
    descripcion: nota,
    idiomas: [idioma],
    tamanoMB,
    url: `${BASE}${id}.tar.bz2`,
    vozPorDefecto: vozId,
    voces: [{ id: vozId, sid: 0, nombre, genero, idioma }],
  }
}

export const CATALOGO = [
  {
    id: 'kokoro-int8-multi-lang-v1_0',
    tipo: 'kokoro',
    nombre: 'Kokoro 82M multi-idioma (int8)',
    descripcion: 'Calidad alta y 54 voces en 8 idiomas (español, inglés, francés, portugués, italiano, hindi, japonés y chino). Más lento que Piper y pesa más.',
    idiomas: ['es', 'en-US', 'en-GB', 'fr', 'hi', 'it', 'ja', 'pt', 'zh'],
    tamanoMB: 132,
    url: `${BASE}kokoro-int8-multi-lang-v1_0.tar.bz2`,
    vozPorDefecto: 'ef_dora',
    voces: VOCES_KOKORO,
  },
  piper({
    id: 'vits-piper-es_ES-carlfm-x_low-int8',
    nombre: 'Carlfm (es-ES, x_low)',
    idioma: 'es',
    genero: 'masculino',
    tamanoMB: 13,
    nota: 'El más liviano y rápido; calidad básica. Ideal para pruebas y respuestas cortas.',
  }),
  piper({
    id: 'vits-piper-es_ES-davefx-medium-int8',
    nombre: 'Davefx (es-ES, medium)',
    idioma: 'es',
    genero: 'masculino',
    tamanoMB: 21,
    nota: 'Voz masculina de España, calidad media y buena velocidad.',
  }),
  piper({
    id: 'vits-piper-es_ES-sharvard-medium-int8',
    nombre: 'Sharvard (es-ES, medium)',
    idioma: 'es',
    genero: 'femenino',
    tamanoMB: 23,
    nota: 'Voz femenina de España, calidad media.',
  }),
  piper({
    id: 'vits-piper-es_ES-miro-high-int8',
    nombre: 'Miro (es-ES, high)',
    idioma: 'es',
    genero: 'masculino',
    tamanoMB: 21,
    nota: 'Voz masculina de España, calidad alta.',
  }),
  piper({
    id: 'vits-piper-es_ES-glados-medium-int8',
    nombre: 'Glados (es-ES, medium)',
    idioma: 'es',
    genero: 'femenino',
    tamanoMB: 21,
    nota: 'Voz femenina con tono sintético característico.',
  }),
  piper({
    id: 'vits-piper-es_MX-claude-high-int8',
    nombre: 'Claude (es-MX, high)',
    idioma: 'es',
    genero: 'femenino',
    tamanoMB: 21,
    nota: 'Voz femenina de México, calidad alta.',
  }),
  piper({
    id: 'vits-piper-es_MX-ald-medium-int8',
    nombre: 'Ald (es-MX, medium)',
    idioma: 'es',
    genero: 'masculino',
    tamanoMB: 21,
    nota: 'Voz masculina de México, calidad media.',
  }),
  piper({
    id: 'vits-piper-es_AR-daniela-high-int8',
    nombre: 'Daniela (es-AR, high)',
    idioma: 'es',
    genero: 'femenino',
    tamanoMB: 35,
    nota: 'Voz femenina argentina, calidad alta.',
  }),
]

export const MODELO_POR_DEFECTO = 'kokoro-int8-multi-lang-v1_0'

export function modeloPorId(id) {
  return CATALOGO.find((modelo) => modelo.id === id) ?? null
}

export function vozDeModelo(modelo, vozId) {
  if (!vozId) return modelo.voces.find((voz) => voz.id === modelo.vozPorDefecto) ?? modelo.voces[0]
  const buscada = vozId.toLowerCase()
  return modelo.voces.find((voz) => voz.id.toLowerCase() === buscada) ?? null
}
