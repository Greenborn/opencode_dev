/** Mismos anchos que usa por defecto el backend. */
export const ANCHOS_PANTALLA = Object.freeze([360, 480, 768, 1024, 1366, 1600, 1920, 2560])

// Por encima de 2 la diferencia no se percibe y el archivo crece mucho.
const DENSIDAD_MAXIMA = 2

/** Píxeles reales que necesita una imagen según la pantalla y el lugar que ocupa en ella. */
export function pixelesNecesarios({ pantalla, densidad, fraccion, anchoMaximo }) {
  const css = Math.min(pantalla * fraccion, anchoMaximo ?? Infinity)
  return Math.ceil(css * Math.min(Math.max(densidad, 1), DENSIDAD_MAXIMA))
}

/** Menor ancho que cubre lo necesario o, si ninguno alcanza, el mayor. */
export function elegirAncho(anchos, necesario) {
  return anchos.find((ancho) => ancho >= necesario) ?? anchos[anchos.length - 1]
}

/** URL de la miniatura de una imagen guardada. */
export function urlMiniatura({ base, id, ancho }) {
  return `${base.replace(/\/+$/, '')}/${encodeURIComponent(id)}/miniatura?ancho=${ancho}`
}
