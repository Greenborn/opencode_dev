/**
 * Plantillas por defecto de los textos legales.
 * BORRADOR: no fueron revisadas por un abogado. No publicar sin asesoramiento legal.
 * Al cambiar un texto, subir VERSION_PLANTILLA y VIGENCIA_PLANTILLA.
 */
export const VERSION_PLANTILLA = 1;
export const VIGENCIA_PLANTILLA = '2026-12-25';

export const AVISO_BORRADOR = '**BORRADOR** - Texto sin revisión de un abogado. Debe revisarlo un asesor legal antes de publicarse.';

const lineas = (...partes) => partes.filter((p) => p !== null).join('\n');

function responsable({ responsable: r, nombreMarca, emailContacto }) {
  return lineas(
    `- Titular o razón social: ${r.nombre === null ? '[COMPLETAR titular o razón social]' : r.nombre}`,
    `- Nombre comercial: ${nombreMarca}`,
    `- CUIT: ${r.documento === null ? '[COMPLETAR CUIT]' : r.documento}`,
    `- Domicilio: ${r.domicilio === null ? '[COMPLETAR domicilio]' : r.domicilio}`,
    // Sin email propio del responsable se publica el de contacto de la tienda.
    `- Email de contacto: ${r.email === null ? emailContacto : r.email}`,
  );
}

const privacidad = (d) => `${AVISO_BORRADOR}

## Responsable

${responsable(d)}

## Datos que recolectamos y para qué

- Nombre, email y teléfono: identificarte y comunicarnos sobre tu cuenta, pedidos y solicitudes.
- Domicilio: entregar tu pedido.
- Datos fiscales, cuando corresponde: emitir el comprobante.
- Historial de pedidos: gestionar la compra, los cambios y las devoluciones, y cumplir obligaciones legales.
- Datos técnicos de navegación (como la dirección IP): seguridad y prevención de abusos.

## Base legal

La ejecución del contrato de compra y, para el envío de novedades, tu consentimiento.

## Terceros que intervienen

${lineas(
    d.mercadoPago ? '- Mercado Pago: procesamiento de pagos.' : null,
    d.google ? '- Google: ingreso con tu cuenta y envío de emails.' : null,
    '- Proveedor de email: envío de avisos.',
    '- Sistema de gestión del comercio, si está activo: registro de eventos sin datos personales.',
    '- Servicio de envío, cuando corresponde: entrega del pedido.',
  )}

## Plazos de conservación

[COMPLETAR plazos de conservación con el asesor legal]

## Seguridad

Aplicamos medidas técnicas y organizativas para proteger tus datos contra accesos no autorizados.

## Cookies y almacenamiento local

Guardamos en tu navegador el token de sesión, el carrito y las preferencias de la aplicación instalable.

## Tus derechos

Podés pedir el acceso, la rectificación, la cancelación y la oposición sobre tus datos desde [Solicitudes sobre mis datos](/arco). La autoridad de control es la Agencia de Acceso a la Información Pública (AAIP).`;

const terminos = (d) => `${AVISO_BORRADOR}

## Quién vende

${responsable(d)}

## Proceso de compra

Elegís los productos, completás tus datos, elegís la entrega y el medio de pago y confirmás el pedido. Te avisamos por email cada cambio de estado.

## Precios

Los precios se expresan en pesos argentinos${d.incluyenIva ? ' e incluyen IVA' : ''}. El total final, con descuentos y envío, se muestra antes de confirmar.

## Medios de pago y envíos

Los disponibles se muestran al comprar, con sus condiciones, costos y plazos.

## Cambios y devoluciones

[COMPLETAR política de cambios y devoluciones]

## Arrepentimiento

Podés revocar la compra dentro de los ${d.plazos.arrepentimientoDiasCorridos} días corridos desde ${d.arrepentimientoDesde === 'entrega' ? 'la entrega' : 'la confirmación'}, sin costo, desde el [Botón de arrepentimiento](/arrepentimiento).

## Uso de datos

Ver la [política de privacidad](/privacidad) y los [términos de uso de los datos](/terminos-de-uso-de-datos), que incluyen la condición de atribución.`;

const arco = (d) => `${AVISO_BORRADOR}

## Tus derechos (Ley 25.326)

- **Acceso:** saber qué datos tuyos tenemos, para qué los usamos y a quién se comunicaron.
- **Rectificación:** corregir datos inexactos o desactualizados.
- **Cancelación:** pedir la supresión de datos que ya no corresponda conservar.
- **Oposición:** pedir que no usemos tus datos para una finalidad determinada.

## Cómo pedirlo

Usá [Solicitudes sobre mis datos](/arco). Recibís un código de seguimiento por email y un código de un solo uso para verificar que el email es tuyo. No te pedimos documentos ni fotos.

## Plazos orientativos

- Acceso: ${d.plazos.accesoDiasCorridos} días corridos.
- Rectificación, cancelación y oposición: ${d.plazos.rectificacionDiasHabiles} días hábiles.

## Responsable

${responsable(d)}

La autoridad de control es la Agencia de Acceso a la Información Pública (AAIP).`;

export const DOCUMENTOS = Object.freeze({
  privacidad: { titulo: 'Política de privacidad', clave: 'legal.privacidad', plantilla: privacidad },
  'terminos-y-condiciones': { titulo: 'Términos y condiciones', clave: 'legal.terminos', plantilla: terminos },
  'derechos-arco': { titulo: 'Derechos ARCO', clave: 'legal.arco', plantilla: arco },
});
