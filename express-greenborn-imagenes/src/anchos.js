/** Anchos de pantalla más comunes, en píxeles: de teléfono a monitor QHD. */
export const ANCHOS_PANTALLA = Object.freeze([360, 480, 768, 1024, 1366, 1600, 1920, 2560]);

/**
 * Anchos en los que se puede pedir una imagen. Nunca se amplía: si la imagen es
 * más angosta que la pantalla mayor, el último ancho es el de la propia imagen.
 */
export function anchosDisponibles(anchos, anchoImagen) {
  const menores = anchos.filter((ancho) => ancho < anchoImagen);
  return menores.length < anchos.length ? [...menores, anchoImagen] : menores;
}

/** Menor ancho que cubre lo pedido o, si ninguno alcanza, el mayor. */
export function elegirAncho(anchos, pedido) {
  return anchos.find((ancho) => ancho >= pedido) ?? anchos[anchos.length - 1];
}
