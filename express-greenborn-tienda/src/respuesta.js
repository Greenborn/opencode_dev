/** Formato común de respuestas: `{ status, data }` o `{ status: false, codigo, message, errors? }`. */
export function ok(res, data = null, http = 200) {
  return res.status(http).json({ status: true, data });
}

export function cuerpoError(error) {
  const cuerpo = { status: false, codigo: error.codigo, message: error.message };
  if (error.errores !== undefined) cuerpo.errors = error.errores;
  if (error.datos !== undefined) cuerpo.data = error.datos;
  return cuerpo;
}
