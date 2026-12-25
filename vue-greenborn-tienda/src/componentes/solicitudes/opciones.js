/** Etiquetas de solicitudes (3.23); las usan la tienda y el panel. */
export const DERECHOS_ARCO = {
  acceso: 'Acceso',
  rectificacion: 'Rectificación',
  cancelacion: 'Cancelación',
  oposicion: 'Oposición',
}
export const DERECHOS = { ...DERECHOS_ARCO, arrepentimiento: 'Arrepentimiento', contacto: 'Contacto' }
export const TIPOS = { arco: 'ARCO', arrepentimiento: 'Arrepentimiento', contacto: 'Contacto' }
export const ESTADOS = {
  recibida: 'Recibida',
  en_verificacion: 'En verificación',
  en_proceso: 'En proceso',
  respondida: 'Respondida',
  rechazada: 'Rechazada',
  vencida: 'Vencida',
}
export const etiqueta = (tabla, valor) => (Object.hasOwn(tabla, valor) ? tabla[valor] : valor)
export const emailValido = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
export const mensajeDeError = (e) => (e.name === 'ErrorApi' ? e.message : 'Ocurrió un error inesperado. Probá de nuevo.')
