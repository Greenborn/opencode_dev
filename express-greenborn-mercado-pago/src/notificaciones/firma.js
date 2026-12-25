import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Verificación de la firma `x-signature` de las notificaciones de Mercado Pago.
 *
 * Cadena firmada (HMAC-SHA256, hex): `id:<data.id>;request-id:<x-request-id>;ts:<ts>;`
 * omitiendo los pares sin valor. Fuentes: documentación de notificaciones de MP y
 * el validador del SDK oficial `mercadopago` 3.7.0 (utils/webhook).
 *
 * Las dos fuentes difieren en dos puntos y aquí se aceptan ambas variantes (las
 * dos exigen conocer el secreto, así que no se debilita la verificación):
 *  - data.id: la documentación pide pasarlo a minúsculas si es alfanumérico; el
 *    SDK lo usa tal como llega.
 *  - ts: la documentación lo da en milisegundos (13 dígitos) y el SDK en segundos.
 */
export function verificarFirma({ xSignature, xRequestId, dataId, secreto, toleranciaMs } = {}) {
  if (typeof secreto !== 'string' || secreto === '') {
    throw new Error('verificarFirma requiere secreto');
  }
  if (toleranciaMs !== undefined && !(Number.isFinite(toleranciaMs) && toleranciaMs > 0)) {
    throw new Error('verificarFirma: toleranciaMs debe ser un número positivo');
  }
  const firma = texto(xSignature);
  if (firma === '') return { valida: false, motivo: 'firma_ausente' };

  let ts = '';
  let v1 = '';
  for (const parte of firma.split(',')) {
    const igual = parte.indexOf('=');
    if (igual === -1) continue;
    const clave = parte.slice(0, igual).trim().toLowerCase();
    const valor = parte.slice(igual + 1).trim();
    if (clave === 'ts') ts = valor;
    if (clave === 'v1') v1 = valor;
  }
  if (!/^\d+$/.test(ts) || !/^[0-9a-fA-F]{64}$/.test(v1)) {
    return { valida: false, motivo: 'firma_mal_formada' };
  }

  const id = texto(dataId);
  const requestId = texto(xRequestId);
  const recibido = Buffer.from(v1.toLowerCase(), 'utf8');
  let coincide = false;
  for (const candidato of new Set([id.toLowerCase(), id])) {
    const partes = [];
    if (candidato !== '') partes.push(`id:${candidato}`);
    if (requestId !== '') partes.push(`request-id:${requestId}`);
    partes.push(`ts:${ts}`);
    const calculado = createHmac('sha256', secreto).update(`${partes.join(';')};`).digest('hex');
    if (timingSafeEqual(Buffer.from(calculado, 'utf8'), recibido)) coincide = true;
  }
  if (!coincide) return { valida: false, motivo: 'firma_invalida' };

  if (toleranciaMs !== undefined) {
    const tsMs = ts.length >= 13 ? Number(ts) : Number(ts) * 1000;
    if (Math.abs(Date.now() - tsMs) > toleranciaMs) {
      return { valida: false, motivo: 'fuera_de_tolerancia' };
    }
  }
  return { valida: true };
}

function texto(valor) {
  const crudo = Array.isArray(valor) ? valor[0] : valor;
  if (crudo === undefined || crudo === null) return '';
  return String(crudo).trim();
}
