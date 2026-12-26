/** Asunto y texto de cada aviso. Solo códigos, importes y textos fijos: nada escrito por terceros. */
import { formatear } from '../dominio/dinero.js';

const PEDIDO_CLIENTE = {
  'pedido.creado': ['Recibimos tu pedido', 'Recibimos tu pedido'],
  'pedido.confirmado': ['Pedido confirmado', 'Confirmamos tu pedido'],
  'pedido.en_preparacion': ['Estamos preparando tu pedido', 'Estamos preparando tu pedido'],
  'pedido.enviado': ['Tu pedido fue enviado', 'Enviamos tu pedido'],
  'pedido.listo_para_retirar': ['Tu pedido está listo para retirar', 'Ya podés retirar tu pedido'],
  'pedido.cancelado': ['Pedido cancelado', 'Se canceló tu pedido'],
  'pedido.expirado': ['Tu pedido venció', 'Venció el plazo de tu pedido'],
  'pago.rechazado': ['El pago fue rechazado', 'El pago no se pudo completar. Podés intentar de nuevo con tu pedido'],
  'pago.reembolsado': ['Reembolso de tu pedido', 'Registramos un reembolso de tu pedido'],
};

const PEDIDO_COMERCIO = {
  'pedido.creado': ['Nuevo pedido', 'Entró el pedido'],
  'pedido.en_revision': ['Pedido en revisión', 'Hay que revisar el pedido'],
  'pedido.por_vencer': ['Reserva por vencer', 'Está por vencer la reserva, confirmalo o cancelalo desde el panel. Pedido'],
  'pago.informado': ['Comprobante de pago recibido', 'Hay un comprobante para revisar del pedido'],
  'pago.contracargo': ['Contracargo', 'Hay un contracargo en el pedido'],
};

const SOLICITUD = {
  acceso: 'acceso a datos', rectificacion: 'rectificación de datos', cancelacion: 'cancelación de datos',
  oposicion: 'oposición al uso de datos', arrepentimiento: 'arrepentimiento de compra', contacto: 'contacto',
};
const ESTADO_SOLICITUD = {
  recibida: 'recibida', en_verificacion: 'en verificación', en_proceso: 'en proceso',
  respondida: 'respondida', rechazada: 'rechazada', vencida: 'vencida',
};

/** Avisos de solicitudes: solo código, tipo, estado, fechas y enlace de seguimiento. */
function redactarSolicitud(ctx, evento, datos, marca) {
  const { region } = ctx.config;
  const base = marca.urlPublica.replace(/\/+$/, '');
  const fecha = (iso) => new Intl.DateTimeFormat(region.locale, { dateStyle: 'short', timeZone: region.zonaHoraria }).format(new Date(iso));
  const tipo = SOLICITUD[datos.derecho];
  if (datos.para !== 'cliente') {
    const titulo = evento === 'solicitud.creada' ? 'Nueva solicitud' : 'Cambio en una solicitud';
    const lineas = [`Solicitud ${datos.codigo}: ${tipo}.`, `Estado: ${ESTADO_SOLICITUD[datos.estado]}.`];
    if (datos.vence_en) lineas.push(`Fecha límite de respuesta: ${fecha(datos.vence_en)}.`);
    lineas.push('Revisala en el panel, sección Solicitudes.');
    return { asunto: `${titulo} (${tipo}) - ${marca.nombre}`, texto: lineas.join('\n') };
  }
  const lineas = [`Tu código de seguimiento es ${datos.codigo} (${tipo}).`, `Estado: ${ESTADO_SOLICITUD[datos.estado]}.`];
  // El código de verificación se deriva recién al enviar: no queda guardado en la bandeja.
  if (datos.verificacion_emitida_en && !datos.verificada && evento !== 'solicitud.estado') {
    lineas.push(`Para verificar tu email ingresá este código (vale 24 horas): ${ctx.tokens.codigoVerificacion(datos.codigo, datos.verificacion_emitida_en)}`);
  }
  lineas.push(`Seguimiento: ${base}/solicitudes/${datos.codigo}`, 'Si no hiciste esta solicitud, ignorá este mensaje.');
  return { asunto: `Tu solicitud ${datos.codigo} - ${marca.nombre}`, texto: lineas.join('\n') };
}

/** Eventos de pedido que avisan al comprador y al comercio. */
export const avisaCliente = (evento) => Object.hasOwn(PEDIDO_CLIENTE, evento);
export const avisaComercio = (evento) => Object.hasOwn(PEDIDO_COMERCIO, evento);

/** `marca`: la vigente (`configuracion.vigente()`), no la de la configuración fija. */
export function redactar(ctx, { evento, datos, marca }) {
  if (evento.startsWith('solicitud.')) {
    // Avisos encolados antes de 3.23: solo llevaban código y tipo, y eran para el comercio.
    return redactarSolicitud(ctx, evento, datos.derecho === undefined ? { ...datos, derecho: datos.tipo, estado: 'recibida' } : datos, marca);
  }
  const { region } = ctx.config;
  const base = marca.urlPublica.replace(/\/+$/, '');
  const comercio = datos.para === 'comercio';
  const [asunto, frase] = (comercio ? PEDIDO_COMERCIO : PEDIDO_CLIENTE)[evento];
  const lineas = [`${frase}: ${datos.codigo}.`, `Total: ${formatear(datos.total_cent, { locale: region.locale, moneda: datos.moneda })}.`];
  // El enlace con el token se arma al enviar: no queda guardado en la bandeja.
  if (!comercio) lineas.push(`Seguilo en: ${base}/pedido/${datos.codigo}#t=${ctx.tokens.derivarPedido(datos.codigo)}`);
  return { asunto: `${asunto} ${datos.codigo} - ${marca.nombre}`, texto: lineas.join('\n') };
}
