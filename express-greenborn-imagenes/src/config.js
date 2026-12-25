import { resolve } from 'node:path';
import { ANCHOS_PANTALLA } from './anchos.js';
import { ErrorImagen } from './errores.js';
import { AJUSTES, FORMATOS, LADO_MAXIMO, MAX_PIXELES } from './optimizar.js';

export { FORMATOS };

const invalido = (mensaje) => new ErrorImagen('CONFIGURACION_INVALIDA', mensaje, 500);

function entero(valor, nombre, minimo, maximo) {
  if (!Number.isInteger(valor) || valor < minimo || valor > maximo) {
    throw invalido(`"${nombre}" debe ser un entero entre ${minimo} y ${maximo}`);
  }
  return valor;
}

function opcion(valor, nombre, permitidos) {
  if (!permitidos.includes(valor)) throw invalido(`"${nombre}" debe ser uno de: ${permitidos.join(', ')}`);
  return valor;
}

/** Valida las medidas de guardado. `ancho` y `alto` son obligatorios. */
export function validarGuardado(guardado) {
  if (!guardado || typeof guardado !== 'object') throw invalido('"guardado" es obligatorio: { ancho, alto }');
  const { ancho, alto, ppp = 72, ajuste = 'contener', formato = 'webp', calidad = 90, sinPerdida = 'auto' } = guardado;
  return {
    ancho: entero(ancho, 'guardado.ancho', 1, LADO_MAXIMO),
    alto: entero(alto, 'guardado.alto', 1, LADO_MAXIMO),
    ppp: entero(ppp, 'guardado.ppp', 1, 2400),
    ajuste: opcion(ajuste, 'guardado.ajuste', AJUSTES),
    formato: opcion(formato, 'guardado.formato', Object.keys(FORMATOS)),
    calidad: entero(calidad, 'guardado.calidad', 1, 100),
    sinPerdida: opcion(sinPerdida, 'guardado.sinPerdida', [true, false, 'auto']),
    // Solo si se indicó: el valor por omisión depende del ajuste final (ver gestor).
    ...('fondo' in guardado && { fondo: guardado.fondo }),
    ...('ampliar' in guardado && { ampliar: opcion(guardado.ampliar, 'guardado.ampliar', [true, false]) }),
  };
}

/**
 * Acceso de una imagen: 'publico' o `{ permisos: [...] }`. Con la lista vacía
 * alcanza con tener sesión. No hay valor implícito: debe decidirse siempre.
 */
export function validarAcceso(acceso, sso) {
  if (acceso === 'publico') return { publica: true, permisos: [] };
  const permisos = acceso?.permisos;
  if (!Array.isArray(permisos) || permisos.some((permiso) => typeof permiso !== 'string' || !permiso)) {
    throw invalido('"acceso" es obligatorio: \'publico\' o { permisos: [\'recurso.ver\'] }');
  }
  if (!sso) throw invalido('Para restringir el acceso hay que configurar "sso"');
  return { publica: false, permisos: [...permisos] };
}

export function normalizarConfig(opciones) {
  if (!opciones || typeof opciones !== 'object') throw invalido('Faltan las opciones del gestor');
  const {
    directorio,
    guardado,
    anchos = ANCHOS_PANTALLA,
    miniaturas = {},
    maxPixeles = MAX_PIXELES,
    conservarOriginal = false,
    sso = null,
    acceso = null,
    logger = console,
  } = opciones;

  if (typeof directorio !== 'string' || !directorio) throw invalido('"directorio" es obligatorio');
  if (!Array.isArray(anchos) || anchos.length === 0) throw invalido('"anchos" debe tener al menos un ancho');
  anchos.forEach((ancho) => entero(ancho, 'anchos', 1, LADO_MAXIMO));

  if (sso !== null && (typeof sso?.authMiddleware !== 'function' || typeof sso.requirePermission !== 'function')) {
    throw invalido('"sso" debe exponer authMiddleware y requirePermission (objeto de createSsoAuth)');
  }

  const { formato = 'webp', calidad = 85, pregenerar = false } = miniaturas;
  return {
    directorio: resolve(directorio),
    guardado: validarGuardado(guardado),
    anchos: [...new Set(anchos)].sort((a, b) => a - b),
    miniaturas: {
      formato: opcion(formato, 'miniaturas.formato', Object.keys(FORMATOS)),
      calidad: entero(calidad, 'miniaturas.calidad', 1, 100),
      pregenerar: opcion(pregenerar, 'miniaturas.pregenerar', [true, false]),
    },
    conservarOriginal: opcion(conservarOriginal, 'conservarOriginal', [true, false]),
    maxPixeles: entero(maxPixeles, 'maxPixeles', 1, Number.MAX_SAFE_INTEGER),
    sso,
    acceso: acceso === null ? null : validarAcceso(acceso, sso),
    logger,
  };
}
