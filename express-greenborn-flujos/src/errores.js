export class ErrorFlujos extends Error {
  /**
   * @param {number} status código HTTP
   * @param {string} message mensaje para el usuario
   * @param {string[]} [errores] detalle opcional (validación)
   */
  constructor(status, message, errores = null) {
    super(message);
    this.name = 'ErrorFlujos';
    this.status = status;
    this.errores = errores;
  }
}
