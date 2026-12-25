/** Definición del ABM de cupones (express-greenborn-crud, para CrudModulo en el front). */
import { ErrorCrud } from '@greenborn/express-greenborn-crud';
import { normalizarCodigoCupon, TIPOS_CUPON } from '../dominio/precios.js';
import { sellar } from '../util/comun.js';
import { validarFechas } from './promociones.js';

const numero = (field, headerName) => ({ field, headerName, type: 'number', sortable: true });

export const CAMPOS_CUPON = [
  { field: 'codigo', headerName: 'Código', type: 'text', required: true, sortable: true, filterable: true, searchable: true, maxLength: 40 },
  { field: 'tipo', headerName: 'Tipo', type: 'select', required: true, filterable: true, options: TIPOS_CUPON.map((t) => ({ value: t, label: t })) },
  numero('valor', 'Valor (bp o centavos)'),
  numero('minimo_cent', 'Compra mínima'),
  numero('tope_cent', 'Tope de descuento'),
  numero('usos_maximos', 'Usos máximos'),
  numero('usos_por_cliente', 'Usos por cliente'),
  { ...numero('usos', 'Usos'), writable: false },
  { field: 'desde', headerName: 'Desde', type: 'date', sortable: true },
  { field: 'hasta', headerName: 'Hasta', type: 'date', sortable: true },
  { field: 'activo', headerName: 'Activo', type: 'boolean', filterable: true },
];

// Mínimo admitido por columna y si admite nulo.
const ENTEROS = { valor: [0, false], minimo_cent: [0, false], tope_cent: [1, true], usos_maximos: [1, true], usos_por_cliente: [1, true] };

/** Valida el cambio sobre el cupón resultante y devuelve los datos normalizados. */
function preparar(datos, actual) {
  const errores = {};
  const salida = { ...datos, ...validarFechas(datos, errores) };
  if (datos.codigo !== undefined) {
    salida.codigo = normalizarCodigoCupon(datos.codigo);
    if (!/^[A-Z0-9_-]{3,40}$/.test(salida.codigo)) errores.codigo = 'De 3 a 40 letras, números, guion o guion bajo';
  }
  for (const [campo, [minimo, nulo]] of Object.entries(ENTEROS)) {
    const v = datos[campo];
    if (v === undefined || (v === null && nulo)) continue;
    if (!Number.isSafeInteger(v) || v < minimo) errores[campo] = `Entero mayor o igual a ${minimo}`;
  }
  if (datos.activo === null) errores.activo = 'No puede ser nulo';
  const final = { ...actual, ...salida };
  if (final.tipo === 'porcentaje' && !(final.valor >= 1 && final.valor <= 10000)) errores.valor = 'Entre 1 y 10000 puntos básicos';
  if (final.tipo === 'monto' && !(final.valor >= 1)) errores.valor = 'Debe ser mayor que cero (centavos)';
  if (final.desde && final.hasta && final.desde > final.hasta) errores.hasta = 'Debe ser posterior a "desde"';
  if (Object.keys(errores).length > 0) throw new ErrorCrud(400, 'Datos inválidos', errores);
  return salida;
}

export function opcionesCrudCupones(ctx) {
  return {
    recurso: 'tienda_cupones',
    tabla: 'tienda_cupones',
    campos: CAMPOS_CUPON,
    hooks: {
      antesCrear: async (req, datos) => sellar(ctx, preparar(datos, {}), { nuevo: true }),
      antesEditar: async (req, datos, actual) => sellar(ctx, preparar(datos, actual)),
    },
  };
}
