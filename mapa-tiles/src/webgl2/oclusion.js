// Oclusión por chunk (PLAN_MAPA_TILES.md, T18). Interno. Se interpone entre `prepararCapa` y las ranuras: las capas
// se preparan de arriba hacia abajo y, donde una superior tiene un chunk totalmente opaco, las inferiores con la
// misma vista no lo piden (su entrada del directorio va en 0). Todo corre en cada cuadro: sin asignaciones.
import { CAPAS_MAXIMAS, CHUNK_OPACO } from '../nucleo/constantes.js';

const PALABRAS = 128;   // un bit por posición del directorio toroidal (64 x 64)

/** ¿Las celdas de la proyección son rectángulos sin desplazamiento entre filas? */
export function esProyeccionRecta(proyeccion) {
  return proyeccion.recorrido === 0 && proyeccion.B === 0;
}

export function crearOclusion() {
  const vistas = new Float64Array(CAPAS_MAXIMAS * 4);   // parallax y desplazamiento de cada grupo
  const bits = new Uint32Array(CAPAS_MAXIMAS * PALABRAS);
  let grupos = 0, base = 0, ocluye = false, ocluible = false, tope = 0;
  let ranuras = null, almacen = null;

  return {
    iniciarCuadro(residencia, almacenMapa, topeSubidas) {
      ranuras = residencia;
      almacen = almacenMapa;
      tope = topeSubidas;
      grupos = 0;
    },

    /**
     * Fija la capa de los próximos `pedir`. Solo ocluye una capa con el atlas por defecto (las banderas de opacidad
     * del mapa son las suyas), y solo se puede ocultar una capa cuyas imágenes no sobresalgan de la celda.
     */
    fijarCapa(capa, proyeccion, atlas, atlasPorDefecto) {
      let g = 0;
      while (g < grupos && !(vistas[g * 4] === capa.parallaxX && vistas[g * 4 + 1] === capa.parallaxY
        && vistas[g * 4 + 2] === capa.desplazamientoX && vistas[g * 4 + 3] === capa.desplazamientoY)) g++;
      if (g === grupos) {
        grupos++;
        vistas[g * 4] = capa.parallaxX;
        vistas[g * 4 + 1] = capa.parallaxY;
        vistas[g * 4 + 2] = capa.desplazamientoX;
        vistas[g * 4 + 3] = capa.desplazamientoY;
        bits.fill(0, g * PALABRAS, (g + 1) * PALABRAS);
      }
      base = g * PALABRAS;

      const recta = esProyeccionRecta(proyeccion);
      const cajaX = atlas.anclaX;
      const cajaY = atlas.anclaY === null ? proyeccion.altoTile - atlas.altoTile : atlas.anclaY;
      const derecha = cajaX + atlas.anchoTile, abajo = cajaY + atlas.altoTile;
      ocluye = recta && atlasPorDefecto && capa.opacidad >= 1 && capa.tinte === 0xffffff
        && cajaX <= 0 && cajaY <= 0 && derecha >= proyeccion.anchoTile && abajo >= proyeccion.altoTile;
      ocluible = recta && cajaX >= 0 && cajaY >= 0 && derecha <= proyeccion.anchoTile && abajo <= proyeccion.altoTile;
    },

    /** Misma firma y resultado que `ranuras.pedir`. */
    pedir(capa, cx, cy, indiceChunk, version) {
      const bit = ((cy & 63) << 6) | (cx & 63);
      const palabra = base + (bit >> 5), mascara = 1 << (bit & 31);
      if (ocluible && (bits[palabra] & mascara) !== 0) return ranuras.pedir(capa, cx, cy, -1, 0);
      const resultado = ranuras.pedir(capa, cx, cy, indiceChunk, version);
      // Solo oculta si lo que se va a ver en este cuadro es la versión opaca: ya residente o dentro del tope de subidas.
      if (ocluye && indiceChunk >= 0 && (almacen.banderas[indiceChunk] & CHUNK_OPACO) !== 0
        && (resultado === 0 || (resultado === 1 && ranuras.cantidadSubidas <= tope))) bits[palabra] |= mascara;
      return resultado;
    },
  };
}
