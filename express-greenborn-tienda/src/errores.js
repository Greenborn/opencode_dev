/**
 * Error de la tienda. `codigo` es estable (el front decide con él), `http` es el
 * estado de la respuesta, `errores` detalla por campo o por ítem y `datos`
 * viaja como `data` (p. ej. la nueva cotización en TOTAL_CAMBIO).
 */
export class ErrorTienda extends Error {
  constructor(codigo, mensaje, { http = 400, errores, datos, cabeceras } = {}) {
    super(mensaje);
    this.name = 'ErrorTienda';
    this.codigo = codigo;
    this.http = http;
    this.errores = errores;
    this.datos = datos;
    this.cabeceras = cabeceras;
  }
}

export const errorValidacion = (errores, mensaje = 'Datos inválidos') =>
  new ErrorTienda('VALIDACION', mensaje, { http: 400, errores });

export const noEncontrado = (mensaje = 'No encontrado') => new ErrorTienda('NO_ENCONTRADO', mensaje, { http: 404 });

export const conflicto = (codigo, mensaje, extra = {}) => new ErrorTienda(codigo, mensaje, { ...extra, http: 409 });

/** Método de un stub todavía sin implementar. */
export const pendiente = (nombre) => async () => {
  throw new ErrorTienda('NO_IMPLEMENTADO', `Sin implementar: ${nombre}`, { http: 501 });
};
