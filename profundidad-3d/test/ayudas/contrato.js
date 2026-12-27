// Exportaciones públicas por subpath. Es el contrato: solo lo cambia el integrador (PLAN_PROFUNDIDAD_3D.md, sección 5).
export const CONTRATO = {
  '.': ['ErrorProfundidad', 'OPCIONES', 'combinarOpciones', 'crearMapa', 'crearMascara', 'validarImagen', 'aGris', 'redimensionar', 'medidasParaLado', 'transponer', 'mapaAImagen', 'mascaraAImagen', 'procesarPar'],
  './bordes': ['suavizar', 'gradiente', 'detectarBordes', 'umbralesAutomaticos'],
  './registro': ['detectarEsquinas', 'describir', 'emparejar', 'analizarDesplazamiento', 'estimarRectificacion', 'rectificacionIdentidad', 'rectificar', 'rangoDisparidad', 'aplicarHomografia', 'invertirHomografia', 'escalarHomografia'],
  './estereo': ['calcularDisparidad', 'bytesDeVolumen', 'rellenarHuecos', 'medianaGuiada'],
  './malla': ['focalDesde35mm', 'aProfundidad', 'crearMalla', 'crearNube'],
  './exportar': ['exportarPLY', 'exportarOBJ', 'exportarGLB'],
  './sintetico': ['ESCENAS', 'VARIANTES', 'crearPar', 'disparidadEsperada', 'evaluarDisparidad'],
  './navegador': ['cargarImagen', 'dibujarEnLienzo', 'codificarImagen', 'descargar'],
  './worker': ['crearProcesador'],
  './worker/archivo': [],
  './three': ['crearObjeto3D', 'liberarObjeto3D', 'encuadre'],
  './visor': ['crearVisor'],
};

const PAQUETE = '@greenborn/profundidad-3d';
/** Importa un subpath por el nombre público: también comprueba el campo `exports`. */
export const importar = subpath => import(PAQUETE + subpath.slice(1));

/** Tarea pendiente de una función del andamiaje, o null si ya está implementada. */
export function tareaPendiente(valor) {
  if (typeof valor !== 'function') return null;
  const hallado = Function.prototype.toString.call(valor).match(/noImplementado\(\s*'[^']+',\s*'(T\d+)'\s*\)/);
  return hallado === null ? null : hallado[1];
}
