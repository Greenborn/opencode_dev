/** Reglas puras de promociones: vigencia, alcance y elección de la mejor por línea (no se acumulan). */
import { multiplicar, porcentaje } from './dinero.js';

export const TIPOS_PROMOCION = ['porcentaje', 'monto', 'cantidad'];
export const TIPOS_ALCANCE = ['todo', 'producto', 'categoria', 'marca'];

/** `ahora`, `desde` y `hasta` en ISO-8601 UTC; los extremos están incluidos. */
export const estaVigente = ({ desde, hasta }, ahora) => (!desde || desde <= ahora) && (!hasta || hasta >= ahora);

export function aplicaA(alcances, { producto_id, categoria_ids, marca_id }) {
  return alcances.some(({ tipo, referencia_id }) => {
    if (tipo === 'todo') return true;
    if (tipo === 'producto') return referencia_id === producto_id;
    if (tipo === 'categoria') return categoria_ids.includes(referencia_id);
    if (tipo === 'marca') return referencia_id === marca_id;
    return false;
  });
}

/** Descuento total de la línea. Nunca supera su importe. */
export function descuentoDe(promocion, precio_cent, cantidad) {
  const importe = multiplicar(precio_cent, cantidad);
  if (promocion.tipo === 'monto') return multiplicar(Math.min(promocion.valor, precio_cent), cantidad);
  if (promocion.tipo === 'cantidad' && cantidad < promocion.cantidad_minima) return 0;
  return Math.min(importe, porcentaje(importe, promocion.valor));
}

/** La de mayor descuento; a igual descuento, mayor `prioridad` y luego la más antigua. */
export function mejorPromocion({ promociones, variante, precio_cent, cantidad }) {
  let mejor = { promocion: null, descuento_cent: 0 };
  for (const promocion of promociones) {
    if (!aplicaA(promocion.alcances, variante)) continue;
    const descuento_cent = descuentoDe(promocion, precio_cent, cantidad);
    if (descuento_cent <= 0) continue;
    const actual = mejor.promocion;
    const gana = !actual
      || descuento_cent > mejor.descuento_cent
      || (descuento_cent === mejor.descuento_cent && (promocion.prioridad > actual.prioridad
        || (promocion.prioridad === actual.prioridad && promocion.id < actual.id)));
    if (gana) mejor = { promocion, descuento_cent };
  }
  return mejor;
}
