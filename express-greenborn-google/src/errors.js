export class GoogleError extends Error {
  constructor(code, message, status = 400) {
    super(message);
    this.name = 'GoogleError';
    this.code = code;
    this.status = status;
  }
}

export function requerido(valor, nombre) {
  if (valor === undefined || valor === null || valor === '') {
    throw new GoogleError('PARAMETRO_REQUERIDO', `Falta el parámetro requerido: ${nombre}`);
  }
  return valor;
}
