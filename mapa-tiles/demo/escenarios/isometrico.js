// Isométrico en rombo: edificios altos en una capa ordenada y personajes que pasan por delante y por detrás.
// Contrato de un escenario: PLAN_MAPA_TILES.md, sección 5.12. Tarea T24.
// También exporta la escena con edificios (la usa escalonado.js) y el seguimiento del puntero (y hexagonal.js).
import { isometrica } from '@greenborn/mapa-tiles/proyecciones';
import { crearLoteSprites, pasadaSprites } from '@greenborn/mapa-tiles/sprites';
import { crearBase } from '../comun/base.js';
import { arteIsometrico, artePersonaje, marcoPersonaje, DIRECCION, TILES_ISOMETRICOS as T } from '../comun/arte.js';

const SUELO = 0, OBJETOS = 1, RESALTE = 2;
const CAMINANTES = 14;
const PASOS_POR_SEGUNDO = 1.4;
const ESCALA_PERSONAJE = 1.25;

/**
 * Llama a `alCambiar(punto, origen)` con el resultado de `tileBajo` cuando cambia el tile señalado:
 * `origen` es 'puntero' (el mouse pasa o la cámara se mueve debajo de él), 'clic' o 'toque'.
 * @returns {{actualizar:()=>void, destruir:()=>void}} `actualizar` se llama una vez por cuadro
 */
export function seguirPuntero({ contenedor, lienzo }, base, alCambiar) {
  let tipo = 'mouse', sobre = false, px = 0, py = 0, camaraVista = base.camara.version;
  const anotarTipo = e => { tipo = e.pointerType; };
  const mover = e => {
    anotarTipo(e);
    // Sobre la barra o el panel no se señala el mapa; el dedo que arrastra tampoco.
    sobre = e.pointerType === 'mouse' && e.target.closest('[data-cj-ignorar]') === null;
    if (!sobre) return;
    const caja = lienzo.getBoundingClientRect();
    px = e.clientX - caja.left;
    py = e.clientY - caja.top;
    alCambiar(base.tileBajo(px, py), 'puntero');
  };
  const salir = () => { sobre = false; };
  contenedor.addEventListener('pointerdown', anotarTipo, true);
  contenedor.addEventListener('pointermove', mover, true);
  contenedor.addEventListener('pointerleave', salir);
  base.alTocar(punto => alCambiar(punto, tipo === 'mouse' ? 'clic' : 'toque'));
  return {
    actualizar() {
      if (base.camara.version === camaraVista) return;
      camaraVista = base.camara.version;
      if (sobre) alCambiar(base.tileBajo(px, py), 'puntero');
    },
    destruir() {
      contenedor.removeEventListener('pointerdown', anotarTipo, true);
      contenedor.removeEventListener('pointermove', mover, true);
      contenedor.removeEventListener('pointerleave', salir);
    },
  };
}

/** Caja en px de mundo de un mapa finito de `ancho` x `alto` tiles, con `margenArriba` para lo que sobresale. */
export function cajaDelMapa(proyeccion, ancho, alto, margenArriba) {
  const salida = new Float64Array(2);
  const caja = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (let ty = 0; ty < alto; ty++) {
    for (let tx = 0; tx < ancho; tx++) {
      proyeccion.tileAMundo(tx, ty, salida);
      caja.x0 = Math.min(caja.x0, salida[0]);
      caja.y0 = Math.min(caja.y0, salida[1]);
      caja.x1 = Math.max(caja.x1, salida[0] + proyeccion.anchoTile);
      caja.y1 = Math.max(caja.y1, salida[1] + proyeccion.altoTile);
    }
  }
  caja.y0 -= margenArriba;
  return caja;
}

/** Azar con semilla fija: el mismo recorrido en cada carga. Devuelve enteros de 0 a n - 1. */
function crearAzar(semilla) {
  let estado = semilla;
  return n => {
    estado = (Math.imul(estado, 1664525) + 1013904223) >>> 0;
    return (estado >>> 16) % n;
  };
}

