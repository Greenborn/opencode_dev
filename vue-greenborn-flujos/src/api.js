// Cliente de la API del motor. El host inyecta `api.request(metodo, ruta, { params, body })`,
// que devuelve el cuerpo JSON de la respuesta. El paquete no conoce axios ni el SSO.

export const EVENTOS_PROGRESO = [
  'flujos:ejecucion:inicio',
  'flujos:ejecucion:paso',
  'flujos:ejecucion:salida',
  'flujos:ejecucion:fin',
];

async function pedir(api, metodo, ruta, extra = {}) {
  const cuerpo = await api.request(metodo, ruta, extra);
  if (cuerpo && cuerpo.status === false) {
    const detalle = Array.isArray(cuerpo.errors) ? cuerpo.errors : [];
    const base = cuerpo.message ?? 'La operación no se pudo completar';
    const error = new Error(detalle.length > 0 ? `${base}: ${detalle.join('; ')}` : base);
    error.errores = detalle;
    throw error;
  }
  return cuerpo;
}

/**
 * @param {{ request: (metodo: string, ruta: string, extra?: object) => Promise<object> }} api
 */
export function crearClienteFlujos(api) {
  if (!api || typeof api.request !== 'function') {
    throw new Error('api.request(metodo, ruta, { params, body }) es requerido');
  }
  const r = (metodo, ruta, extra) => pedir(api, metodo, ruta, extra);
  return {
    listar: (params) => r('get', '/', { params }),
    ver: (id) => r('get', `/${id}`),
    crear: (datos) => r('post', '/', { body: datos }),
    editar: (id, datos) => r('put', `/${id}`, { body: datos }),
    eliminar: (id) => r('delete', `/${id}`),
    activar: (id, activo) => r('patch', `/${id}/activo`, { body: { activo } }),
    ejecutar: (id) => r('post', `/${id}/ejecuciones`),
    dispararNodo: (id, nodoId) => r('post', `/${id}/nodos/${encodeURIComponent(nodoId)}/disparar`),
    modelosAgente: (proveedor) => r('get', `/agentes/${encodeURIComponent(proveedor)}/modelos`),
    cancelar: (ejecucionId) => r('post', `/ejecuciones/${ejecucionId}/cancelar`),
    enCurso: () => r('get', '/ejecuciones/en-curso'),
    historialGlobal: (params) => r('get', '/ejecuciones', { params }),
    historialFlujo: (id, params) => r('get', `/${id}/ejecuciones`, { params }),
    ejecucion: (id) => r('get', `/ejecuciones/${id}`),
  };
}
