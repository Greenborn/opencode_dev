/** Error de negocio con código estable y código HTTP. El router lo convierte en respuesta JSON. */
export class ErrorFuentes extends Error {
  constructor(codigo, mensaje, http = 400) {
    super(mensaje);
    this.name = 'ErrorFuentes';
    this.codigo = codigo;
    this.http = http;
  }
}
