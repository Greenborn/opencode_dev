/**
 * Dinero en centavos enteros y porcentajes en puntos básicos (21 % = 2100).
 * Único punto de redondeo: el medio centavo va hacia arriba en magnitud
 * (2,5 -> 3 y -2,5 -> -3), así un descuento y un recargo son simétricos.
 * Las cuentas intermedias usan BigInt: no hay errores de coma flotante.
 */
export const BASE_BP = 10000;

export function validarEntero(valor, nombre = 'importe') {
  if (!Number.isSafeInteger(valor)) throw new TypeError(`"${nombre}" debe ser un entero: ${valor}`);
  return valor;
}

/** `numerador / denominador` redondeado. Recibe enteros (Number o BigInt). */
export function dividirRedondeando(numerador, denominador) {
  const n = BigInt(numerador);
  const d = BigInt(denominador);
  if (d <= 0n) throw new RangeError('El denominador debe ser mayor que cero');
  const absoluto = n < 0n ? -n : n;
  const cociente = (absoluto * 2n + d) / (d * 2n);
  return validarEntero(Number(n < 0n ? -cociente : cociente), 'resultado');
}

export function porcentaje(cent, bp) {
  validarEntero(cent);
  validarEntero(bp, 'bp');
  return dividirRedondeando(BigInt(cent) * BigInt(bp), BASE_BP);
}

export function multiplicar(cent, cantidad) {
  validarEntero(cent);
  validarEntero(cantidad, 'cantidad');
  return validarEntero(cent * cantidad, 'resultado');
}

export const sumar = (...importes) => importes.reduce((total, v) => validarEntero(total + validarEntero(v), 'resultado'), 0);

/**
 * Reparte `monto` (puede ser negativo) en proporción a `pesos` (enteros >= 0)
 * por el método del mayor resto: la suma de las partes es exactamente `monto`.
 */
export function repartir(monto, pesos) {
  validarEntero(monto, 'monto');
  if (!Array.isArray(pesos) || pesos.some((p) => !Number.isSafeInteger(p) || p < 0)) {
    throw new TypeError('"pesos" debe ser una lista de enteros no negativos');
  }
  const total = pesos.reduce((a, p) => a + BigInt(p), 0n);
  if (total === 0n) {
    if (monto !== 0) throw new RangeError('No se puede repartir un monto sin pesos');
    return pesos.map(() => 0);
  }
  const signo = monto < 0 ? -1 : 1;
  const absoluto = BigInt(Math.abs(monto));
  const partes = pesos.map((p, indice) => {
    const producto = absoluto * BigInt(p);
    return { indice, base: producto / total, resto: producto % total };
  });
  let sobrante = absoluto - partes.reduce((a, x) => a + x.base, 0n);
  for (const parte of [...partes].sort((a, b) => (a.resto === b.resto ? a.indice - b.indice : (a.resto > b.resto ? -1 : 1)))) {
    if (sobrante === 0n) break;
    parte.base += 1n;
    sobrante -= 1n;
  }
  return partes.map((x) => (x.base === 0n ? 0 : signo * Number(x.base)));
}

/** Desglose de un precio final que ya incluye IVA y otros impuestos. Las partes suman el total. */
export function desglosarImpuestos(totalCent, ivaBp, otrosBp = 0) {
  validarEntero(totalCent, 'totalCent');
  validarEntero(ivaBp, 'ivaBp');
  validarEntero(otrosBp, 'otrosBp');
  const divisor = BASE_BP + ivaBp + otrosBp;
  const iva_cent = dividirRedondeando(BigInt(totalCent) * BigInt(ivaBp), divisor);
  const otros_impuestos_cent = dividirRedondeando(BigInt(totalCent) * BigInt(otrosBp), divisor);
  return { sin_impuestos_cent: totalCent - iva_cent - otros_impuestos_cent, iva_cent, otros_impuestos_cent };
}

/** Precio final a partir de uno sin impuestos (cuando `precios.incluyenIva` es false). */
export const agregarImpuestos = (netoCent, ivaBp, otrosBp = 0) => sumar(netoCent, porcentaje(netoCent, ivaBp), porcentaje(netoCent, otrosBp));

/** "1234", "1234.5" o "1234,50" -> centavos. Sin separador de miles. `null` si no es válido. */
export function desdeDecimal(texto) {
  const partes = /^(-)?(\d{1,13})(?:[.,](\d{1,2}))?$/.exec(String(texto).trim());
  if (!partes) return null;
  const [, menos, enteros, decimales = ''] = partes;
  const cent = Number(enteros) * 100 + Number(decimales.padEnd(2, '0'));
  return menos && cent !== 0 ? -cent : cent;
}

export function formatear(cent, { locale, moneda }) {
  validarEntero(cent);
  return new Intl.NumberFormat(locale, { style: 'currency', currency: moneda }).format(cent / 100);
}
