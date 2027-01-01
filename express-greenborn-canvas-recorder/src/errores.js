// Estos errores pueden traer rutas o salidas del servidor: la API muestra un texto genérico.
const MENSAJES_PUBLICOS = {
  NAVEGADOR_NO_DISPONIBLE: 'El navegador del servidor no está disponible',
  FFMPEG_NO_DISPONIBLE: 'El codificador de video del servidor no está disponible',
  FFMPEG_ERROR: 'Falló la codificación del video',
  GRABACION_ERROR: 'Falló la grabación',
};

/**
 * Error de grabación. `codigo` es estable (apto para decidir en el consumidor),
 * `http` es el estado que usa el router y `mensajePublico` lo que ve la API.
 */
export class ErrorGrabacion extends Error {
  constructor(codigo, mensaje, http = 500) {
    super(mensaje);
    this.name = 'ErrorGrabacion';
    this.codigo = codigo;
    this.http = http;
    this.mensajePublico = MENSAJES_PUBLICOS[codigo] ?? mensaje;
  }
}
