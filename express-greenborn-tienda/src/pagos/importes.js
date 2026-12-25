/** La API de Orders usa importes decimales en texto; la tienda usa enteros en centavos. */
export function aDecimal(centavos) {
  if (!Number.isSafeInteger(centavos) || centavos < 0) throw new TypeError(`Importe inválido: ${centavos}`);
  return `${Math.floor(centavos / 100)}.${String(centavos % 100).padStart(2, '0')}`;
}

export function aCentavos(texto) {
  const partes = /^(\d+)(?:\.(\d{1,2}))?$/.exec(String(texto));
  if (!partes) throw new TypeError(`Importe inválido: ${texto}`);
  const decimales = partes[2] === undefined ? '' : partes[2];
  return Number(partes[1]) * 100 + Number(decimales.padEnd(2, '0'));
}
