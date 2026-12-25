// Casos de la prueba de imagen. correr.mjs llama a window.probar() y recibe { casos, gpu }.
import { crearCamara, crearMapa, empaquetarCelda, VOLTEO_D, VOLTEO_H, VOLTEO_V } from '@greenborn/mapa-tiles';
import { crearAnimador } from '@greenborn/mapa-tiles/animaciones';
import { cargarAtlas } from '@greenborn/mapa-tiles/atlas';
import { hexagonal, isometrica, isometricaEscalonada, ortogonal } from '@greenborn/mapa-tiles/proyecciones';
import { crearRenderizadorWebGL2 } from '@greenborn/mapa-tiles/webgl2';
import { celdasCercanas, componer, orientaciones } from './referencia.js';

const ANCHO = 256, ALTO = 192, TILES = 12, FONDO = 0x203040, LEJOS = 2 ** 23;

/** Tiles de prueba: el color dice qué tile y qué texel es; `forma` recorta el alfa (0 o 255). */
function arte(ancho, alto, forma, bloque) {
  const lienzo = new OffscreenCanvas(ancho * TILES, alto);
  const contexto = lienzo.getContext('2d');
  const imagenes = [null];
  for (let id = 1; id <= TILES; id++) {
    const imagen = contexto.createImageData(ancho, alto);
    for (let y = 0; y < alto; y++) {
      for (let x = 0; x < ancho; x++) {
        const bx = Math.floor(x / bloque), by = Math.floor(y / bloque);
        const nx = Math.abs((bx + 0.5) * bloque / ancho - 0.5) * 2, ny = Math.abs((by + 0.5) * bloque / alto - 0.5) * 2;
        let dentro = true;
        if (forma === 'rombo') dentro = nx + ny <= 1.1;
        else if (forma === 'hex') dentro = nx / 2 + ny <= 1.05;
        // Hueco asimétrico: deja ver el volteo y el orden de pintado.
        if (bx === 1 && by === 0 && id % 3 === 0) dentro = false;
        if (!dentro) continue;
        imagen.data.set([id * 20, (bx * 8 * bloque + 7) & 255, (by * 8 * bloque + 11) & 255, 255], (y * ancho + x) * 4);
      }
    }
    contexto.putImageData(imagen, (id - 1) * ancho, 0);
    imagenes.push(orientaciones(imagen.data, ancho, alto));
  }
  return { lienzo, imagenes };
}

/** Celdas seudoaleatorias deterministas, con huecos y volteos. */
function llenar(mapa, capa, rango, diagonal, semilla) {
  const [tx0, ty0, tx1, ty1] = rango;
  for (let ty = ty0; ty <= ty1; ty++) {
    for (let tx = tx0; tx <= tx1; tx++) {
      let h = Math.imul(tx + semilla * 7919, 668265263) ^ Math.imul(ty, 374761393);
      h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
      h = (h ^ (h >>> 16)) >>> 0;
      if (h % 7 === 0 || (capa > 0 && h % 3 !== 0)) continue;
      let volteo = 0;
      if ((h & 0x100) !== 0) volteo |= VOLTEO_H;
      if ((h & 0x200) !== 0) volteo |= VOLTEO_V;
      if (diagonal && (h & 0x400) !== 0) volteo |= VOLTEO_D;
      mapa.fijarCelda(capa, tx, ty, empaquetarCelda(1 + (h >>> 12) % TILES, volteo));
    }
  }
}

const esperar = ms => new Promise(resolver => setTimeout(resolver, ms));
const unaVez = (objetivo, evento) => new Promise(resolver => objetivo.addEventListener(evento, resolver, { once: true }));

function comparar(gl, referencia) {
  const leido = new Uint8Array(ANCHO * ALTO * 4);
  gl.readPixels(0, 0, ANCHO, ALTO, gl.RGBA, gl.UNSIGNED_BYTE, leido);
  let distintos = 0, primero = null, dibujados = 0;
  for (let y = 0; y < ALTO; y++) {
    for (let x = 0; x < ANCHO; x++) {
      const a = ((ALTO - 1 - y) * ANCHO + x) * 4, b = (y * ANCHO + x) * 4;
      if (referencia[b] !== (FONDO >> 16) || referencia[b + 1] !== ((FONDO >> 8) & 255)) dibujados++;
      if (leido[a] === referencia[b] && leido[a + 1] === referencia[b + 1] && leido[a + 2] === referencia[b + 2]) continue;
      distintos++;
      if (primero === null) primero = `(${x}, ${y}) leído ${leido.slice(a, a + 3)} esperado ${referencia.slice(b, b + 3)}`;
    }
  }
  return { distintos, primero, dibujados };
}

