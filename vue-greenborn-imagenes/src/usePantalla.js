import { onScopeDispose, reactive, readonly } from 'vue'

const ESPERA_MS = 150

// Un único control para toda la aplicación, aunque haya cientos de imágenes.
const pantalla = reactive({ ancho: 0, densidad: 1 })
let usos = 0
let temporizador = null

function medir() {
  // clientWidth no incluye la barra de desplazamiento.
  pantalla.ancho = document.documentElement.clientWidth
  pantalla.densidad = window.devicePixelRatio
}

function alCambiar() {
  clearTimeout(temporizador)
  temporizador = setTimeout(medir, ESPERA_MS)
}

/** Ancho (px CSS) y densidad de la pantalla, reactivos. En SSR el ancho es 0. */
export function usePantalla() {
  if (typeof window !== 'undefined') {
    if (usos === 0) {
      medir()
      // Cubre también el giro del dispositivo y el zoom.
      window.addEventListener('resize', alCambiar)
    }
    usos += 1
    onScopeDispose(() => {
      usos -= 1
      if (usos > 0) return
      clearTimeout(temporizador)
      window.removeEventListener('resize', alCambiar)
    })
  }
  return readonly(pantalla)
}