function cargarMapa(mapa, ancho, alto) {
  const tipos = [T.casa, T.edificio, T.torre, T.arbol];
  const azar = crearAzar(7);
  for (let ty = 0; ty < alto; ty++) {
    for (let tx = 0; tx < ancho; tx++) {
      let suelo = tx % 3 === 0 || ty % 3 === 0 ? T.piedra : T.pasto;
      if (suelo === T.pasto && tx % 9 >= 7 && ty % 9 >= 7) suelo = T.agua;
      if (tx % 9 === 5 && ty % 9 === 5) suelo = T.tierra;
      mapa.fijarCelda(SUELO, tx, ty, suelo);
      if (tx % 3 === 1 && ty % 3 === 1) mapa.fijarCelda(OBJETOS, tx, ty, tipos[azar(tipos.length)]);
    }
  }
}

/** Personajes que caminan entre tiles que comparten un lado, sin entrar en edificios ni en el agua. */
function crearCaminantes({ mapa, atlas, lote, ancho, alto }) {
  const proyeccion = mapa.proyeccion;
  const vecinos = new Int32Array(16), candidatos = new Int32Array(8), a = new Float64Array(2), b = new Float64Array(2);
  const azar = crearAzar(23);
  const libre = (tx, ty) => tx >= 0 && ty >= 0 && tx < ancho && ty < alto
    && mapa.obtenerCelda(OBJETOS, tx, ty) === 0 && mapa.obtenerCelda(SUELO, tx, ty) !== T.agua;

  function elegirDestino(c) {
    const n = proyeccion.vecinos(c.tx, c.ty, vecinos);
    // Con 8 vecinos (rombo), los que comparten un lado son los impares: NE, SE, SO, NO.
    const primero = n === 8 ? 1 : 0, salto = n === 8 ? 2 : 1;
    let cantidad = 0;
    for (let k = primero; k < n; k += salto) {
      const tx = vecinos[2 * k], ty = vecinos[2 * k + 1];
      if (libre(tx, ty) && !(tx === c.anteriorX && ty === c.anteriorY)) candidatos[cantidad++] = k;
    }
    c.anteriorX = c.tx;
    c.anteriorY = c.ty;
    if (cantidad === 0) {
      // Sin salida: se vuelve por donde vino (o se queda, si está encerrado).
      for (let k = primero; k < n; k += salto) if (libre(vecinos[2 * k], vecinos[2 * k + 1])) candidatos[cantidad++] = k;
    }
    if (cantidad === 0) {
      c.haciaX = c.tx;
      c.haciaY = c.ty;
      return;
    }
    const k = candidatos[azar(cantidad)];
    c.haciaX = vecinos[2 * k];
    c.haciaY = vecinos[2 * k + 1];
  }

  function ubicar(c, cuadro) {
    proyeccion.centroTile(c.tx, c.ty, a);
    proyeccion.centroTile(c.haciaX, c.haciaY, b);
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const direccion = dy > 0 ? (dx > 0 ? DIRECCION.abajo : DIRECCION.izquierda) : (dx > 0 ? DIRECCION.derecha : DIRECCION.arriba);
    lote.x[c.id] = a[0] + dx * c.avance;
    lote.y[c.id] = a[1] + dy * c.avance;
    lote.claveY[c.id] = lote.y[c.id];
    lote.marco[c.id] = atlas.marcoDeSprite(marcoPersonaje(direccion, cuadro, c.color));
  }

  const caminantes = [];
  while (caminantes.length < CAMINANTES) {
    const tx = azar(ancho), ty = azar(alto);
    if (!libre(tx, ty)) continue;
    const c = { id: lote.agregar(atlas.marcoDeSprite(0), 0, 0), color: caminantes.length % 3, tx, ty, haciaX: tx, haciaY: ty, anteriorX: tx, anteriorY: ty, avance: 0 };
    lote.escala[c.id] = ESCALA_PERSONAJE;
    elegirDestino(c);
    ubicar(c, 0);
    caminantes.push(c);
  }

  let tiempo = 0;
  return function actualizar(dt) {
    if (!(dt > 0)) return;
    tiempo += dt;
    const cuadro = (tiempo * 8 | 0) & 3;
    for (let i = 0; i < caminantes.length; i++) {
      const c = caminantes[i];
      c.avance += dt * PASOS_POR_SEGUNDO;
      if (c.avance >= 1) {
        c.avance = Math.min(c.avance - 1, 1);
        c.tx = c.haciaX;
        c.ty = c.haciaY;
        elegirDestino(c);
      }
      ubicar(c, cuadro);
    }
    lote.version++;
  };
}

