// Regla de nombres de archivo que comparten navegador/ y exportar/. Uso interno.

/** true si `nombre` solo tiene letras sin acentos, números, ".", "_" y "-", y no está formado solo por puntos. */
export function esNombreDeArchivo(nombre) {
  return typeof nombre === 'string' && /^[A-Za-z0-9._-]+$/.test(nombre) && !/^\.+$/.test(nombre);
}

export const REGLA_DE_NOMBRE = 'solo admite letras sin acentos, números, ".", "_" y "-"';
