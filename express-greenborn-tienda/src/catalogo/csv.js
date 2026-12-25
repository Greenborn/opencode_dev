import { errorValidacion } from '../errores.js';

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
