/**
 * Error de grabación. `codigo` es estable (apto para decidir en el consumidor)
 * y `http` es el estado que usa el router.
 */
export class ErrorGrabacion extends Error {
  constructor(codigo, mensaje, http = 500) {
    super(mensaje);
    this.name = 'ErrorGrabacion';
    this.codigo = codigo;
    this.http = http;
  }
}
