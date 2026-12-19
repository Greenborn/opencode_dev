// Estado compartido del reporte en móviles. El botón (BotonReporteMovil) y el
// componente montado en la raíz (ReporteContextual) se comunican por acá, porque
// el consumidor puede ubicar el botón en cualquier parte (topbar, menú, etc.).
import { reactive } from 'vue';

// Clave de localStorage: "No mostrar más" en el modal de introducción.
export const CLAVE_OCULTAR_INTRO = 'rc-movil-ocultar-intro';

export const estadoMovil = reactive({
  // Contador: cada pedido incrementa el valor para disparar el watch del contenedor.
  intro: 0,
  // true mientras el usuario está eligiendo un elemento sobre la pantalla.
  seleccionando: false,
});

export function preferenciaOcultarIntro() {
  try {
    return localStorage.getItem(CLAVE_OCULTAR_INTRO) === '1';
  } catch {
    return false;
  }
}

export function guardarPreferenciaOcultarIntro(ocultar) {
  try {
    if (ocultar) localStorage.setItem(CLAVE_OCULTAR_INTRO, '1');
    else localStorage.removeItem(CLAVE_OCULTAR_INTRO);
  } catch {
    // Sin localStorage (modo privado estricto): la preferencia solo vale en esta sesión.
  }
}

/** Punto de entrada del botón: muestra la introducción o pasa directo a seleccionar. */
export function iniciarReporteMovil() {
  if (preferenciaOcultarIntro()) {
    estadoMovil.seleccionando = true;
  } else {
    estadoMovil.intro += 1;
  }
}

export function activarSeleccion() {
  estadoMovil.seleccionando = true;
}

export function desactivarSeleccion() {
  estadoMovil.seleccionando = false;
}
