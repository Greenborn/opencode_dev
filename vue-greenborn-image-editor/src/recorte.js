/**
 * Geometría del recorte, sin DOM. Todo en píxeles de la imagen original.
 * `relacion` es ancho/alto, o `null` para proporción libre.
 */
const limitar = (valor, minimo, maximo) => Math.min(maximo, Math.max(minimo, valor))

/** Medidas que entran en `maxAncho` x `maxAlto` respetando mínimo y relación. */
function medidas(ancho, alto, maxAncho, maxAlto, relacion, minimo) {
  if (relacion === null) {
    return {
      ancho: limitar(ancho, Math.min(minimo, maxAncho), maxAncho),
      alto: limitar(alto, Math.min(minimo, maxAlto), maxAlto),
    }
  }
  const maximo = Math.min(maxAncho, maxAlto * relacion)
  const piso = Math.min(maximo, Math.max(minimo, minimo * relacion))
  const w = limitar(ancho, piso, maximo)
  return { ancho: w, alto: w / relacion }
}

/** El mayor recorte centrado posible. */
export function recorteInicial(anchoImagen, altoImagen, relacion) {
  const { ancho, alto } = medidas(anchoImagen, altoImagen, anchoImagen, altoImagen, relacion, 1)
  return { x: (anchoImagen - ancho) / 2, y: (altoImagen - alto) / 2, ancho, alto }
}

export function mover(r, dx, dy, anchoImagen, altoImagen) {
  return { ...r, x: limitar(r.x + dx, 0, anchoImagen - r.ancho), y: limitar(r.y + dy, 0, altoImagen - r.alto) }
}

/**
 * Arrastra una esquina (`no`, `ne`, `so`, `se`); la opuesta queda fija. Con
 * relación fija manda el eje que más se movió.
 */
export function redimensionar(r, esquina, dx, dy, anchoImagen, altoImagen, relacion, minimo) {
  const oeste = esquina.endsWith('o')
  const norte = esquina.startsWith('n')
  const fijoX = oeste ? r.x + r.ancho : r.x
  const fijoY = norte ? r.y + r.alto : r.y
  const porX = oeste ? -dx : dx
  const porY = norte ? -dy : dy
  let ancho = r.ancho + porX
  let alto = r.alto + porY
  if (relacion !== null) {
    if (Math.abs(porY * relacion) > Math.abs(porX)) ancho = alto * relacion
    alto = ancho / relacion
  }
  const final = medidas(ancho, alto, oeste ? fijoX : anchoImagen - fijoX, norte ? fijoY : altoImagen - fijoY, relacion, minimo)
  return { x: oeste ? fijoX - final.ancho : fijoX, y: norte ? fijoY - final.alto : fijoY, ...final }
}

/** Agranda o achica desde el centro, sin salirse de la imagen. */
export function escalar(r, factor, anchoImagen, altoImagen, relacion, minimo) {
  const { ancho, alto } = medidas(r.ancho * factor, r.alto * factor, anchoImagen, altoImagen, relacion, minimo)
  const centrado = { x: r.x + (r.ancho - ancho) / 2, y: r.y + (r.alto - alto) / 2, ancho, alto }
  return mover(centrado, 0, 0, anchoImagen, altoImagen)
}

/** Lleva un recorte recibido de afuera a uno válido para la imagen y la relación. */
export function ajustar(r, anchoImagen, altoImagen, relacion, minimo) {
  const { ancho, alto } = medidas(r.ancho, r.alto, anchoImagen, altoImagen, relacion, minimo)
  return mover({ x: r.x, y: r.y, ancho, alto }, 0, 0, anchoImagen, altoImagen)
}

/** Enteros dentro de la imagen: es lo que se envía al servidor. */
export function aPixeles(r, anchoImagen, altoImagen) {
  const ancho = limitar(Math.round(r.ancho), 1, anchoImagen)
  const alto = limitar(Math.round(r.alto), 1, altoImagen)
  return {
    x: limitar(Math.round(r.x), 0, anchoImagen - ancho),
    y: limitar(Math.round(r.y), 0, altoImagen - alto),
    ancho,
    alto,
  }
}
