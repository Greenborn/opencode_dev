import ReporteContextual from './components/ReporteContextual.vue'
import ReporteFormModal from './components/ReporteFormModal.vue'
import BotonReporteMovil from './components/BotonReporteMovil.vue'
import { construirSelector, extraerTexto, esDispositivoMovil, obtenerInfoElemento } from './utils/infoElemento.js'
import { iniciarReporteMovil } from './utils/modoMovil.js'
import { enviarReporte } from './utils/reporteApi.js'
import '@greenborn/vue-greenborn-image-editor/style.css'
import './styles/reporte.css'

export {
  ReporteContextual,
  ReporteFormModal,
  BotonReporteMovil,
  iniciarReporteMovil,
  construirSelector,
  esDispositivoMovil,
  extraerTexto,
  obtenerInfoElemento,
  enviarReporte,
}

export default ReporteContextual
