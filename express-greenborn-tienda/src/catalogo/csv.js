import { errorValidacion } from '../errores.js';

/**
 * Inyección de fórmulas: un texto que Excel tomaría como fórmula (`=`, `+`, `-`, `@`, tabulador o salto)
 * sale precedido de `'`. También los que ya empiezan con `'` antes de uno de esos, para que
 * `desneutralizar` (importación) recupere exactamente el valor original.
 */
export const neutralizar = (texto) => (/^'*[=+\-@\t\r\n]/.test(texto) ? `'${texto}` : texto);
export const desneutralizar = (texto) => (/^'+[=+\-@\t\r\n]/.test(texto) ? texto.slice(1) : texto);

/** Los números van tal cual; `null` y `undefined` quedan vacíos; todo texto va entre comillas. */
function celdaCsv(valor) {
  if (valor === null || valor === undefined) return '';
  if (typeof valor === 'number') return String(valor);
  return `"${neutralizar(String(valor)).replaceAll('"', '""')}"`;
}

/** CSV para Excel: BOM UTF-8, separador `;` y fin de línea CRLF. `filas` son objetos con las claves de `columnas`. */
export function escribirCsv(columnas, filas) {
  const lineas = [columnas.join(';'), ...filas.map((fila) => columnas.map((c) => celdaCsv(fila[c])).join(';'))];
  return `\uFEFF${lineas.join('\r\n')}\r\n`;
}

/** CSV con comillas dobles; el separador (`;` o `,`) se deduce del encabezado. Devuelve filas de celdas. */
export function leerCsv(texto) {
  const contenido = texto.replace(/^\uFEFF/, '');
  const [encabezado] = contenido.split('\n', 1);
  const separador = encabezado.includes(';') ? ';' : ',';
  const filas = [];
  let fila = [];
  let celda = '';
  let entreComillas = false;
  const cerrarFila = () => {
    fila.push(celda.trim());
    if (fila.some((c) => c !== '')) filas.push(fila);
    fila = [];
    celda = '';
  };
  for (let i = 0; i < contenido.length; i += 1) {
    const c = contenido[i];
    if (entreComillas) {
      if (c !== '"') celda += c;
      else if (contenido[i + 1] === '"') { celda += '"'; i += 1; } else entreComillas = false;
    } else if (c === '"' && celda === '') entreComillas = true;
    else if (c === separador) { fila.push(celda.trim()); celda = ''; } else if (c === '\n') cerrarFila();
    else if (c !== '\r') celda += c;
  }
  if (entreComillas) throw errorValidacion({ csv: 'Hay comillas sin cerrar' });
  cerrarFila();
  return filas;
}
