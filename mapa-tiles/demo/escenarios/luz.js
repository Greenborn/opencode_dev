// Luz y niebla de guerra: visión del personaje, zonas exploradas y antorchas, en modo suave o por tile.
// La luz de cada tile visible es el máximo entre la propia del personaje y la de las antorchas: lo iluminado
// por una antorcha que el personaje no ve no se muestra.
import { calcularVision, crearCampoLuz, pasadaLuz } from '@greenborn/mapa-tiles/luz';
import { ortogonal } from '@greenborn/mapa-tiles/proyecciones';
import { crearLoteSprites, pasadaSprites } from '@greenborn/mapa-tiles/sprites';
import { arteOrtogonal, artePersonaje, DIRECCION, marcoPersonaje, TILES } from '../comun/arte.js';
import { crearBase } from '../comun/base.js';

const ANCHO = 64, ALTO = 48, LADO = 16;
const SUELO = 0, MUROS = 1, DECORACION = 2;
const SALA_X = 12, SALA_Y = 10;
const RADIO_ANTORCHA = 6, INTENSIDAD_ANTORCHA = 230;
const RADIO_LUZ_PROPIA = 7;
const VELOCIDAD = 80;   // px de mundo por segundo

function azar(x, y, semilla) {
  let h = Math.imul(x + 374761393, 668265263) ^ Math.imul(y + 1274126177, 461845907) ^ Math.imul(semilla + 1, 1103515245);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Salas en grilla, con puertas, tabiques abiertos al azar, pilares y antorchas. */
function construir(mapa) {
  mapa.rellenar(SUELO, 0, 0, ANCHO, ALTO, TILES.adoquin);
  for (let y = 0; y < ALTO; y++) {
    for (let x = 0; x < ANCHO; x++) {
      const borde = x === 0 || y === 0 || x === ANCHO - 1 || y === ALTO - 1;
      const enX = x % SALA_X === 0, enY = y % SALA_Y === 0;
      const sx = Math.floor(x / SALA_X), sy = Math.floor(y / SALA_Y);
      let muro = borde;
      if (!muro && (enX || enY)) {
        const puerta = enX ? Math.abs(y % SALA_Y - SALA_Y / 2) <= 1 : Math.abs(x % SALA_X - SALA_X / 2) <= 1;
        const abierto = azar(sx, sy, enX ? 3 : 4) < 0.15 && !(enX && enY);
        muro = !puerta && !abierto;
      }
      if (!muro && x % SALA_X === 8 && y % SALA_Y === 3 && azar(sx, sy, 5) < 0.6) muro = true;
      if (muro) mapa.fijarCelda(MUROS, x, y, TILES.ladrillo);
      else if (x % SALA_X === 2 && y % SALA_Y === 2 && azar(sx, sy, 7) < 0.4) mapa.fijarCelda(DECORACION, x, y, TILES.antorcha);
    }
  }
}

/** Alterna entre las dos pasadas de luz: comparten el campo, así que al cambiar se vuelve a subir entero. */
function pasadaConmutable(campo, idForma) {
  const pasadas = {
    suave: pasadaLuz({ campo, orden: 10, modo: 'suave' }),
    tile: pasadaLuz({ campo, orden: 10, modo: 'tile', idForma }),
  };
  let activa = pasadas.suave;
  return {
    orden: 10,
    iniciar(motor) {
      pasadas.suave.iniciar(motor);
      pasadas.tile.iniciar(motor);
    },
    dibujar(cuadro) { activa.dibujar(cuadro); },
    perder() {
      pasadas.suave.perder();
      pasadas.tile.perder();
    },
    destruir() {
      pasadas.suave.destruir();
      pasadas.tile.destruir();
    },
    fijarModo(modo) {
      if (pasadas[modo] === undefined) throw new Error(`modo de luz desconocido (${modo})`);
      activa = pasadas[modo];
      campo.filaDesde = 0;
      campo.filaHasta = campo.lado;
    },
  };
}

export async function iniciar(contexto) {
  const { controles, opciones } = contexto;
  const arte = arteOrtogonal();
  const personaje = artePersonaje();
  // Tile blanco con la forma de la celda, para el modo 'tile'.
  const blanco = document.createElement('canvas');
  blanco.width = blanco.height = LADO;
  const pincel = blanco.getContext('2d');
  pincel.fillStyle = '#ffffff';
  pincel.fillRect(0, 0, LADO, LADO);
  const idForma = arte.fuente.cantidad + 1;

  const campo = crearCampoLuz({ lado: 256, ambiente: 0 });
  campo.centrar(ANCHO / 2, ALTO / 2);   // el mapa entero entra en la ventana
  const luz = pasadaConmutable(campo, idForma);
  const lote = crearLoteSprites({ capacidad: 1 });

  // Centro de una sala.
  let x = (2 * SALA_X + SALA_X / 2) * LADO, y = (2 * SALA_Y + SALA_Y / 2) * LADO;
  let id = -1;

  const base = await crearBase(contexto, {
    proyeccion: ortogonal({ anchoTile: LADO, altoTile: LADO }),
    atlas: {
      fuentes: [arte.fuente, { origen: blanco, anchoTile: LADO, altoTile: LADO, cantidad: 1 }],
      sprites: [personaje],
      animaciones: arte.animaciones,
    },
    capas: [{ nombre: 'suelo', opaca: true }, { nombre: 'muros' }, { nombre: 'decoracion' }],
    limites: { x: 0, y: 0, ancho: ANCHO, alto: ALTO },
    camara: { x, y, zoom: 3, zoomMinimo: 1, zoomMaximo: 6 },
    lote,
    arrastre: false,   // la cámara sigue al personaje
    fondo: 0x000000,
    crearPasadas: ({ atlas }) => {
      id = lote.agregar(atlas.marcoDeSprite(marcoPersonaje(DIRECCION.abajo, 0)), x, y);
      return [pasadaSprites({ lote, atlas, orden: 5 }), luz];
    },
  });
  const { mapa, camara, atlas } = base;
  construir(mapa);

  // ---------- Luz ----------
  const antorchas = new Uint8Array(ANCHO * ALTO);   // luz fija que dan las antorchas a cada tile
  const bloquea = (tx, ty) => mapa.obtenerCelda(MUROS, tx, ty) !== 0;
  let conAntorchas = true, radioVision = 16, cantidadAntorchas = 0;

  function calcularAntorchas() {
    antorchas.fill(0);
    cantidadAntorchas = 0;
    const radio2 = (RADIO_ANTORCHA + 1) * (RADIO_ANTORCHA + 1);
    const visitar = (tx, ty, distancia2) => {
      if (tx < 0 || ty < 0 || tx >= ANCHO || ty >= ALTO) return;
      const v = (INTENSIDAD_ANTORCHA * (radio2 - distancia2) / radio2) | 0;
      const i = ty * ANCHO + tx;
      if (v > antorchas[i]) antorchas[i] = v;
    };
    for (let ty = 0; ty < ALTO; ty++) {
      for (let tx = 0; tx < ANCHO; tx++) {
        if (mapa.obtenerCelda(DECORACION, tx, ty) !== TILES.antorcha) continue;
        cantidadAntorchas++;
        calcularVision({ tx, ty, radio: RADIO_ANTORCHA, bloquea, visitar });
      }
    }
  }

  const radioPropio2 = RADIO_LUZ_PROPIA * RADIO_LUZ_PROPIA;
  function ver(tx, ty, distancia2) {
    if (tx < 0 || ty < 0 || tx >= ANCHO || ty >= ALTO) return;
    let v = distancia2 < radioPropio2 ? (255 * (radioPropio2 - distancia2) / radioPropio2) | 0 : 0;
    if (conAntorchas && antorchas[ty * ANCHO + tx] > v) v = antorchas[ty * ANCHO + tx];
    if (v > 0) campo.sumar(tx, ty, v);
  }

  let tileX = NaN, tileY = NaN, versionDibujada = -1;
  function iluminar() {
    tileX = Math.floor(x / LADO);
    tileY = Math.floor(y / LADO);
    campo.iniciar();   // conserva lo explorado
    calcularVision({ tx: tileX, ty: tileY, radio: radioVision, bloquea, visitar: ver });
  }
  calcularAntorchas();
  iluminar();

  // ---------- Panel ----------
  opciones.agregar({ tipo: 'selector', etiqueta: 'Modo de luz', lista: [{ valor: 'suave', texto: 'Suave' }, { valor: 'tile', texto: 'Por tile' }],
    valor: 'suave', alCambiar: modo => { luz.fijarModo(modo); base.ensuciar(); } });
  opciones.agregar({ tipo: 'rango', etiqueta: 'Alcance de la visión', minimo: 4, maximo: 30, valor: radioVision,
    alCambiar: v => { radioVision = v; iluminar(); } });
  opciones.agregar({ tipo: 'casilla', etiqueta: 'Antorchas encendidas', valor: true, alCambiar: v => { conAntorchas = v; iluminar(); } });
  opciones.agregar({ tipo: 'boton', etiqueta: 'Olvidar lo explorado', alCambiar: () => {
    campo.escribirExploracion(new Uint8Array(campo.lado * campo.lado));
    iluminar();
  } });
  const informar = opciones.informe();

  // Tocar un tile libre pone o saca una antorcha.
  base.alTocar(({ tx, ty }) => {
    if (tx < 0 || ty < 0 || tx >= ANCHO || ty >= ALTO || bloquea(tx, ty)) return;
    mapa.fijarCelda(DECORACION, tx, ty, mapa.obtenerCelda(DECORACION, tx, ty) === TILES.antorcha ? 0 : TILES.antorcha);
    calcularAntorchas();
    iluminar();
  });

  // ---------- Personaje ----------
  /** ¿La caja de los pies en (px, py) toca un muro? */
  const choca = (px, py) => bloquea(Math.floor((px - 5) / LADO), Math.floor((py - 4) / LADO))
    || bloquea(Math.floor((px + 5) / LADO), Math.floor((py - 4) / LADO))
    || bloquea(Math.floor((px - 5) / LADO), Math.floor((py + 2) / LADO))
    || bloquea(Math.floor((px + 5) / LADO), Math.floor((py + 2) / LADO));

  let direccion = DIRECCION.abajo, cuadro = 0, caminado = 0;
  camara.irA(x, y);

  function mover(dt) {
    const { x: vx, y: vy } = controles.vector('mover');
    let nuevoCuadro = 0;
    if ((vx !== 0 || vy !== 0) && dt > 0) {
      // Cada eje por separado: se desliza a lo largo de las paredes.
      if (!choca(x + vx * VELOCIDAD * dt, y)) x += vx * VELOCIDAD * dt;
      if (!choca(x, y + vy * VELOCIDAD * dt)) y += vy * VELOCIDAD * dt;
      if (Math.abs(vx) > Math.abs(vy)) direccion = vx > 0 ? DIRECCION.derecha : DIRECCION.izquierda;
      else direccion = vy > 0 ? DIRECCION.abajo : DIRECCION.arriba;
      caminado += dt;
      nuevoCuadro = (caminado * 8) & 3;
    }
    cuadro = nuevoCuadro;
    const marco = atlas.marcoDeSprite(marcoPersonaje(direccion, cuadro));
    if (lote.x[id] !== Math.fround(x) || lote.y[id] !== Math.fround(y) || lote.marco[id] !== marco) {
      lote.x[id] = x;
      lote.y[id] = y;
      lote.claveY[id] = y;
      lote.marco[id] = marco;
      lote.version++;
    }
  }

  return {
    ...base,

    actualizar(dt) {
      mover(dt);
      if (Math.floor(x / LADO) !== tileX || Math.floor(y / LADO) !== tileY) iluminar();
      const factor = controles.escala('zoom');
      if (factor !== 1) camara.zoomEn(factor, camara.ancho / 2, camara.alto / 2);
      camara.seguir(x, y, dt);
      base.actualizar(dt);
      informar(base.tipoRender === 'canvas2d'
        ? 'La luz y el personaje necesitan WebGL2: en Canvas2D solo se ve el mapa.'
        : `Antorchas: ${cantidadAntorchas} (tocar un tile para poner o sacar) · tile ${tileX}, ${tileY}`);
    },

    hayCambios: () => campo.version !== versionDibujada || base.hayCambios(),

    dibujar(ahoraMs) {
      versionDibujada = campo.version;
      base.dibujar(ahoraMs);
    },
  };
}
