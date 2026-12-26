/**
 * Únicas claves que se pueden guardar en `tienda_configuracion` y cambiar desde
 * el panel. Nunca secretos. Cada una se valida con la regla de `config/esquema.js`.
 */
import { errorValidacion } from '../errores.js';
import { validarDatos } from '../middlewares/validar.js';
import { ESQUEMA } from './esquema.js';
import { origenSeguro } from './origen.js';

export const CLAVES_EDITABLES = Object.freeze([
  'marca.nombre', 'marca.logoImagenId', 'marca.contacto.email', 'marca.contacto.whatsapp',
  'marca.redes.instagram', 'marca.redes.facebook', 'marca.redes.tiktok',
  'tema.colorPrimario', 'tema.colorSecundario', 'tema.fuente', 'tema.radioBorde',
  'textos.aviso', 'textos.inicio', 'textos.pie',
  'venta.maximoUnidadesPedido', 'venta.reservaAConfirmarHoras', 'venta.comprobanteRevisionHoras',
  'venta.avisoVencimientoHoras', 'venta.conciliacionDias',
  'seo.titulo', 'seo.descripcion', 'seo.imagenId', 'seo.twitter', 'seo.atribucion', 'seo.terminos',
  'legal.privacidad', 'legal.terminos', 'legal.arco',
  'legal.responsable.nombre', 'legal.responsable.documento', 'legal.responsable.domicilio', 'legal.responsable.email',
  'pwa.activa', 'pwa.ofrecerInstalacion', 'pwa.nombreCorto', 'pwa.iconoImagenId', 'pwa.colorFondo',
]);

/** Claves que tienen sentido con esta configuración fija (sin `modulos.pwa` no hay `pwa.*`). */
export const clavesDisponibles = (config) => CLAVES_EDITABLES.filter((clave) => config.modulos.pwa || !clave.startsWith('pwa.'));

export function reglaEditable(clave) {
  if (!CLAVES_EDITABLES.includes(clave)) return null;
  return clave.split('.').reduce((regla, parte) => (regla.campos ?? regla)[parte], ESQUEMA);
}

/** Valida un valor editable; `config` sirve para las reglas que dependen de la configuración fija. */
export function validarEditable(clave, valor, config) {
  const regla = reglaEditable(clave);
  if (!regla) throw errorValidacion({ [clave]: 'No es una clave editable' });
  if (!clavesDisponibles(config).includes(clave)) throw errorValidacion({ [clave]: 'El módulo PWA está deshabilitado' });
  const limpio = validarDatos({ [clave]: { ...regla, requerido: true } }, { [clave]: valor })[clave];
  if (clave === 'marca.contacto.whatsapp' && config.venta.modo === 'whatsapp' && !limpio) {
    throw errorValidacion({ [clave]: 'Es obligatorio en modo WhatsApp' });
  }
  if (clave === 'pwa.activa' && limpio && !origenSeguro(config.marca.urlPublica)) {
    throw errorValidacion({ [clave]: 'La aplicación instalable exige HTTPS (o localhost)' });
  }
  return limpio;
}

/** Devuelve una copia de `objeto` con `clave.con.puntos = valor`. */
export function aplicarClave(objeto, clave, valor) {
  const [primera, ...resto] = clave.split('.');
  return { ...objeto, [primera]: resto.length === 0 ? valor : aplicarClave(objeto[primera] ?? {}, resto.join('.'), valor) };
}
