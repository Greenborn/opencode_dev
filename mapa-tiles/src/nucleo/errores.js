/** Error del paquete. `codigo` es estable y sirve para decidir en el código que lo captura. */
export class ErrorMapaTiles extends Error {
  constructor(codigo, mensaje) {
    super(`[mapa-tiles] ${mensaje}`);
    this.name = 'ErrorMapaTiles';
    this.codigo = codigo;
  }
}

/** Corta la ejecución en las funciones del andamiaje que todavía no están implementadas. */
export function noImplementado(funcion, tarea) {
  throw new ErrorMapaTiles('NO_IMPLEMENTADO', `${funcion} no está implementada todavía (tarea ${tarea} de PLAN_MAPA_TILES.md)`);
}
