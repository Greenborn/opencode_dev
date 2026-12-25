// Escenas del benchmark en navegador. navegador.mjs usa window.bench. La URL elige una: ?escena=<id>.
import { crearCamara, crearMapa } from '@greenborn/mapa-tiles';
import { crearAnimador } from '@greenborn/mapa-tiles/animaciones';
import { cargarAtlas } from '@greenborn/mapa-tiles/atlas';
import { crearCampoLuz, pasadaLuz } from '@greenborn/mapa-tiles/luz';
import { hexagonal, isometrica, ortogonal } from '@greenborn/mapa-tiles/proyecciones';
import { crearLoteSprites, pasadaSprites } from '@greenborn/mapa-tiles/sprites';
import { crearRenderizadorWebGL2, pasadaImagen } from '@greenborn/mapa-tiles/webgl2';

const TILES = 32, SPRITES = 1000, LADO = 256;

function azar(n, semilla) {
  let h = Math.imul(n + 374761393, 668265263) ^ Math.imul(semilla + 1, 1103515245);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Fuente de atlas: tiles de colores; `rombo` recorta las esquinas. */
function arte(ancho, alto, rombo) {
  const lienzo = new OffscreenCanvas(ancho * TILES, alto);
  const c = lienzo.getContext('2d');
  for (let id = 0; id < TILES; id++) {
    const x = id * ancho;
    c.fillStyle = `hsl(${id * 47 % 360} 55% 45%)`;
    c.beginPath();
    if (rombo) {
      c.moveTo(x + ancho / 2, 0);
      c.lineTo(x + ancho, alto / 2);
      c.lineTo(x + ancho / 2, alto);
      c.lineTo(x, alto / 2);
    } else c.rect(x, 0, ancho, alto);
    c.fill();
    c.fillStyle = '#fff8';
    c.fillRect(x + ancho / 4, alto / 4, ancho / 8, alto / 2);
  }
  return lienzo;
}

/**
 * `dibujosTope`: 'dibujosPorCuadro4Capas' (solo 4 capas de tiles) o 'dibujosPorCuadroCompleto'.
 * `radio`: amplitud del recorrido de la cámara, en tiles.
 */
const ESCENAS = {
  'tiles-4capas': { dibujosTope: 'dibujosPorCuadro4Capas', sprites: 0 },
  'sprites-4capas': { dibujosTope: 'dibujosPorCuadroCompleto' },
  completo: { dibujosTope: 'dibujosPorCuadroCompleto', fondo: true, luz: true, animado: true },
  isometrico: { dibujosTope: 'dibujosPorCuadroCompleto', proyeccion: () => isometrica({ anchoTile: 32, altoTile: 16 }), tile: [32, 16], rombo: true },
  hexagonal: { dibujosTope: 'dibujosPorCuadroCompleto', proyeccion: () => hexagonal({ anchoTile: 28, altoTile: 32, lado: 16 }), tile: [28, 32] },
  // Mapa grande y recorrido rápido: entran chunks nuevos todo el tiempo.
  'chunks-nuevos': { dibujosTope: 'dibujosPorCuadroCompleto', lado: 1024, radio: 420, paso: 0.02 },
};

async function preparar(id) {
  const escena = ESCENAS[id];
  if (escena === undefined) throw new Error(`no existe la escena "${id}"`);
  const {
    proyeccion: crearProyeccion = () => ortogonal({ anchoTile: 16, altoTile: 16 }), tile = [16, 16], rombo = false,
    sprites = SPRITES, fondo = false, luz = false, animado = false, lado = LADO, radio = 40, paso = 0.01,
  } = escena;
  const proyeccion = crearProyeccion();
  const animaciones = animado ? [{ id: 1, cuadros: [{ id: 1, ms: 100 }, { id: 2, ms: 100 }, { id: 3, ms: 100 }] }] : [];
  const atlas = await cargarAtlas({
    fuentes: [{ origen: arte(tile[0], tile[1], rombo), anchoTile: tile[0], altoTile: tile[1] }],
    sprites: [{ origen: arte(16, 24, false), marcos: [{ x: 0, y: 0, ancho: 16, alto: 24 }] }],
    animaciones,
  });
  const mapa = crearMapa({ proyeccion });
  const celdas = new Uint16Array(lado * lado);
  for (let c = 0; c < 4; c++) {
    const capa = mapa.agregarCapa({ nombre: `capa ${c}`, opaca: c === 0 && !fondo });
    // Con fondo, la primera capa deja huecos para que se vea la imagen.
    for (let i = 0; i < celdas.length; i++) {
      const hay = c === 0 ? !(fondo && i % 11 === 0) : azar(i, c) < 0.12;
      celdas[i] = hay ? 1 + Math.floor(azar(i, c + 20) * TILES) : 0;
    }
    mapa.escribirRect(capa.indice, -lado / 2, -lado / 2, lado, lado, celdas);
  }

  const centro = new Float64Array(2);
  proyeccion.centroTile(0, 0, centro);
  const camara = crearCamara({ x: centro[0], y: centro[1], zoom: 2 });
  camara.fijarMedidas(innerWidth, innerHeight, devicePixelRatio);

  const lote = crearLoteSprites({ capacidad: SPRITES });
  // Posición de cada sprite respecto de la cámara: siempre hay `sprites` a la vista.
  const desdeX = new Float32Array(SPRITES), desdeY = new Float32Array(SPRITES);
  for (let i = 0; i < sprites; i++) {
    desdeX[i] = (azar(i, 30) - 0.5) * (camara.ancho / camara.zoom - 40);
    desdeY[i] = (azar(i, 31) - 0.5) * (camara.alto / camara.zoom - 60) + 12;
    lote.agregar(atlas.marcoDeSprite(0), centro[0] + desdeX[i], centro[1] + desdeY[i]);
  }
  const pasadas = [];
  if (fondo) {
    const imagen = new OffscreenCanvas(512, 512);
    const c = imagen.getContext('2d');
    c.fillStyle = '#234';
    c.fillRect(0, 0, 512, 512);
    pasadas.push(pasadaImagen({ imagen, orden: -1, parallaxX: 0.5, parallaxY: 0.5, repetirX: true, repetirY: true }));
  }
  if (sprites > 0) pasadas.push(pasadaSprites({ lote, atlas, orden: 4 }));
  const campo = luz ? crearCampoLuz({ lado: 256, ambiente: 40 }) : null;
  if (campo !== null) pasadas.push(pasadaLuz({ campo, orden: 10 }));

  const lienzo = document.createElement('canvas');
  lienzo.style.width = `${innerWidth}px`;
  lienzo.style.height = `${innerHeight}px`;
  document.body.append(lienzo);
  const animador = animado ? crearAnimador({ atlas }) : null;
  const renderizador = crearRenderizadorWebGL2({ lienzo, mapa, camara, atlas, animador, pasadas });
  renderizador.redimensionar(Math.round(innerWidth * devicePixelRatio), Math.round(innerHeight * devicePixelRatio));
  renderizador.cargarChunksVisibles();

  const gl = lienzo.getContext('webgl2');
  const bloquea = (tx, ty) => ((Math.imul(tx, 73856093) ^ Math.imul(ty, 19349663)) & 15) === 0;
  const amplitudX = radio * proyeccion.anchoTile, amplitudY = radio * proyeccion.altoTile;
  const mundo = new Float64Array(2), bajoCamara = new Int32Array(2);
  let cuadro = 0;

  /** Lo que haría el juego antes de dibujar: no entra en la medición. */
  function actualizarJuego() {
    cuadro++;
    const t = cuadro * paso;
    mundo[0] = centro[0] + Math.sin(t) * amplitudX;
    mundo[1] = centro[1] + Math.sin(t * 1.3) * amplitudY;
    for (let i = 0; i < lote.limite; i++) {
      lote.x[i] = mundo[0] + desdeX[i] + Math.sin(cuadro * 0.05 + i) * 8;
      lote.y[i] = lote.claveY[i] = mundo[1] + desdeY[i];
    }
    lote.version++;
    if (campo !== null) {
      proyeccion.mundoATile(camara.x, camara.y, bajoCamara);
      campo.centrar(bajoCamara[0], bajoCamara[1]);
      campo.iniciar();
      campo.agregarFoco(bajoCamara[0], bajoCamara[1], 12, 255, bloquea);
    }
  }

  /** Lo medido: cámara y render. Devuelve ms. */
  function dibujar() {
    const antes = performance.now();
    camara.irA(mundo[0], mundo[1]);
    camara.actualizar(1 / 60);
    renderizador.dibujar(cuadro * 1000 / 60);
    return performance.now() - antes;
  }

  return { gl, renderizador, actualizarJuego, dibujar };
}

// ---------- Memoria de GPU medida sobre el contexto, además de metricas.bytesGpu ----------
const BYTES_POR_TEXEL = new Map([[0x8234 /* R16UI */, 2], [0x8058 /* RGBA8 */, 4], [0x8814 /* RGBA32F */, 16], [0x822B /* RG8 */, 2]]);
const objetos = new Map();
const proto = WebGL2RenderingContext.prototype;
const ENLACE_TEXTURA = new Map([[0x0DE1 /* 2D */, 0x8069], [0x8C1A /* 2D_ARRAY */, 0x8C1D]]);
const ENLACE_BUFFER = new Map([[0x8892 /* ARRAY */, 0x8894], [0x8893 /* ELEMENT */, 0x8895], [0x88EC /* UNPACK */, 0x88EF]]);

function envolver(nombre, anotar) {
  const original = proto[nombre];
  proto[nombre] = function (...args) {
    anotar(this, args);
    return original.apply(this, args);
  };
}
function textura(gl, destino, niveles, formato, ancho, alto, capas) {
  const bytes = BYTES_POR_TEXEL.get(formato);
  if (bytes === undefined) throw new Error(`formato de textura sin tamaño conocido: ${formato}`);
  let total = 0;
  for (let n = 0; n < niveles; n++) total += Math.max(1, ancho >> n) * Math.max(1, alto >> n) * capas * bytes;
  objetos.set(gl.getParameter(ENLACE_TEXTURA.get(destino)), total);
}
envolver('texStorage2D', (gl, [destino, niveles, formato, ancho, alto]) => textura(gl, destino, niveles, formato, ancho, alto, 1));
envolver('texStorage3D', (gl, [destino, niveles, formato, ancho, alto, capas]) => textura(gl, destino, niveles, formato, ancho, alto, capas));
envolver('bufferData', (gl, [destino, datos]) => {
  objetos.set(gl.getParameter(ENLACE_BUFFER.get(destino)), typeof datos === 'number' ? datos : datos.byteLength);
});
envolver('deleteTexture', (gl, [t]) => objetos.delete(t));
envolver('deleteBuffer', (gl, [b]) => objetos.delete(b));

const siguienteCuadro = () => new Promise(resolver => requestAnimationFrame(resolver));
let actual = null;

window.bench = {
  ids: Object.keys(ESCENAS),
  async preparar(id) {
    actual = await preparar(id);
    const info = actual.gl.getExtension('WEBGL_debug_renderer_info');
    return {
      dibujosTope: ESCENAS[id].dibujosTope,
      sprites: ESCENAS[id].sprites === undefined ? SPRITES : ESCENAS[id].sprites,
      gpu: actual.gl.getParameter(info === null ? actual.gl.RENDERER : info.UNMASKED_RENDERER_WEBGL),
    };
  },

  /** Deja que el JIT optimice antes de medir: con pocos cuadros V8 asigna números que en régimen no asigna. */
  async calentar(cuadros) {
    for (let i = 0; i < cuadros; i++) {
      actual.actualizarJuego();
      actual.dibujar();
      if (i % 50 === 49) await siguienteCuadro();
    }
  },

  async medir(cuadros) {
    const { gl, renderizador } = actual, { metricas } = renderizador;
    const extension = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    const cpu = new Float64Array(cuadros), consultas = [];
    let dibujos = 0, subidas = 0, bytesGpu = 0, instancias = 0;
    for (let i = 0; i < cuadros; i++) {
      await siguienteCuadro();
      actual.actualizarJuego();
      let consulta = null;
      if (extension !== null) {
        consulta = gl.createQuery();
        gl.beginQuery(extension.TIME_ELAPSED_EXT, consulta);
      }
      cpu[i] = actual.dibujar();
      if (consulta !== null) {
        gl.endQuery(extension.TIME_ELAPSED_EXT);
        consultas.push(consulta);
      }
      dibujos = Math.max(dibujos, metricas.dibujos);
      subidas = Math.max(subidas, metricas.subidas);
      bytesGpu = Math.max(bytesGpu, metricas.bytesGpu);
      instancias = Math.max(instancias, metricas.instancias);
    }
    const tiemposGpu = [];
    if (extension !== null) {
      for (let i = 0; i < 30; i++) await siguienteCuadro();
      if (!gl.getParameter(extension.GPU_DISJOINT_EXT)) {
        for (const q of consultas) {
          if (gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) tiemposGpu.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6);
        }
      }
      for (const q of consultas) gl.deleteQuery(q);
    }
    let medidos = 0;
    for (const bytes of objetos.values()) medidos += bytes;
    return {
      cpu: [...cpu], gpu: tiemposGpu, dibujos, subidas, instancias, bytesGpuMetricas: bytesGpu, bytesGpuMedidos: medidos,
      errorGl: gl.getError(),
    };
  },
};
