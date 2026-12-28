export {
  FRECUENCIA_ASR,
  audioAWav16kBase64,
  blobABase64,
  bytesABase64,
  codificarWavMono,
  decodificarAudioA16k,
  remuestrear,
} from './audio.js'
export {
  eliminarModeloTranscripcion,
  instalarModeloTranscripcion,
  listarModelosTranscripcion,
  obtenerEstadoTranscripcion,
  obtenerTareaInstalacion,
  transcribirAudio,
} from './cliente.js'
