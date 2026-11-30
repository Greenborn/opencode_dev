// Respuesta HTTP para los errores al resolver el usuario local de una sesión SSO.
// Devuelve null si el error es de otro tipo.
export function ssoUserErrorResponse(error) {
  if (error?.code === 'SSO_USER_DATA_MISSING') {
    return {
      status: 401,
      body: { success: false, message: 'Se requiere iniciar sesión nuevamente', error: error.code, require_reauth: true },
    };
  }
  if (error?.code === 'SSO_USER_NOT_LINKED') {
    return { status: 403, body: { success: false, message: error.message, error: error.code } };
  }
  return null;
}
