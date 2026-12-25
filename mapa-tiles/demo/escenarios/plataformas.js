// Plataformas: parallax, pendientes, plataformas de un sentido y un personaje con las colisiones de la librería.
// Contrato de un escenario: PLAN_MAPA_TILES.md, sección 5.12.
import { VOLTEO_H, empaquetarCelda } from '@greenborn/mapa-tiles';
import { FORMA, crearColisionador, crearFormas, crearResultado } from '@greenborn/mapa-tiles/colisiones';
import { ortogonal } from '@greenborn/mapa-tiles/proyecciones';
import { crearLoteSprites, pasadaSprites } from '@greenborn/mapa-tiles/sprites';
import { pasadaImagen } from '@greenborn/mapa-tiles/webgl2';
import {
  arteOrtogonal, artePersonaje, fondosPlataformas, marcoPersonaje, DIRECCION, PENDIENTES, TILES,
} from '../comun/arte.js';
import { crearBase } from '../comun/base.js';

const PX = 16;
const ANCHO = 130, ALTO = 40;
/** Fila de la superficie del suelo. */
const SUELO = 32;

// Caja del personaje y movimiento, en px y segundos.
const CAJA_ANCHO = 10, CAJA_ALTO = 20;
const VELOCIDAD = 110, GRAVEDAD = 900, SALTO = 320, CAIDA_MAXIMA = 420;
const TIEMPO_BAJADA = 0.25;
// Opciones de `moverCaja`.
const IGNORAR_UN_SENTIDO = 1, EN_SUELO = 2;
const INICIO_X = 3 * PX, INICIO_Y = SUELO * PX - CAJA_ALTO;

function generar(mapa) {
  const decorado = mapa.capa('decorado').indice, terreno = mapa.capa('terreno').indice, agua = mapa.capa('agua').indice;
  const poner = (capa, x, y, celda) => mapa.fijarCelda(capa, x, y, celda);
  /** Columna maciza desde la fila `fila` (con pasto arriba) hasta el suelo. */
  const columna = (x, fila) => {
    poner(terreno, x, fila, TILES.pasto);
    if (fila < SUELO) mapa.rellenar(terreno, x, fila + 1, 1, SUELO - fila, TILES.tierra);
  };
  const pendiente = (x, fila, celda) => {
    poner(terreno, x, fila, celda);
    mapa.rellenar(terreno, x, fila + 1, 1, SUELO - fila - 1, TILES.tierra);
  };
  const tabla = (x, fila, largo) => mapa.rellenar(terreno, x, fila, largo, 1, TILES.unSentido);

  mapa.rellenar(terreno, 0, SUELO, ANCHO, 1, TILES.pasto);
  mapa.rellenar(terreno, 0, SUELO + 1, ANCHO, ALTO - SUELO - 1, TILES.tierra);
  for (const x of [0, ANCHO - 1]) mapa.rellenar(terreno, x, SUELO - 9, 1, 9, TILES.bloque);

  tabla(5, SUELO - 3, 5);
  tabla(8, SUELO - 6, 5);

  // Loma de 45 grados.
  for (let k = 0; k < 4; k++) pendiente(14 + k, SUELO - 1 - k, TILES.subida45);
  for (let x = 18; x < 24; x++) columna(x, SUELO - 4);
  for (let k = 0; k < 4; k++) pendiente(24 + k, SUELO - 4 + k, TILES.bajada45);

  // Loma suave; la bajada usa los mismos tiles volteados.
  for (let k = 0; k < 4; k++) {
    pendiente(34 + k * 2, SUELO - 1 - k, TILES.subidaBaja);
    pendiente(35 + k * 2, SUELO - 1 - k, TILES.subidaAlta);
    pendiente(48 + k * 2, SUELO - 4 + k, empaquetarCelda(TILES.subidaAlta, VOLTEO_H));
    pendiente(49 + k * 2, SUELO - 4 + k, empaquetarCelda(TILES.subidaBaja, VOLTEO_H));
  }
  for (let x = 42; x < 48; x++) columna(x, SUELO - 4);

  // Torre de plataformas de un sentido.
  tabla(58, SUELO - 3, 7);
  tabla(64, SUELO - 6, 7);
  tabla(58, SUELO - 9, 7);
  tabla(66, SUELO - 12, 9);

  // Pozo con agua.
  mapa.rellenar(terreno, 80, SUELO, 7, 2, 0);
  mapa.rellenar(agua, 80, SUELO, 7, 2, TILES.agua);

  // Rampa con corte a pique y una tabla para volver a subir.
  for (let k = 0; k < 4; k++) pendiente(92 + k, SUELO - 1 - k, TILES.subida45);
  for (let x = 96; x < 103; x++) columna(x, SUELO - 4);
  tabla(103, SUELO - 2, 3);

  // Escalones.
  for (let x = 111; x < 113; x++) columna(x, SUELO - 1);
  for (let x = 113; x < 115; x++) columna(x, SUELO - 2);
  for (let x = 115; x < 118; x++) columna(x, SUELO - 3);
  mapa.rellenar(terreno, 121, SUELO - 3, 5, 1, TILES.ladrillo);

  const adorno = (x, fila, celda) => poner(decorado, x, fila, celda);
  adorno(2, SUELO - 1, TILES.cartel);
  for (const x of [11, 31, 77, 89, 108, 127]) adorno(x, SUELO - 1, TILES.antorcha);
  for (const x of [4, 29, 56, 75, 90, 120]) adorno(x, SUELO - 1, TILES.arbusto);
  for (const x of [7, 12, 32, 72, 109, 123]) adorno(x, SUELO - 1, TILES.flor);
  adorno(20, SUELO - 5, TILES.flor);
  adorno(45, SUELO - 5, TILES.arbusto);
}

