/** Cálculo puro de precios, totales e impuestos. Todo en centavos enteros. */
import { agregarImpuestos, desglosarImpuestos, dividirRedondeando, multiplicar, porcentaje, repartir, sumar } from './dinero.js';

export const TIPOS_CUPON = ['porcentaje', 'monto', 'envio_gratis'];

export const normalizarCodigoCupon = (codigo) => String(codigo).replace(/\s+/g, '').toUpperCase();
export const normalizarEmail = (email) => String(email).trim().toLowerCase();

/** Precio final al público a partir del guardado (que puede ser sin impuestos). */
export const precioFinal = (cent, { incluyenIva, iva_bp, otros_impuestos_bp }) =>
  (incluyenIva ? cent : agregarImpuestos(cent, iva_bp, otros_impuestos_bp));

/** Motivo por el que el cupón no se puede usar, o `null`. `base_cent`: productos ya con promociones. */
export function motivoCuponInvalido(cupon, { ahora, base_cent, usos_cliente }) {
  if (!cupon || !cupon.activo) return 'El cupón no existe o no está activo';
  if (cupon.desde && cupon.desde > ahora) return 'El cupón todavía no está vigente';
  if (cupon.hasta && cupon.hasta < ahora) return 'El cupón venció';
  if (cupon.usos_maximos !== null && cupon.usos >= cupon.usos_maximos) return 'El cupón se agotó';
  if (cupon.usos_por_cliente !== null && usos_cliente >= cupon.usos_por_cliente) return 'Ya usaste este cupón';
  if (base_cent < cupon.minimo_cent) return 'No se alcanza la compra mínima del cupón';
  return null;
}

export function descuentoCupon(cupon, base_cent) {
  if (cupon.tipo === 'envio_gratis') return 0;
  const bruto = cupon.tipo === 'porcentaje' ? porcentaje(base_cent, cupon.valor) : cupon.valor;
  const conTope = cupon.tope_cent === null ? bruto : Math.min(bruto, cupon.tope_cent);
  return Math.min(conTope, base_cent);
}

/**
 * Aplica cupón y ajuste del medio de pago a las líneas ya con promoción y
 * reparte ambos por mayor resto: la suma de las líneas es exacta.
 * `lineas`: `{ precio_lista_cent, cantidad, descuento_cent, iva_bp, otros_impuestos_bp, ... }`.
 */
export function calcularProductos({ lineas, cupon, ajuste_bp }) {
  const conPromo = lineas.map((l) => multiplicar(l.precio_lista_cent, l.cantidad) - l.descuento_cent);
  const base = sumar(...conPromo);
  const descuento_cupon_cent = cupon ? descuentoCupon(cupon, base) : 0;
  const delCupon = repartir(descuento_cupon_cent, conPromo);
  const conCupon = conPromo.map((v, i) => v - delCupon[i]);
  const baseAjuste = base - descuento_cupon_cent;
  const ajuste_pago_cent = Math.max(-baseAjuste, porcentaje(baseAjuste, ajuste_bp));
  const delPago = repartir(ajuste_pago_cent, conCupon);

  const finales = lineas.map((l, i) => {
    const total_cent = conCupon[i] + delPago[i];
    return {
      ...l,
      precio_unitario_cent: dividirRedondeando(conPromo[i], l.cantidad),
      ajuste_cent: delPago[i] - delCupon[i],
      total_cent,
      ...desglosarImpuestos(total_cent, l.iva_bp, l.otros_impuestos_bp),
    };
  });
  return {
    lineas: finales,
    subtotal_cent: sumar(...lineas.map((l) => multiplicar(l.precio_lista_cent, l.cantidad))),
    descuento_promos_cent: sumar(...lineas.map((l) => l.descuento_cent)),
    descuento_cupon_cent,
    ajuste_pago_cent,
    productos_cent: sumar(...finales.map((l) => l.total_cent)),
    iva_cent: sumar(...finales.map((l) => l.iva_cent)),
    sin_impuestos_cent: sumar(...finales.map((l) => l.sin_impuestos_cent)),
  };
}

/**
 * Nuevo precio de una actualización masiva. `porcentaje` en bp y `monto` en
 * centavos, ambos con signo; `fijar` es absoluto. `null` si no se puede
 * calcular (sin precio anterior) y `redondeo_cent` redondea al múltiplo más cercano.
 */
export function aplicarOperacion(anterior_cent, { tipo, valor, redondeo_cent }) {
  if (tipo !== 'fijar' && anterior_cent === null) return null;
  let nuevo = valor;
  if (tipo === 'porcentaje') nuevo = anterior_cent + porcentaje(anterior_cent, valor);
  if (tipo === 'monto') nuevo = anterior_cent + valor;
  if (redondeo_cent !== undefined) nuevo = multiplicar(dividirRedondeando(nuevo, redondeo_cent), redondeo_cent);
  return nuevo;
}
