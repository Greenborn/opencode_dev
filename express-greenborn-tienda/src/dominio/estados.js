/** Única fuente de las transiciones de un pedido (sección 3.6 del plan). Funciones puras. */
import { conflicto } from '../errores.js';

export const ESTADOS = Object.freeze([
  'pendiente_pago', 'a_confirmar', 'confirmado', 'en_preparacion', 'enviado',
  'listo_para_retirar', 'entregado', 'cancelado', 'expirado', 'en_revision',
]);
export const ESTADOS_PAGO = Object.freeze([
  'pendiente', 'informado', 'aprobado', 'rechazado', 'reembolso_parcial', 'reembolsado', 'contracargo',
]);
export const ESTADOS_STOCK = Object.freeze(['reservado', 'consumido', 'liberado']);
export const ACTORES = Object.freeze(['cliente', 'admin', 'sistema', 'mercado_pago']);

// desde -> hacia -> actores que pueden hacerlo
const TRANSICIONES = {
  pendiente_pago: {
    // Sin `admin`: exige el cobro (`confirmar-pago`, con su propio permiso).
    confirmado: ['sistema', 'mercado_pago'],
    expirado: ['sistema'],
    cancelado: ['cliente', 'admin', 'sistema'],
    en_revision: ['sistema', 'mercado_pago'], // monto o moneda distintos
  },
  a_confirmar: { confirmado: ['admin'], cancelado: ['cliente', 'admin'], expirado: ['sistema'] },
  confirmado: { en_preparacion: ['admin'], cancelado: ['admin'] },
  en_preparacion: { enviado: ['admin'], listo_para_retirar: ['admin'], cancelado: ['admin'] },
  enviado: { entregado: ['admin', 'sistema'] },
  listo_para_retirar: { entregado: ['admin'] },
  entregado: {},
  cancelado: { en_revision: ['sistema', 'mercado_pago'] },
  expirado: { en_revision: ['sistema', 'mercado_pago'] },
  en_revision: { confirmado: ['admin', 'sistema'], cancelado: ['admin'] },
};

const TRANSICIONES_PAGO = {
  pendiente: ['informado', 'aprobado', 'rechazado'],
  informado: ['aprobado', 'rechazado', 'pendiente'],
  rechazado: ['pendiente', 'informado', 'aprobado'],
  aprobado: ['reembolso_parcial', 'reembolsado', 'contracargo'],
  reembolso_parcial: ['reembolsado', 'contracargo'],
  reembolsado: [],
  contracargo: [],
};

/** `enviado` no aplica a retiro y `listo_para_retirar` solo a retiro o a convenir. */
function compatibleConEntrega(hacia, tipoEntrega) {
  if (hacia === 'enviado') return tipoEntrega !== 'retiro';
  if (hacia === 'listo_para_retirar') return tipoEntrega !== 'zona';
  return true;
}

export function puedeTransicionar(desde, hacia, { actor, tipoEntrega } = {}) {
  if (!ACTORES.includes(actor)) throw new TypeError(`Actor desconocido: ${actor}`);
  const actores = TRANSICIONES[desde]?.[hacia];
  return Boolean(actores) && actores.includes(actor) && compatibleConEntrega(hacia, tipoEntrega);
}

export function validarTransicion(desde, hacia, contexto) {
  if (!puedeTransicionar(desde, hacia, contexto)) {
    throw conflicto('TRANSICION_INVALIDA', `No se puede pasar de "${desde}" a "${hacia}"`);
  }
}

export function transicionesDesde(desde, contexto) {
  return Object.keys(TRANSICIONES[desde] ?? {}).filter((hacia) => puedeTransicionar(desde, hacia, contexto));
}

export const puedeCambiarPago = (desde, hacia) => Boolean(TRANSICIONES_PAGO[desde]?.includes(hacia));

export function validarCambioPago(desde, hacia) {
  if (!puedeCambiarPago(desde, hacia)) {
    throw conflicto('TRANSICION_PAGO_INVALIDA', `El pago no puede pasar de "${desde}" a "${hacia}"`);
  }
}

/** Estado con el que nace un pedido según el medio de pago elegido. */
export const estadoInicial = (medioPago) => (medioPago.requiere_pago_previo ? 'pendiente_pago' : 'a_confirmar');
