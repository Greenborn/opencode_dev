/**
 * Adaptador `{ cargar, guardar }` sobre localStorage, para proyectos sin backend de preferencias.
 * Es por navegador: `prefijo` permite separar, por ejemplo, un usuario de otro.
 */
export function crearAdaptadorLocalStorage({ prefijo = 'gdc:', almacen } = {}) {
  const storage = () => almacen ?? globalThis.localStorage
  return {
    async cargar(clave) {
      try {
        return JSON.parse(storage().getItem(prefijo + clave))
      } catch {
        return null
      }
    },
    async guardar(clave, valor) {
      storage().setItem(prefijo + clave, JSON.stringify(valor))
    },
  }
}
