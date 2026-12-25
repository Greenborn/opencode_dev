import { ErrorTienda } from '../errores.js';
import { validarDatos } from '../middlewares/validar.js';
import { ESQUEMA, MODULOS_NO_DISPONIBLES } from './esquema.js';
import { origenSeguro } from './origen.js';

const esObjeto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

export function errorConfig(ruta, mensaje) {
  return new ErrorTienda('CONFIG_INVALIDA', `Configuración inválida en "${ruta}": ${mensaje}`, { http: 500, errores: { [ruta]: mensaje } });
}

/** Crea las secciones opcionales ausentes para que se apliquen sus valores por defecto. */
function completarSecciones(datos, campos) {
  if (!esObjeto(datos)) return datos;
  const salida = { ...datos };
  for (const [clave, regla] of Object.entries(campos)) {
    if (regla.tipo !== 'objeto') continue;
    if (salida[clave] === undefined) {
      if (!regla.seccion) continue;
      salida[clave] = {};
    }
    salida[clave] = completarSecciones(salida[clave], regla.campos);
  }
  return salida;
}

function congelar(valor) {
  if (valor !== null && typeof valor === 'object') Object.values(valor).forEach(congelar);
  return Object.freeze(valor);
}

function urlValida(texto) {
  return URL.canParse(texto) && ['http:', 'https:'].includes(new URL(texto).protocol);
}

function zonaValida(locale, zona) {
  try {
    new Intl.DateTimeFormat(locale, { timeZone: zona });
    return true;
  } catch (error) {
    console.log(`[tienda] región inválida (${locale}, ${zona}): ${error.message}`);
    return false;
  }
}

/**
 * Valida la configuración fija contra el esquema y las dependencias inyectadas.
 * Devuelve una copia completa y congelada; lanza CONFIG_INVALIDA con la ruta exacta.
 */
export function validarConfig(config, { mercadoPago, enviarEmail, notificaciones } = {}) {
  if (!esObjeto(config)) throw errorConfig('config', 'es obligatoria y debe ser un objeto');
  let limpia;
  try {
    limpia = validarDatos(ESQUEMA, completarSecciones(config, ESQUEMA));
  } catch (error) {
    if (error.codigo !== 'VALIDACION') throw error;
    const [ruta, mensaje] = Object.entries(error.errores)[0];
    throw errorConfig(ruta, mensaje);
  }

  for (const modulo of MODULOS_NO_DISPONIBLES) {
    if (limpia.modulos[modulo]) throw errorConfig(`modulos.${modulo}`, 'módulo no disponible en esta versión');
  }
  if (!urlValida(limpia.marca.urlPublica)) throw errorConfig('marca.urlPublica', 'debe ser una URL http(s)');
  if (!zonaValida(limpia.region.locale, limpia.region.zonaHoraria)) throw errorConfig('region.zonaHoraria', 'locale o zona horaria inválidos');
  if (limpia.venta.modo === 'whatsapp' && !limpia.marca.contacto.whatsapp) {
    throw errorConfig('marca.contacto.whatsapp', 'es obligatorio con venta.modo "whatsapp"');
  }
  if (limpia.venta.modo !== 'catalogo' && !Object.values(limpia.envios).some(Boolean)) {
    throw errorConfig('envios', 'debe haber al menos una forma de entrega activa');
  }
  if (limpia.clientes.registroLocal && typeof enviarEmail !== 'function') {
    throw errorConfig('enviarEmail', 'es obligatorio con clientes.registroLocal (verificación y recuperación)');
  }
  if (limpia.modulos.pwa && limpia.pwa.activa && !origenSeguro(limpia.marca.urlPublica)) {
    throw errorConfig('pwa.activa', 'exige marca.urlPublica HTTPS (o localhost)');
  }
  if (limpia.pwa.push) {
    if (!limpia.modulos.pwa) throw errorConfig('pwa.push', 'requiere modulos.pwa');
    const metodos = ['estaConfigurado', 'enviarPushAUsuario'];
    if (!notificaciones || typeof notificaciones.router !== 'function' || metodos.some((m) => typeof notificaciones[m] !== 'function')) {
      throw errorConfig('pwa.push', 'requiere la opción "notificaciones" (createNotificaciones de express-greenborn-notificaciones)');
    }
    if (!notificaciones.estaConfigurado()) throw errorConfig('pwa.push', 'faltan las claves VAPID');
  }
  if (mercadoPago !== undefined && mercadoPago !== null) {
    const { cliente, secretoWebhook } = mercadoPago;
    const metodos = ['crearOrden', 'getOrder', 'cancelarOrden', 'reembolsarOrden'];
    if (!cliente || metodos.some((m) => typeof cliente[m] !== 'function')) {
      throw errorConfig('mercadoPago.cliente', `debe exponer ${metodos.join(', ')} (express-greenborn-mercado-pago >= 1.1.0)`);
    }
    if (typeof secretoWebhook !== 'string' || secretoWebhook === '') throw errorConfig('mercadoPago.secretoWebhook', 'es obligatorio');
    if (!limpia.marca.urlPublica.startsWith('https://')) throw errorConfig('marca.urlPublica', 'Mercado Pago exige HTTPS');
  }
  return congelar(limpia);
}
