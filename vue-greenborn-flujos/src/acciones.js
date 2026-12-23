// Reglas de habilitación de acciones. Puras: se testean sin montar componentes.

export function puedeCrear(tienePermiso) {
  return tienePermiso('flujos.crear');
}

export function puedeEditar(tienePermiso) {
  return tienePermiso('flujos.editar');
}

export function puedeEliminar(tienePermiso) {
  return tienePermiso('flujos.eliminar');
}

export function puedeActivar(tienePermiso) {
  return tienePermiso('flujos.activar');
}

/** Ejecutar requiere el permiso y que el flujo esté activo. */
export function puedeEjecutar(flujo, tienePermiso) {
  return Boolean(flujo) && flujo.activo === true && tienePermiso('flujos.ejecutar');
}

/** Disparar desde un nodo tiene las mismas reglas que ejecutar el flujo completo. */
export function puedeDispararNodo(flujo, tienePermiso) {
  return puedeEjecutar(flujo, tienePermiso);
}

export function puedeVerHistorial(tienePermiso) {
  return tienePermiso('flujos.historial');
}

export function puedeCancelar(tienePermiso) {
  return tienePermiso('flujos.ejecutar');
}