/**
 * @param {Object} c  { nombre, proyeccion, tile: [ancho, alto], forma, zoom, dpr, ruta, origen: [x0, y0], nivelesMip,
 *   anclaX, animado, momentos, capas, diagonal, perder }
 */
async function correrCaso(c) {
  const {
    nombre, proyeccion, tile, forma = 'rect', zoom = 1, dpr = 1, ruta = 'instancias', celdaBase = null, nivelesMip = 0,
    anclaX = 0, animado = false, momentos = [0], capas = [{}], diagonal = false, perder = false,
  } = c;
  const escala = zoom * dpr;
  const { lienzo: fuente, imagenes } = arte(tile[0], tile[1], forma, nivelesMip > 0 ? 4 : 1);
  const animaciones = animado ? [{ id: 1, cuadros: [{ id: 1, ms: 100 }, { id: 2, ms: 100 }, { id: 3, ms: 100 }] }] : [];
  const atlas = await cargarAtlas({ fuentes: [{ origen: fuente, anchoTile: tile[0], altoTile: tile[1] }], nivelesMip, anclaX, animaciones });
  const mapa = crearMapa({ proyeccion });
  capas.forEach((capa, i) => mapa.agregarCapa({ nombre: `capa ${i}`, ...capa }));

  // Origen de la vista entero y múltiplo de 4: queda alineado al píxel con cualquiera de los zooms usados.
  const mundo = new Float64Array(2);
  let x0 = -36, y0 = -20;
  if (celdaBase !== null) {
    proyeccion.tileAMundo(celdaBase[0], celdaBase[1], mundo);
    x0 = Math.round(mundo[0] / 4) * 4 - 36;
    y0 = Math.round(mundo[1] / 4) * 4 - 20;
  }
  const vistaAncho = ANCHO / escala, vistaAlto = ALTO / escala;
  const camara = crearCamara({ x: x0 + vistaAncho / 2, y: y0 + vistaAlto / 2, zoom });
  camara.fijarMedidas(ANCHO / dpr, ALTO / dpr, dpr);
  const anclaY = proyeccion.altoTile - tile[1];
  mapa.capas.forEach((capa, i) => {
    // Margen amplio: también lo que mueven el parallax y el desplazamiento.
    const cx0 = x0 * capa.parallaxX - capa.desplazamientoX + (capa.parallaxX - 1) * (vistaAncho / 2);
    const cy0 = y0 * capa.parallaxY - capa.desplazamientoY + (capa.parallaxY - 1) * (vistaAlto / 2);
    llenar(mapa, i, celdasCercanas(proyeccion, cx0, cy0, cx0 + vistaAncho, cy0 + vistaAlto, tile[0], tile[1]), diagonal, i + 1);
  });

  const lienzo = document.createElement('canvas');
  lienzo.width = ANCHO;
  lienzo.height = ALTO;
  document.body.append(lienzo);
  const animador = animado ? crearAnimador({ atlas }) : null;
  const renderizador = crearRenderizadorWebGL2({ lienzo, mapa, camara, atlas, animador, ruta, fondo: FONDO });
  const gl = lienzo.getContext('webgl2');
  const resultados = [];
  const evaluar = (etiqueta, momento) => {
    renderizador.cargarChunksVisibles();
    renderizador.dibujar(momento);
    const visible = id => (animado && id === 1 ? 1 + Math.floor(momento / 100) % 3 : id);
    const referencia = componer({
      ancho: ANCHO, alto: ALTO, escala, x0, y0, mapa, imagenes, anchoImagen: tile[0], altoImagen: tile[1],
      anclaX, anclaY, fondo: FONDO, visible,
    });
    const r = comparar(gl, referencia);
    const errorGl = gl.getError();
    const rutaUsada = renderizador.metricas.ruta;
    resultados.push({
      nombre: `${nombre}${etiqueta}`, ...r, total: ANCHO * ALTO,
      falla: r.distintos > 0 || errorGl !== 0 || r.dibujados < ANCHO * ALTO / 5 || rutaUsada !== ruta,
      detalle: errorGl !== 0 ? `glError ${errorGl}` : rutaUsada !== ruta ? `ruta usada: ${rutaUsada}` : '',
    });
  };

  for (const momento of momentos) evaluar(momentos.length > 1 ? ` t=${momento}` : '', momento);
  if (perder) {
    const extension = gl.getExtension('WEBGL_lose_context');
    const perdido = unaVez(lienzo, 'webglcontextlost');
    extension.loseContext();
    await perdido;
    await esperar(0);
    const restaurado = unaVez(lienzo, 'webglcontextrestored');
    extension.restoreContext();
    await restaurado;
    // La recomposición del atlas es asíncrona: dibujar devuelve true mientras tanto.
    for (let i = 0; i < 200 && renderizador.dibujar(0); i++) await esperar(10);
    evaluar(' tras recuperar el contexto', momentos[0]);
  }
  renderizador.destruir();
  atlas.destruir();
  lienzo.remove();
  return resultados;
}

