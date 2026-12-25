import RecorteImagen from './RecorteImagen.vue'

/** Paso previo a la subida: ofrece recortar. Se envía el original y recorta el servidor. */
export function crearPrepararImagen({ mostrar_modal }) {
  return (archivo, { relacion = null } = {}) => new Promise((resolver) => {
    mostrar_modal(RecorteImagen, 'Imagen', { archivo, relacion, resolver }, { size: 'md' })
  })
}
