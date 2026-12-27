/**
 * Error del paquete. `codigo` es estable y sirve para decidir en quien lo captura (PLAN_PROFUNDIDAD_3D.md, 5.11):
 * IMAGEN_INVALIDA, MEDIDAS_DISTINTAS, OPCION_INVALIDA, MEMORIA_INSUFICIENTE, POCAS_COINCIDENCIAS, SIN_DISPARIDAD,
 * CARGA_FALLIDA, OCUPADO, CANCELADO, WORKER_FALLIDO, SIN_WEBGL (y NO_IMPLEMENTADO mientras dure el andamiaje).
 */
export class ErrorProfundidad extends Error {
  /**
   * @param {string} codigo
   * @param {string} mensaje texto comprensible, sin el prefijo del paquete
   * @param {*} [detalle] datos para el consumidor; debe poder clonarse (viaja desde el worker)
   */
  constructor(codigo, mensaje, detalle = null) {
    super(`[profundidad-3d] ${mensaje}`);
    this.name = 'ErrorProfundidad';
    this.codigo = codigo;
    this.detalle = detalle;
  }
}

/** Corta la ejecución en las funciones del andamiaje que todavía no están implementadas. */
export function noImplementado(funcion, tarea) {
  throw new ErrorProfundidad('NO_IMPLEMENTADO', `${funcion} no está implementada todavía (tarea ${tarea} de PLAN_PROFUNDIDAD_3D.md)`);
}
