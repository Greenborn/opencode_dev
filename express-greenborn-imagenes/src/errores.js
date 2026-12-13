/**
 * Error del gestor. `codigo` es estable (apto para decidir en el consumidor)
 * y `http` es el estado que usa el router.
 */
export class ErrorImagen extends Error {
  constructor(codigo, mensaje, http = 400) {
    super(mensaje);
    this.name = 'ErrorImagen';
    this.codigo = codigo;
    this.http = http;
  }
}