function casos() {
  const orto = () => ortogonal({ anchoTile: 16, altoTile: 16 });
  const iso = () => isometrica({ anchoTile: 32, altoTile: 16 });
  const lista = [];
  for (const ruta of ['instancias', 'campo']) {
    for (const [zoom, dpr] of [[1, 1], [2, 1], [3, 1], [1, 2]]) {
      lista.push({ nombre: `ortogonal ${ruta} zoom ${zoom} dpr ${dpr} volteos`, proyeccion: orto(), tile: [16, 16], zoom, dpr, ruta, diagonal: true });
    }
    for (const zoom of [0.5, 0.25]) {
      lista.push({ nombre: `ortogonal ${ruta} mipmaps zoom ${zoom}`, proyeccion: orto(), tile: [16, 16], zoom, ruta, nivelesMip: 2, diagonal: true });
    }
    lista.push({ nombre: `ortogonal ${ruta} animados`, proyeccion: orto(), tile: [16, 16], ruta, animado: true, momentos: [0, 150, 250, 310] });
    for (const signo of [1, -1]) {
      lista.push({ nombre: `ortogonal ${ruta} en ${signo > 0 ? '+' : '-'}2^23`, proyeccion: orto(), tile: [16, 16], zoom: 2, ruta, celdaBase: [signo * LEJOS, -signo * LEJOS], diagonal: true });
    }
  }
  const proyecciones = [
    ['isométrica', iso, [32, 16], 'rombo'],
    ['hexagonal y impar', () => hexagonal({ anchoTile: 28, altoTile: 32, lado: 16, eje: 'y', indice: 'impar' }), [28, 32], 'hex'],
    ['hexagonal y par', () => hexagonal({ anchoTile: 28, altoTile: 32, lado: 16, eje: 'y', indice: 'par' }), [28, 32], 'hex'],
    ['hexagonal x impar', () => hexagonal({ anchoTile: 32, altoTile: 28, lado: 16, eje: 'x', indice: 'impar' }), [32, 28], 'rect'],
    ['hexagonal x par', () => hexagonal({ anchoTile: 32, altoTile: 28, lado: 16, eje: 'x', indice: 'par' }), [32, 28], 'rect'],
    ['escalonada y impar', () => isometricaEscalonada({ anchoTile: 32, altoTile: 16, eje: 'y', indice: 'impar' }), [32, 16], 'rombo'],
    ['escalonada x par', () => isometricaEscalonada({ anchoTile: 32, altoTile: 16, eje: 'x', indice: 'par' }), [32, 16], 'rombo'],
  ];
  for (const [nombre, crear, tile, forma] of proyecciones) {
    for (const zoom of [1, 2]) lista.push({ nombre: `${nombre} zoom ${zoom}`, proyeccion: crear(), tile, forma, zoom });
    for (const signo of [1, -1]) {
      lista.push({ nombre: `${nombre} en ${signo > 0 ? '+' : '-'}2^23`, proyeccion: crear(), tile, forma, celdaBase: [signo * LEJOS, signo * LEJOS] });
    }
  }
  lista.push(
    { nombre: 'ortogonal tiles más grandes que la celda', proyeccion: orto(), tile: [16, 32], zoom: 2 },
    { nombre: 'ortogonal imagen más ancha con ancla', proyeccion: orto(), tile: [24, 24], anclaX: -4, zoom: 2, diagonal: true },
    { nombre: 'isométrica tiles altos', proyeccion: iso(), tile: [32, 48], forma: 'hex', zoom: 2 },
    { nombre: 'capas con parallax, desplazamiento y tinte', proyeccion: orto(), tile: [16, 16], zoom: 2,
      capas: [{}, { parallaxX: 0.5, parallaxY: 0.5 }, { desplazamientoX: 6, desplazamientoY: -10, tinte: 0xff00ff }] },
    { nombre: 'ortogonal recuperación', proyeccion: orto(), tile: [16, 16], zoom: 2, diagonal: true, perder: true },
    { nombre: 'isométrica recuperación', proyeccion: iso(), tile: [32, 16], forma: 'rombo', perder: true },
  );
  return lista;
}

window.probar = async () => {
  const resultados = [];
  for (const caso of casos()) {
    try {
      resultados.push(...await correrCaso(caso));
    } catch (error) {
      console.log(`[prueba de imagen] ${caso.nombre}`, error);
      resultados.push({ nombre: caso.nombre, falla: true, distintos: -1, total: 0, primero: null, detalle: error.message });
    }
  }
  const gl = document.createElement('canvas').getContext('webgl2');
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  return { casos: resultados, gpu: gl.getParameter(info === null ? gl.RENDERER : info.UNMASKED_RENDERER_WEBGL) };
};
