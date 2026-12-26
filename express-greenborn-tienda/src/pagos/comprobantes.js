/** Comprobantes en PDF: archivos privados en disco. Las imágenes van por `express-greenborn-imagenes`. */
import { randomBytes } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { errorConfig } from '../config/validar.js';

const NOMBRE = /^[0-9a-f]{48}\.pdf$/;

/** Firma del contenido: encabezado `%PDF-x.y` al inicio y marca `%%EOF` en el último KB. */
export const tieneFirmaPdf = (cuerpo) => /^%PDF-\d\.\d/.test(cuerpo.subarray(0, 8).toString('latin1'))
  && cuerpo.subarray(-1024).includes('%%EOF');

export const empiezaComoPdf = (cuerpo) => cuerpo.subarray(0, 5).toString('latin1') === '%PDF-';

const contiene = (carpeta, ruta) => {
  const resto = relative(carpeta, ruta);
  return resto === '' || (resto !== '..' && !resto.startsWith(`..${sep}`) && !isAbsolute(resto));
};

export function crearAlmacenComprobantes(opciones) {
  if (typeof opciones?.directorio !== 'string' || opciones.directorio === '') {
    throw errorConfig('comprobantes.directorio', 'es obligatorio (carpeta privada para los PDF)');
  }
  const directorio = resolve(opciones.directorio);
  const rutaDe = (nombre) => {
    if (!NOMBRE.test(nombre)) throw new Error(`[tienda] nombre de comprobante no válido: ${nombre}`);
    return join(directorio, nombre);
  };

  return {
    /** Falla si la carpeta privada y una carpeta pública se contienen. */
    exigirFueraDe(publica) {
      const otra = resolve(publica);
      if (contiene(otra, directorio) || contiene(directorio, otra)) {
        throw errorConfig('comprobantes.directorio', 'debe estar fuera de la carpeta pública');
      }
    },
    async guardar(cuerpo) {
      const nombre = `${randomBytes(24).toString('hex')}.pdf`;
      await mkdir(directorio, { recursive: true, mode: 0o700 });
      await writeFile(rutaDe(nombre), cuerpo, { flag: 'wx', mode: 0o600 });
      return nombre;
    },
    leer: (nombre) => readFile(rutaDe(nombre)),
    eliminar: (nombre) => unlink(rutaDe(nombre)),
  };
}
