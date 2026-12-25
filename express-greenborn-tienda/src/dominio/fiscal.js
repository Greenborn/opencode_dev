/** Reglas de datos fiscales (sección 3.8.9 del plan). Funciones puras. */
export const CONDICIONES_IVA = Object.freeze(['responsable_inscripto', 'monotributo', 'exento', 'consumidor_final']);
export const TIPOS_DOCUMENTO = Object.freeze(['DNI', 'CUIT', 'CUIL']);
export const TIPOS_PERSONA = Object.freeze(['fisica', 'juridica']);

const PESOS = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];

/** CUIT/CUIL de 11 dígitos con dígito verificador correcto. */
export function cuitValido(numero) {
  if (!/^\d{11}$/.test(numero)) return false;
  const suma = PESOS.reduce((total, peso, i) => total + peso * Number(numero[i]), 0);
  const resto = 11 - (suma % 11);
  const digito = resto === 11 ? 0 : resto;
  return digito !== 10 && digito === Number(numero[10]);
}

/** Quita puntos, guiones y espacios. */
export const normalizarDocumento = (numero) => String(numero).replace(/[.\-\s]/g, '');

const vacio = (v) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '');
const LARGOS = { razon_social: 200, domicilio_fiscal: 255, codigo_postal: 10, localidad: 100, provincia: 100, email: 191 };
const CAMPOS = ['tipo_persona', 'razon_social', 'tipo_documento', 'numero_documento', 'condicion_iva', ...Object.keys(LARGOS).slice(1)];

/**
 * Valida y normaliza los datos fiscales. Devuelve `{ datos, errores }`;
 * `datos` trae todas las columnas (con `null` en las ausentes).
 * `exigirDocumento: false` permite omitir el documento solo a consumidor final.
 */
export function validarDatosFiscales(entrada, { exigirDocumento = true } = {}) {
  const errores = {};
  const datos = Object.fromEntries(CAMPOS.map((c) => [c, null]));
  for (const [campo, valor] of Object.entries(entrada)) {
    if (!CAMPOS.includes(campo)) errores[campo] = 'Campo desconocido';
    else if (!vacio(valor)) {
      if (typeof valor !== 'string') errores[campo] = 'Debe ser un texto';
      else datos[campo] = valor.trim();
    }
  }
  for (const [campo, max] of Object.entries(LARGOS)) {
    if (datos[campo] !== null && datos[campo].length > max) errores[campo] = `Máximo ${max} caracteres`;
  }
  if (datos.email !== null && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(datos.email)) errores.email = 'Email inválido';

  if (!TIPOS_PERSONA.includes(datos.tipo_persona)) errores.tipo_persona = `Debe ser uno de: ${TIPOS_PERSONA.join(', ')}`;
  if (!CONDICIONES_IVA.includes(datos.condicion_iva)) errores.condicion_iva = `Debe ser uno de: ${CONDICIONES_IVA.join(', ')}`;
  if (datos.razon_social === null) errores.razon_social = 'Es obligatorio';

  const soloCuit = datos.tipo_persona === 'juridica' || (datos.condicion_iva !== null && datos.condicion_iva !== 'consumidor_final');
  const hayDocumento = datos.tipo_documento !== null || datos.numero_documento !== null;
  if (exigirDocumento || soloCuit || hayDocumento) {
    if (!TIPOS_DOCUMENTO.includes(datos.tipo_documento)) errores.tipo_documento = `Debe ser uno de: ${TIPOS_DOCUMENTO.join(', ')}`;
    else if (soloCuit && datos.tipo_documento !== 'CUIT') errores.tipo_documento = 'Para esa condición o tipo de persona se exige CUIT';
    if (datos.numero_documento === null) errores.numero_documento = 'Es obligatorio';
    else {
      datos.numero_documento = normalizarDocumento(datos.numero_documento);
      if (datos.tipo_documento === 'DNI' && !/^\d{7,8}$/.test(datos.numero_documento)) errores.numero_documento = 'El DNI debe tener 7 u 8 dígitos';
      if ((datos.tipo_documento === 'CUIT' || datos.tipo_documento === 'CUIL') && !cuitValido(datos.numero_documento)) {
        errores.numero_documento = 'Número o dígito verificador inválido';
      }
    }
  }
  if (datos.condicion_iva !== null && datos.condicion_iva !== 'consumidor_final' && datos.domicilio_fiscal === null) {
    errores.domicilio_fiscal = 'Es obligatorio para esa condición de IVA';
  }
  return { datos, errores };
}
