/** Error de la API: `codigo` estable del back, `errores` por campo y `datos` (p. ej. nueva cotización). */
export class ErrorApi extends Error {
  constructor(codigo, mensaje, { http = 0, errores, datos, cuerpo } = {}) {
    super(mensaje)
    this.name = 'ErrorApi'
    this.codigo = codigo
    this.http = http
    this.errores = errores
    this.datos = datos
    // Forma que leen los componentes de vue-greenborn-crud (`err.response.data`).
    this.response = { status: http, data: cuerpo }
  }
}