/**
 * Escena de edificios y caminantes sobre una proyección de rombos (isométrica o escalonada) de `ancho` x `alto` tiles.
 * @returns {Promise<Object>} escenario de la sección 5.12
 */
export async function crearEscenaEdificios(contexto, { proyeccion, ancho, alto }) {
  const { fuente, animaciones } = arteIsometrico();
  const lote = crearLoteSprites({ capacidad: CAMINANTES });
  const limites = cajaDelMapa(proyeccion, ancho, alto, 96);
  const base = await crearBase(contexto, {
    proyeccion,
    atlas: { fuentes: [fuente], sprites: [artePersonaje()], animaciones },
    capas: [{ nombre: 'suelo' }, { nombre: 'objetos', ordenada: true }, { nombre: 'resalte' }],
    limites: { x: 0, y: 0, ancho, alto },
    camara: { x: (limites.x0 + limites.x1) / 2, y: (limites.y0 + limites.y1) / 2, zoom: 1.25, zoomMinimo: 0.5, zoomMaximo: 5, limites },
    lote,
    velocidadTeclas: 360,
    crearPasadas: ({ mapa, atlas }) => {
      cargarMapa(mapa, ancho, alto);
      return [pasadaSprites({ lote, atlas, orden: mapa.capas[OBJETOS].orden, capaOrdenada: mapa.capas[OBJETOS] })];
    },
  });
  const { mapa } = base;
  const informar = contexto.opciones.informe();
  if (base.tipoRender === 'canvas2d') {
    // El respaldo no dibuja la pasada de sprites: los edificios se muestran como una capa normal.
    mapa.capas[OBJETOS].ordenada = false;
    mapa.version++;
    contexto.opciones.informe()('El respaldo Canvas2D no dibuja sprites: los personajes solo se ven con WebGL2.');
  }
  const caminar = crearCaminantes({ mapa, atlas: base.atlas, lote, ancho, alto });
  informar('Señalar o tocar un tile para resaltarlo.');

  let marcadoX = 0, marcadoY = 0;
  const puntero = seguirPuntero(contexto, base, ({ tx, ty }) => {
    mapa.fijarCelda(RESALTE, marcadoX, marcadoY, 0);
    const dentro = tx >= 0 && ty >= 0 && tx < ancho && ty < alto;
    if (dentro) {
      mapa.fijarCelda(RESALTE, tx, ty, T.resalte);
      marcadoX = tx;
      marcadoY = ty;
    }
    informar(dentro ? `Tile (${tx}, ${ty})` : `Tile (${tx}, ${ty}): fuera del mapa`);
  });

  return {
    ...base,
    actualizar(dt) {
      base.actualizar(dt);
      caminar(dt);
      puntero.actualizar();
    },
    destruir() {
      puntero.destruir();
      base.destruir();
    },
  };
}

export function iniciar(contexto) {
  return crearEscenaEdificios(contexto, { proyeccion: isometrica({ anchoTile: 64, altoTile: 32 }), ancho: 22, alto: 22 });
}
