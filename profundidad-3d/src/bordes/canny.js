// Canny. Tarea T02 de PLAN_PROFUNDIDAD_3D.md.
import { ErrorProfundidad } from '../nucleo/errores.js';
import { crearMascara } from '../nucleo/mapas.js';
import { validarPlano } from '../nucleo/imagen.js';
import { suavizar, gradiente } from './filtros.js';

const TAN_22_5 = Math.SQRT2 - 1;
// Magnitudes que difieren menos que esto se consideran iguales: el redondeo en coma flotante no debe decidir
// los empates de la supresión (cambiaría el resultado al sumar una constante a la imagen).
const EMPATE = 1e-3;
const CONTORNO = 2;

/**
 * Canny: gaussiana, Sobel, supresión de no máximos por sector de 45° e histéresis con 8 vecinos.
 * Los 2 px del contorno nunca son borde. `magnitud` es la del gradiente completo, sin suprimir.
 * @param {import('../nucleo/mapas.js').ImagenGris} gris
 * @param {{sigma?:number, umbralBajo?:number, umbralAlto?:number}} [opciones]
 * @returns {{bordes:import('../nucleo/mapas.js').Mascara, magnitud:import('../nucleo/mapas.js').Mapa}}
 * @throws {ErrorProfundidad} IMAGEN_INVALIDA u OPCION_INVALIDA
 */
export function detectarBordes(gris, { sigma = 1, umbralBajo = 40, umbralAlto = 100 } = {}) {
  validarPlano(gris, 'gris', [Uint8Array]); // suavizar admite además Mapa; acá solo ImagenGris
  if (!Number.isFinite(umbralBajo) || !Number.isFinite(umbralAlto) || umbralBajo < 0 || umbralBajo > umbralAlto) {
    throw new ErrorProfundidad('OPCION_INVALIDA', 'se requiere 0 <= umbralBajo <= umbralAlto', { clave: 'umbralBajo' });
  }
  const { gx, gy, magnitud } = gradiente(suavizar(gris, sigma));
  const { ancho, alto } = magnitud;
  const dx = gx.datos;
  const dy = gy.datos;
  const m = magnitud.datos;
  const bordes = crearMascara(ancho, alto);
  const salida = bordes.datos;

  // 0 = descartado, 1 = débil. Los fuertes van directo a la salida y a la pila.
  const debil = new Uint8Array(ancho * alto);
  const pila = new Int32Array(ancho * alto);
  let tope = 0;

  for (let y = CONTORNO; y < alto - CONTORNO; y++) {
    for (let x = CONTORNO; x < ancho - CONTORNO; x++) {
      const p = y * ancho + x;
      const v = m[p];
      if (v < umbralBajo || v <= EMPATE) continue;
      const h = dx[p];
      const u = dy[p];
      const ah = Math.abs(h);
      const au = Math.abs(u);
      let paso; // desplazamiento hacia el vecino "anterior" sobre la dirección del gradiente
      if (au <= TAN_22_5 * ah) {
        paso = -1;
      } else if (ah <= TAN_22_5 * au) {
        paso = -ancho;
      } else {
        const lado = h * u > 0 ? -1 : 1;
        paso = lado - ancho;
        // En un escalón a 45° las dos diagonales centrales empatan y no se comparan entre sí:
        // sin este desempate la línea quedaría de 2 px.
        if (Math.abs(v - m[p + lado]) <= EMPATE) continue;
      }
      if (!(v > m[p + paso] + EMPATE && v >= m[p - paso] - EMPATE)) continue;
      if (v >= umbralAlto) {
        salida[p] = 1;
        pila[tope++] = p;
      } else {
        debil[p] = 1;
      }
    }
  }

  // Histéresis. Los candidatos están lejos del contorno, así que los 8 vecinos siempre existen.
  const vecinos = Int32Array.of(-ancho - 1, -ancho, -ancho + 1, -1, 1, ancho - 1, ancho, ancho + 1);
  while (tope > 0) {
    const p = pila[--tope];
    for (let k = 0; k < 8; k++) {
      const q = p + vecinos[k];
      if (debil[q] === 1) {
        debil[q] = 0;
        salida[q] = 1;
        pila[tope++] = q;
      }
    }
  }
  return { bordes, magnitud };
}

/**
 * umbralAlto deja `fraccion` de los píxeles (como máximo, si hay empates) por encima; umbralBajo = 0,4·umbralAlto.
 * Los NaN no cuentan.
 * @param {import('../nucleo/mapas.js').Mapa} magnitud
 * @param {{fraccion?:number}} [opciones] fraccion en (0, 1)
 * @returns {{umbralBajo:number, umbralAlto:number}}
 * @throws {ErrorProfundidad} IMAGEN_INVALIDA u OPCION_INVALIDA
 */
export function umbralesAutomaticos(magnitud, { fraccion = 0.1 } = {}) {
  validarPlano(magnitud, 'magnitud', [Float32Array]);
  if (!Number.isFinite(fraccion) || fraccion <= 0 || fraccion >= 1) {
    throw new ErrorProfundidad('OPCION_INVALIDA', 'fraccion debe estar entre 0 y 1, sin incluirlos', { clave: 'fraccion' });
  }
  const orden = Float32Array.from(magnitud.datos).sort(); // los NaN quedan al final
  let n = orden.length;
  while (n > 0 && Number.isNaN(orden[n - 1])) n--;
  if (n === 0) throw new ErrorProfundidad('IMAGEN_INVALIDA', 'magnitud: no hay valores válidos');
  const umbralAlto = orden[n - 1 - Math.floor(fraccion * n)];
  return { umbralBajo: 0.4 * umbralAlto, umbralAlto };
}
