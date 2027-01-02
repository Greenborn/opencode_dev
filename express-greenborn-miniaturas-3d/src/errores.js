export class ErrorMiniatura extends Error {
  /** @param {'MODELO_INVALIDO'|'RECURSO_EXTERNO'|'TIEMPO_AGOTADO'|'NAVEGADOR_NO_DISPONIBLE'} codigo */
  constructor(codigo, mensaje, opciones) {
    super(mensaje, opciones);
    this.name = 'ErrorMiniatura';
    this.codigo = codigo;
  }
}
