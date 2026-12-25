import { errorValidacion } from '../errores.js';
import { envolver } from './errores.js';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Con sesión de Google, sso-back exige `?unique_id=` en cada petición: es parte de la
// autenticación y no de la consulta de la ruta.
const PARAMETROS_SESION = ['unique_id'];
const sinParametrosSesion = (query) => Object.fromEntries(Object.entries(query).filter(([clave]) => !PARAMETROS_SESION.includes(clave)));
const esObjeto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function validarValor(valor, regla, ruta, errores, desdeTexto) {
  const fallo = (mensaje) => { errores[ruta] = mensaje; return undefined; };
  if (valor === null) return regla.nulo ? null : fallo('No puede ser nulo');

  switch (regla.tipo) {
    case 'texto':
    case 'email': {
      if (typeof valor !== 'string') return fallo('Debe ser un texto');
      const texto = regla.recortar === false ? valor : valor.trim();
      if (texto === '' && regla.nulo) return null;
      const min = regla.min ?? (regla.requerido ? 1 : 0);
      const max = regla.max ?? (regla.tipo === 'email' ? 191 : 500);
      if (texto.length < min) return fallo(min === 1 ? 'Es obligatorio' : `Mínimo ${min} caracteres`);
      if (texto.length > max) return fallo(`Máximo ${max} caracteres`);
      if (regla.tipo === 'email' && !EMAIL.test(texto)) return fallo('Email inválido');
      if (regla.patron && !regla.patron.test(texto)) return fallo('Formato inválido');
      return texto;
    }
    case 'entero': {
      const numero = desdeTexto && typeof valor === 'string' && /^-?\d+$/.test(valor) ? Number(valor) : valor;
      if (!Number.isSafeInteger(numero)) return fallo('Debe ser un número entero');
      if (regla.min !== undefined && numero < regla.min) return fallo(`Mínimo ${regla.min}`);
      if (regla.max !== undefined && numero > regla.max) return fallo(`Máximo ${regla.max}`);
      return numero;
    }
    case 'booleano': {
      if (typeof valor === 'boolean') return valor;
      if (desdeTexto && (valor === 'true' || valor === '1')) return true;
      if (desdeTexto && (valor === 'false' || valor === '0')) return false;
      return fallo('Debe ser verdadero o falso');
    }
    case 'opcion':
      return regla.valores.includes(valor) ? valor : fallo(`Debe ser uno de: ${regla.valores.join(', ')}`);
    case 'lista': {
      if (!Array.isArray(valor)) return fallo('Debe ser una lista');
      if (regla.min !== undefined && valor.length < regla.min) return fallo(`Mínimo ${regla.min} elementos`);
      const max = regla.max ?? 500;
      if (valor.length > max) return fallo(`Máximo ${max} elementos`);
      return valor.map((v, i) => validarValor(v, regla.elemento, `${ruta}.${i}`, errores, desdeTexto));
    }
    case 'objeto':
      if (!esObjeto(valor)) return fallo('Debe ser un objeto');
      return validarObjeto(valor, regla.campos, `${ruta}.`, errores, desdeTexto);
    default:
      throw new Error(`Tipo de regla desconocido: ${regla.tipo}`);
  }
}

function validarObjeto(datos, campos, prefijo, errores, desdeTexto) {
  const salida = {};
  for (const clave of Object.keys(datos)) {
    if (!Object.hasOwn(campos, clave)) errores[`${prefijo}${clave}`] = 'Campo desconocido';
  }
  for (const [clave, regla] of Object.entries(campos)) {
    if (!Object.hasOwn(datos, clave) || datos[clave] === undefined) {
      if (regla.requerido) errores[`${prefijo}${clave}`] = 'Es obligatorio';
      else if (Object.hasOwn(regla, 'porDefecto')) salida[clave] = regla.porDefecto;
      continue;
    }
    salida[clave] = validarValor(datos[clave], regla, `${prefijo}${clave}`, errores, desdeTexto);
  }
  return salida;
}

/** Valida un objeto contra `{ campo: regla }`. Clave desconocida: error. Lanza VALIDACION (400). */
export function validarDatos(campos, datos, { desdeTexto = false } = {}) {
  if (!esObjeto(datos)) throw errorValidacion({ '': 'Se esperaba un objeto' });
  const errores = {};
  const salida = validarObjeto(datos, campos, '', errores, desdeTexto);
  if (Object.keys(errores).length > 0) throw errorValidacion(errores);
  return salida;
}

/** Middleware: valida `body`, `query` y/o `params` y deja el resultado en `req.datos`. */
export function validar(esquemas) {
  return envolver((req, res, next) => {
    req.datos = {};
    for (const parte of ['params', 'query', 'body']) {
      if (!esquemas[parte]) continue;
      // Sin cuerpo, express deja `body` indefinido: se valida como objeto vacío.
      let origen = req[parte] === undefined ? {} : req[parte];
      if (parte === 'query') origen = sinParametrosSesion(origen);
      req.datos[parte] = validarDatos(esquemas[parte], origen, { desdeTexto: parte !== 'body' });
    }
    next();
  });
}
