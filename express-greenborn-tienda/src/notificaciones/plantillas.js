/** Asunto y texto de cada aviso. Solo códigos, importes y textos fijos: nada escrito por terceros. */
import { formatear } from '../dominio/dinero.js';

const PEDIDO_CLIENTE = {
  'pedido.creado': ['Recibimos tu pedido', 'Recibimos tu pedido'],
  'pedido.confirmado': ['Pedido confirmado', 'Confirmamos tu pedido'],
  'pedido.en_preparacion': ['Estamos preparando tu pedido', 'Estamos preparando tu pedido'],
  'pedido.enviado': ['Tu pedido fue enviado', 'Enviamos tu pedido'],
  'pedido.listo_para_retirar': ['Tu pedido está listo para retirar', 'Ya podés retirar tu pedido'],
  'pedido.cancelado': ['Pedido cancelado', 'Se canceló tu pedido'],
  'pedido.expirado': ['Tu pedido venció', 'Venció el plazo de pago de tu pedido'],
  'pago.rechazado': ['El pago fue rechazado', 'El pago no se pudo completar. Podés intentar de nuevo con tu pedido'],
  'pago.reembolsado': ['Reembolso de tu pedido', 'Registramos un reembolso de tu pedido'],
};

const PEDIDO_COMERCIO = {
  'pedido.creado': ['Nuevo pedido', 'Entró el pedido'],
  'pedido.en_revision': ['Pedido en revisión', 'Hay que revisar el pedido'],
  'pago.informado': ['Comprobante de pago recibido', 'Hay un comprobante para revisar del pedido'],
  'pago.contracargo': ['Contracargo', 'Hay un contracargo en el pedido'],
};

/** Eventos de pedido que avisan al comprador y al comercio. */
export const avisaCliente = (evento) => Object.hasOwn(PEDIDO_CLIENTE, evento);
export const avisaComercio = (evento) => Object.hasOwn(PEDIDO_COMERCIO, evento);

export function redactar(ctx, { evento, datos }) {
  const { marca, region } = ctx.config;
  const base = marca.urlPublica.replace(/\/+$/, '');
  if (evento === 'solicitud.creada') {
    return { asunto: `Nueva solicitud (${datos.tipo}) - ${marca.nombre}`, texto: `Entró la solicitud ${datos.codigo} de tipo ${datos.tipo}. Revisala en el panel.` };
  }
  const comercio = datos.para === 'comercio';
  const [asunto, frase] = (comercio ? PEDIDO_COMERCIO : PEDIDO_CLIENTE)[evento];
  const lineas = [`${frase}: ${datos.codigo}.`, `Total: ${formatear(datos.total_cent, { locale: region.locale, moneda: datos.moneda })}.`];
  // El enlace con el token se arma al enviar: no queda guardado en la bandeja.
  if (!comercio) lineas.push(`Seguilo en: ${base}/pedido/${datos.codigo}#t=${ctx.tokens.derivarPedido(datos.codigo)}`);
  return { asunto: `${asunto} ${datos.codigo} - ${marca.nombre}`, texto: lineas.join('\n') };
}
