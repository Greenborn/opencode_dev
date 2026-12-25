// Autotiling: pintar terreno y ver las reglas blob de 47, aristas, esquinas (dual-grid) y hexagonal de 64.
// La hexagonal usa otra proyección: se elige con ?regla=hex64 y recarga la página.
import { aplicarAutotile, mascaraVecinos, reglasAristas16, reglasBlob47, reglasEsquinas16, reglasHex64 } from '@greenborn/mapa-tiles/autotile';
import { hexagonal, ortogonal } from '@greenborn/mapa-tiles/proyecciones';
import { arteHexagonal, arteOrtogonal, medidasHexagonales, TILES, TILES_HEXAGONALES } from '../comun/arte.js';
import { crearBase } from '../comun/base.js';

const UMBRAL_DEDO = 6;   // px antes de pintar con un dedo: da tiempo a que apoye el segundo

/** Capas, reglas y pinceles del mapa ortogonal: los tres juegos conviven en el mismo mapa. */
function armarOrtogonal() {
  const arte = arteOrtogonal();
  const ancho = 64, alto = 48, marca = TILES.flor;
  const pinceles = [
    { id: 'blob47', texto: 'Blob de 47 (camino)', modo: 8, logica: 1, visual: 2, reglas: reglasBlob47({ terreno: marca, primerId: TILES.blob47 }) },
    { id: 'aristas16', texto: 'Aristas de 16 (piedra)', modo: 4, logica: 3, visual: 4, reglas: reglasAristas16({ terreno: marca, primerId: TILES.aristas16 }) },
    { id: 'esquinas16', texto: 'Esquinas dual-grid (arena)', modo: 'esquinas', logica: 5, visual: 6, reglas: reglasEsquinas16({ terreno: marca, primerId: TILES.esquinas16 }) },
  ];
  return {
    proyeccion: ortogonal({ anchoTile: 16, altoTile: 16 }),
    atlas: { fuentes: [arte.fuente], animaciones: arte.animaciones },
    capas: [
      { nombre: 'suelo', orden: 0, opaca: true },
      { nombre: 'logica-camino', orden: 10, visible: false }, { nombre: 'camino', orden: 2 },
      { nombre: 'logica-piedra', orden: 11, visible: false }, { nombre: 'piedra', orden: 3 },
      // Dual-grid: la capa de destino va corrida medio tile hacia arriba y a la izquierda.
      { nombre: 'logica-arena', orden: 12, visible: false }, { nombre: 'arena', orden: 1, desplazamientoX: -8, desplazamientoY: -8 },
    ],
    pinceles, ancho, alto, marca, suelo: TILES.pasto, anchoPx: ancho * 16, altoPx: alto * 16, zoom: 2,
    /** Dibujos de arranque: [índice de pincel, x, y, radio]. */
    semillas: [[0, 26, 22, 0], [0, 27, 22, 0], [0, 28, 22, 0], [0, 29, 22, 0], [0, 29, 23, 0], [0, 29, 24, 0], [0, 30, 24, 0],
      [0, 24, 20, 2], [1, 34, 20, 0], [1, 35, 20, 0], [1, 36, 20, 0], [1, 36, 21, 0], [1, 36, 22, 0], [1, 37, 22, 0], [1, 35, 22, 0],
      [2, 31, 28, 2], [2, 34, 29, 1], [2, 28, 29, 0]],
  };
}

function armarHexagonal() {
  const arte = arteHexagonal('y');
  const medidas = medidasHexagonales('y');
  const ancho = 40, alto = 32, marca = TILES_HEXAGONALES.marca;
  return {
    proyeccion: hexagonal({ ...medidas, eje: 'y', indice: 'impar' }),
    atlas: { fuentes: [arte.fuente], animaciones: arte.animaciones },
    capas: [{ nombre: 'suelo', orden: 0 }, { nombre: 'logica-camino', orden: 10, visible: false }, { nombre: 'camino', orden: 1 }],
    pinceles: [{ id: 'hex64', texto: 'Hexagonal de 64 (camino)', modo: 6, logica: 1, visual: 2, reglas: reglasHex64({ terreno: marca, primerId: TILES_HEXAGONALES.hex64 }) }],
    ancho, alto, marca, suelo: TILES_HEXAGONALES.pasto,
    anchoPx: ancho * medidas.anchoTile + medidas.anchoTile / 2, altoPx: (alto - 1) * (medidas.altoTile + medidas.lado) / 2 + medidas.altoTile,
    zoom: 2,
    semillas: [[0, 14, 14, 0], [0, 15, 14, 0], [0, 16, 14, 0], [0, 17, 14, 0], [0, 18, 15, 0], [0, 18, 16, 0], [0, 19, 17, 0],
      [0, 22, 14, 1], [0, 20, 13, 0], [0, 21, 13, 0]],
  };
}

