/** Código postal y zonas de envío. Funciones puras. */

/** `B7000ABC` o `7000` → `7000`; `null` si no es un código postal. */
export function normalizarCodigoPostal(texto) {
  if (typeof texto !== 'string') return null;
  const partes = /^[A-Z]?(\d{4})(?:[A-Z]{3})?$/.exec(texto.replace(/\s/g, '').toUpperCase());
  return partes ? partes[1] : null;
}

export const cubre = (rangos, cp) => rangos.some((r) => cp >= r.cp_desde && cp <= r.cp_hasta);

/**
 * Zona que se aplica: cubre el código postal y admite el peso; gana el menor
 * `orden` (y luego el menor id). `zonas` trae sus `rangos`.
 */
export function elegirZona(zonas, { codigo_postal, peso_g }) {
  const posibles = zonas.filter((z) => cubre(z.rangos, codigo_postal)
    && (z.peso_maximo_g === null || peso_g <= z.peso_maximo_g));
  posibles.sort((a, b) => a.orden - b.orden || a.id - b.id);
  return posibles.length > 0 ? posibles[0] : null;
}

export function costoZona(zona, subtotal_cent) {
  return zona.gratis_desde_cent !== null && subtotal_cent >= zona.gratis_desde_cent ? 0 : zona.costo_cent;
}
