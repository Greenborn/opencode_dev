/** `region` es `config.region` (locale, moneda, zonaHoraria). Los importes son centavos enteros. */
export function formatearPrecio(cent, region) {
  if (!Number.isSafeInteger(cent)) throw new TypeError(`Importe inválido: ${cent}`)
  return new Intl.NumberFormat(region.locale, { style: 'currency', currency: region.moneda }).format(cent / 100)
}

export function formatearFecha(iso, region, opciones = { dateStyle: 'short', timeStyle: 'short' }) {
  return new Intl.DateTimeFormat(region.locale, { timeZone: region.zonaHoraria, ...opciones }).format(new Date(iso))
}

/** Menor cantidad que cumple mínimo y múltiplo. */
export function cantidadInicial({ cantidad_minima, multiplo }) {
  return Math.ceil(cantidad_minima / multiplo) * multiplo
}
