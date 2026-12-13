import GbCanvasRecorder from './components/GbCanvasRecorder.vue'
import { useCanvasRecorder } from './composables/useCanvasRecorder.js'
import { crearClienteGrabador, ErrorGrabador, urlAnimacion } from './utils/cliente.js'
import './styles/canvas-recorder.css'

export { GbCanvasRecorder, useCanvasRecorder, crearClienteGrabador, ErrorGrabador, urlAnimacion }
export default GbCanvasRecorder