function crearFormasDelNivel() {
  const formas = crearFormas();
  for (const id of [TILES.pasto, TILES.tierra, TILES.ladrillo, TILES.bloque]) formas.fijar(id, FORMA.SOLIDA);
  formas.fijar(TILES.unSentido, FORMA.UN_SENTIDO);
  for (const [id, [izquierda, derecha]] of Object.entries(PENDIENTES)) {
    formas.fijar(Number(id), FORMA.PENDIENTE, izquierda, derecha);
  }
  return formas;
}

export async function iniciar(contexto) {
  const { controles, pantalla, opciones } = contexto;
  const { fuente, animaciones } = arteOrtogonal();
  const { cielo, montanas, bosque } = fondosPlataformas();
  const lote = crearLoteSprites({ capacidad: 1 });

  const base = await crearBase(contexto, {
    proyeccion: ortogonal({ anchoTile: PX, altoTile: PX }),
    atlas: { fuentes: [fuente], sprites: [artePersonaje()], animaciones },
    capas: [
      { nombre: 'decorado', orden: 3 },
      { nombre: 'terreno', orden: 4 },
      { nombre: 'agua', orden: 6, opacidad: 0.7 },
    ],
    limites: { x: 0, y: 0, ancho: ANCHO, alto: ALTO },
    camara: {
      x: INICIO_X, y: INICIO_Y, zoom: 3, zoomMinimo: 0.5, zoomMaximo: 8,
      limites: { x0: 0, y0: 0, x1: ANCHO * PX, y1: ALTO * PX }, pixelPerfecto: true,
    },
    lote,
    arrastre: false,
    // Color del borde superior del cielo: por encima de su imagen continúa sin costura.
    fondo: 0x5d8fd0,
    crearPasadas: ({ mapa, atlas }) => {
      generar(mapa);
      return [
        pasadaImagen({ imagen: cielo, orden: 0, y: SUELO * PX - cielo.height, parallaxX: 0, repetirX: true }),
        pasadaImagen({ imagen: montanas, orden: 1, y: SUELO * PX - montanas.height + 8, parallaxX: 0.2, repetirX: true, filtro: 'cercano' }),
        pasadaImagen({ imagen: bosque, orden: 2, y: SUELO * PX - bosque.height + 16, parallaxX: 0.5, repetirX: true, filtro: 'cercano' }),
        pasadaSprites({ lote, atlas, orden: 5 }),
      ];
    },
  });
  const { mapa, camara, atlas } = base;
  const colisionador = crearColisionador({ mapa, capas: [mapa.capa('terreno').indice], formas: crearFormasDelNivel() });
  const resultado = crearResultado();

  let x = INICIO_X, y = INICIO_Y, vy = 0;
  let enSuelo = true, enPendiente = false, bajando = 0, recorrido = 0, direccion = DIRECCION.derecha;
  const sprite = lote.agregar(atlas.marcoDeSprite(marcoPersonaje(direccion, 0)), x + CAJA_ANCHO / 2, y + CAJA_ALTO);

  /** Acerca lo suficiente para ver unos 14 tiles en el lado corto, sin mostrar fuera del nivel. */
  function encuadrar() {
    const { ancho, alto } = pantalla.medidas;
    camara.zoom = Math.max(alto / (ALTO * PX), Math.min(ancho, alto) / (14 * PX));
    camara.irA(x + CAJA_ANCHO / 2, y);
    camara.actualizar(0);
    base.ensuciar();
  }
  encuadrar();
  const bajaPantalla = pantalla.on('cambio', encuadrar);

  opciones.agregar({
    tipo: 'boton', etiqueta: 'Volver al inicio',
    alCambiar: () => {
      x = INICIO_X;
      y = INICIO_Y;
      vy = 0;
    },
  });
  const informar = opciones.informe();
  const ayuda = opciones.informe();
  ayuda('Las tablas se atraviesan desde abajo. Para bajar: abajo + saltar.');

  function mover(dt) {
    const eje = controles.vector('mover');
    if (bajando > 0) bajando -= dt;
    if (controles.presionado('saltar') && enSuelo) {
      if (eje.y > 0.5) {
        bajando = TIEMPO_BAJADA;
      } else {
        vy = -SALTO;
      }
      enSuelo = false;
    }
    vy = Math.min(CAIDA_MAXIMA, vy + GRAVEDAD * dt);
    const banderas = (bajando > 0 ? IGNORAR_UN_SENTIDO : 0) | (enSuelo ? EN_SUELO : 0);
    colisionador.moverCaja(x, y, CAJA_ANCHO, CAJA_ALTO, eje.x * VELOCIDAD * dt, vy * dt, resultado, banderas);
    const avance = Math.abs(resultado.x - x);
    x = resultado.x;
    y = resultado.y;
    enSuelo = resultado.enSuelo;
    enPendiente = resultado.enPendiente;
    if (enSuelo || resultado.choqueY !== 0) vy = 0;

    if (eje.x < -0.1) direccion = DIRECCION.izquierda;
    else if (eje.x > 0.1) direccion = DIRECCION.derecha;
    recorrido = avance > 0 ? recorrido + avance : 0;
  }

  /** Solo sube la versión del lote si el sprite cambió: así no se redibuja sin necesidad. */
  function actualizarSprite() {
    const cuadro = enSuelo ? (recorrido / 8) & 3 : 1;
    const marco = atlas.marcoDeSprite(marcoPersonaje(direccion, cuadro));
    const px = Math.fround(x + CAJA_ANCHO / 2), py = Math.fround(y + CAJA_ALTO);
    if (lote.marco[sprite] === marco && lote.x[sprite] === px && lote.y[sprite] === py) return;
    lote.marco[sprite] = marco;
    lote.x[sprite] = px;
    lote.y[sprite] = py;
    lote.version++;
  }

  return {
    actualizar(dt) {
      if (dt > 0) {
        mover(dt);
        actualizarSprite();
        camara.seguir(x + CAJA_ANCHO / 2, y, dt, 8, 24, 32);
        informar(enSuelo ? (enPendiente ? 'En una pendiente' : 'En el suelo') : 'En el aire');
      }
      base.actualizar(dt);
    },
    dibujar: base.dibujar,
    hayCambios: base.hayCambios,
    metricas: base.metricas,
    destruir() {
      bajaPantalla();
      lote.vaciar();
      base.destruir();
    },
  };
}