export async function iniciar(contexto) {
  const { lienzo, controles, opciones } = contexto;
  const regla = new URLSearchParams(location.search).get('regla');
  const esHex = regla === 'hex64';
  const escena = esHex ? armarHexagonal() : armarOrtogonal();
  const { pinceles, marca } = escena;

  const base = await crearBase(contexto, {
    proyeccion: escena.proyeccion,
    atlas: escena.atlas,
    capas: escena.capas,
    limites: { x: 0, y: 0, ancho: escena.ancho, alto: escena.alto },
    camara: {
      x: escena.anchoPx / 2, y: escena.altoPx / 2, zoom: escena.zoom, zoomMinimo: 0.5, zoomMaximo: 6,
      limites: { x0: 0, y0: 0, x1: escena.anchoPx, y1: escena.altoPx },
    },
    arrastre: false,   // arrastrar pinta
    velocidadTeclas: 400,
  });
  const { mapa, camara } = base;

  // ---------- Pintar ----------
  let pincel = pinceles.find(p => p.id === regla);
  if (pincel === undefined) pincel = pinceles[0];
  let borrando = false, radio = 0, ultimoTile = null;
  const informar = opciones.informe();

  function aplicar(p, x, y, ancho, alto) {
    aplicarAutotile({ mapa, origen: p.logica, destino: p.visual, reglas: p.reglas, x, y, ancho, alto });
  }

  /** Marca o borra el terreno lógico en el radio y recalcula solo ese rectángulo (y su borde). */
  function estampar(p, tx, ty, r, borrar) {
    for (let y = ty - r; y <= ty + r; y++) {
      for (let x = tx - r; x <= tx + r; x++) {
        if (mapa.proyeccion.distancia(tx, ty, x, y) <= r) mapa.fijarCelda(p.logica, x, y, borrar ? 0 : marca);
      }
    }
    aplicar(p, tx - r, ty - r, 2 * r + 1, 2 * r + 1);
  }

  mapa.rellenar(0, 0, 0, escena.ancho, escena.alto, escena.suelo);
  for (const [i, x, y, r] of escena.semillas) estampar(pinceles[i], x, y, r, false);

  function informarTile() {
    if (ultimoTile === null) {
      informar('Pintar para ver la máscara de vecinos.');
      return;
    }
    const { tx, ty } = ultimoTile;
    let detalle;
    if (pincel.modo === 'esquinas') {
      const hay = (x, y) => (mapa.obtenerCelda(pincel.logica, x, y) !== 0 ? 1 : 0);
      detalle = `esquinas ${hay(tx - 1, ty - 1) | (hay(tx, ty - 1) << 1) | (hay(tx, ty) << 2) | (hay(tx - 1, ty) << 3)}`;
    } else {
      detalle = `máscara de vecinos ${mascaraVecinos(mapa, pincel.logica, tx, ty, c => c !== 0, pincel.modo)}`;
    }
    informar(`Tile ${tx}, ${ty} · ${detalle} · dibujado: id ${mapa.obtenerCelda(pincel.visual, tx, ty)}`);
  }

  function pintarEn(px, py) {
    const { tx, ty } = base.tileBajo(px, py);
    if (tx < 0 || ty < 0 || tx >= escena.ancho || ty >= escena.alto) return;
    if (borrando) for (const p of pinceles) estampar(p, tx, ty, radio, true);
    else estampar(pincel, tx, ty, radio, false);
    ultimoTile = { tx, ty };
    informarTile();
  }

  /** Pinta a lo largo del segmento para que un arrastre rápido no deje huecos. */
  function trazar(x0, y0, x1, y1) {
    const paso = Math.max(2, mapa.proyeccion.anchoTile * camara.zoom / 3);
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / paso));
    for (let i = 1; i <= n; i++) pintarEn(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n);
  }

  // ---------- Puntero: un dedo o botón izquierdo pinta; dos dedos o los otros botones mueven ----------
  const punteros = new Map();   // pointerId -> { x, y } en px del lienzo
  let trazo = null;             // { id, x, y, empezado }
  let moviendo = false;
  let focoX = null, focoY = null;

  function posicion(e) {
    const r = lienzo.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  function alApoyar(e) {
    const p = posicion(e);
    punteros.set(e.pointerId, p);
    focoX = p.x;
    focoY = p.y;
    if (punteros.size > 1 || (e.pointerType === 'mouse' && e.button !== 0)) {
      trazo = null;
      moviendo = true;
      return;
    }
    const esMouse = e.pointerType === 'mouse';
    trazo = { id: e.pointerId, x: p.x, y: p.y, empezado: esMouse };
    if (esMouse) pintarEn(p.x, p.y);
  }

  function alMover(e) {
    const anterior = punteros.get(e.pointerId);
    const p = posicion(e);
    if (anterior === undefined) {
      if (e.target === lienzo) { focoX = p.x; focoY = p.y; }
      return;
    }
    punteros.set(e.pointerId, p);
    focoX = p.x;
    focoY = p.y;
    if (moviendo) {
      // Con n dedos, cada uno aporta 1/n: la cámara sigue al punto medio.
      camara.mover((p.x - anterior.x) / punteros.size, (p.y - anterior.y) / punteros.size);
      return;
    }
    if (trazo === null || trazo.id !== e.pointerId) return;
    if (!trazo.empezado) {
      if (Math.hypot(p.x - trazo.x, p.y - trazo.y) < UMBRAL_DEDO) return;
      trazo.empezado = true;
      pintarEn(trazo.x, trazo.y);
    }
    trazar(trazo.x, trazo.y, p.x, p.y);
    trazo.x = p.x;
    trazo.y = p.y;
  }

  function alSoltar(e) {
    if (!punteros.delete(e.pointerId)) return;
    if (trazo !== null && trazo.id === e.pointerId) {
      if (!trazo.empezado && e.type === 'pointerup') pintarEn(trazo.x, trazo.y);
      trazo = null;
    }
    if (punteros.size === 0) moviendo = false;
  }

  lienzo.addEventListener('pointerdown', alApoyar);
  window.addEventListener('pointermove', alMover);
  window.addEventListener('pointerup', alSoltar);
  window.addEventListener('pointercancel', alSoltar);

  // ---------- Panel ----------
  const todas = [
    { valor: 'blob47', texto: 'Blob de 47 (camino)' }, { valor: 'aristas16', texto: 'Aristas de 16 (piedra)' },
    { valor: 'esquinas16', texto: 'Esquinas dual-grid (arena)' }, { valor: 'hex64', texto: 'Hexagonal de 64 (camino)' },
  ];
  opciones.agregar({ tipo: 'selector', etiqueta: 'Regla', lista: todas, valor: pincel.id, alCambiar: id => {
    const elegido = pinceles.find(p => p.id === id);
    if (elegido !== undefined) {
      pincel = elegido;
      informarTile();
      return;
    }
    const parametros = new URLSearchParams(location.search);
    parametros.set('regla', id);
    location.assign(`?${parametros}`);
  } });
  opciones.agregar({ tipo: 'rango', etiqueta: 'Radio del pincel', minimo: 0, maximo: 4, valor: radio, alCambiar: v => { radio = v; } });
  opciones.agregar({ tipo: 'casilla', etiqueta: 'Borrar', valor: false, alCambiar: v => { borrando = v; } });
  opciones.agregar({ tipo: 'casilla', etiqueta: 'Ver terreno lógico', valor: false, alCambiar: v => {
    for (const p of pinceles) mapa.capas[p.logica].visible = v;
    mapa.version++;
  } });
  opciones.agregar({ tipo: 'boton', etiqueta: 'Limpiar', alCambiar: () => {
    for (const p of pinceles) {
      mapa.rellenar(p.logica, 0, 0, escena.ancho, escena.alto, 0);
      aplicar(p, 0, 0, escena.ancho, escena.alto);
    }
    ultimoTile = null;
    informarTile();
  } });
  informarTile();

  return {
    ...base,

    actualizar(dt) {
      const factor = controles.escala('zoom');
      if (factor !== 1) {
        if (focoX === null) camara.zoomEn(factor, camara.ancho / 2, camara.alto / 2);
        else camara.zoomEn(factor, focoX, focoY);
      }
      base.actualizar(dt);
    },

    destruir() {
      lienzo.removeEventListener('pointerdown', alApoyar);
      window.removeEventListener('pointermove', alMover);
      window.removeEventListener('pointerup', alSoltar);
      window.removeEventListener('pointercancel', alSoltar);
      punteros.clear();
      base.destruir();
    },
  };
}
