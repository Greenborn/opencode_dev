/**
 * Cálculo de plazos en la zona horaria de la tienda. Funciones puras.
 * ORIENTATIVO: los plazos legales no fueron revisados por un abogado.
 */
const DIA_MS = 24 * 60 * 60 * 1000;

function partes(instante, zonaHoraria) {
  const formato = new Intl.DateTimeFormat('en-US', {
    timeZone: zonaHoraria, hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
  return Object.fromEntries(formato.formatToParts(instante).map((p) => [p.type, Number(p.value)]));
}

/** Día local (`AAAA-MM-DD`) de un instante ISO. */
export function diaLocal(iso, zonaHoraria) {
  const p = partes(new Date(iso), zonaHoraria);
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

const sumarDia = (dia, cantidad) => new Date(Date.parse(`${dia}T00:00:00Z`) + cantidad * DIA_MS).toISOString().slice(0, 10);

/** Instante UTC del último segundo de un día local. */
function finDelDia(dia, zonaHoraria) {
  const deseado = Date.parse(`${dia}T23:59:59Z`);
  let instante = deseado;
  // Dos pasadas: la segunda corrige un cambio de horario entre ambos instantes.
  for (let i = 0; i < 2; i += 1) {
    const p = partes(new Date(instante), zonaHoraria);
    instante += deseado - Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  }
  return new Date(instante).toISOString();
}

export function esHabil(dia, feriados) {
  const semana = new Date(`${dia}T00:00:00Z`).getUTCDay();
  return semana !== 0 && semana !== 6 && !feriados.includes(dia);
}

/** Fin del día `dias` corridos después de `desde` (el día de `desde` no cuenta). */
export function sumarCorridos(desde, dias, { zonaHoraria }) {
  return finDelDia(sumarDia(diaLocal(desde, zonaHoraria), dias), zonaHoraria);
}

/** Igual, contando solo lunes a viernes que no estén en `feriados`. */
export function sumarHabiles(desde, dias, { zonaHoraria, feriados }) {
  let dia = diaLocal(desde, zonaHoraria);
  for (let contados = 0; contados < dias;) {
    dia = sumarDia(dia, 1);
    if (esHabil(dia, feriados)) contados += 1;
  }
  return finDelDia(dia, zonaHoraria);
}

/** Días de calendario que faltan (negativo si ya venció). */
export function diasRestantes(ahora, vence_en, { zonaHoraria }) {
  return Math.round((Date.parse(diaLocal(vence_en, zonaHoraria)) - Date.parse(diaLocal(ahora, zonaHoraria))) / DIA_MS);
}

/** Plazo de respuesta de una solicitud según su derecho; `null` si no tiene (contacto). */
export function vencimientoSolicitud(derecho, desde, config) {
  const { plazos, feriados } = config.legal;
  const opciones = { zonaHoraria: config.region.zonaHoraria, feriados };
  switch (derecho) {
    case 'acceso': return sumarCorridos(desde, plazos.accesoDiasCorridos, opciones);
    case 'rectificacion':
    case 'cancelacion':
    case 'oposicion': return sumarHabiles(desde, plazos.rectificacionDiasHabiles, opciones);
    case 'arrepentimiento': return sumarCorridos(desde, plazos.arrepentimientoDiasCorridos, opciones);
    case 'contacto': return null;
    default: throw new Error(`[tienda] derecho desconocido: ${derecho}`);
  }
}
