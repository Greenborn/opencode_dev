// Orquesta el cuadro: residencia de chunks, subidas y un draw call por capa.
// Contratos en PLAN_MAPA_TILES.md, secciones 5.7 y 6.
import { BITS_CHUNK, ID_MAXIMO, LADO_CHUNK, LADO_DIRECTORIO } from '../nucleo/constantes.js';
import { ErrorMapaTiles } from '../nucleo/errores.js';
import { crearAtlasGpu, fijarMuestreo, prepararSubida } from './atlas-gpu.js';
import {
  CHUNKS_POR_EJE, UNIDAD_ANIMACION, UNIDAD_CELDAS, UNIDAD_DIRECTORIO,
  crearDatosCapa, crearVarianteCapa, dibujarCapa, prepararCapa,
} from './capa.js';
import { crearVarianteCampo, dibujarCampo, usaCampo } from './campo.js';
import { crearEstadoGL } from './estado.js';
import { crearOclusion, esProyeccionRecta } from './oclusion.js';
import { crearProgramas } from './programas.js';
import { crearRanuras } from './ranuras.js';

const ATRIBUTOS = { alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' };
const FILAS_ANIMACION = (ID_MAXIMO + 1) >> 8;
const UNIDADES_USADAS = 7;

const invalida = mensaje => new ErrorMapaTiles('OPCION_INVALIDA', `crearRenderizadorWebGL2: ${mensaje}`);

/**
 * El renderizador llama a `animador.actualizar(ahoraMs)` y `animador.limpiarFilas()`: no compartir el animador entre
 * renderizadores. Las capas con un atlas propio no se animan.
 * @param {Object} opciones
 * @param {HTMLCanvasElement|OffscreenCanvas} [opciones.lienzo]  o bien `gl`
 * @param {WebGL2RenderingContext} [opciones.gl]  contexto propio, para convivir con otro motor
 * @param {Object} opciones.mapa
 * @param {Object} opciones.camara
 * @param {Object} opciones.atlas  atlas por defecto de las capas
 * @param {Object|null} [opciones.animador]  de `crearAnimador`; sin él los tiles animados quedan fijos
 * @param {Array<Object>} [opciones.pasadas]  sprites, luz, imagen (contrato Pasada, 5.7)
 * @param {256|1024|4096} [opciones.ranuras]  chunks residentes en GPU: 0,5, 2 u 8 MB
 * @param {number} [opciones.subidasPorCuadro]
 * @param {number} [opciones.instanciasMaximas]  tope por capa con el que se calcula `zoomMinimoSugerido`
 * @param {'auto'|'instancias'|'campo'} [opciones.ruta]  'campo' exige una proyección recta; las capas cuya imagen
 *   no es igual a la celda usan instancias. 'auto' usa el campo con tiles de menos de 12 px de dispositivo
 * @param {number} [opciones.fondo]  0xRRGGBB
 * @returns {Object} { dibujar, redimensionar, cargarChunksVisibles, invalidarEstado, zoomMinimoSugerido, metricas, contextoPerdido, destruir }
 */
export function crearRenderizadorWebGL2({ lienzo, gl, mapa, camara, atlas, animador = null, pasadas = [], ranuras = 1024, subidasPorCuadro = 16, instanciasMaximas = 65536, ruta = 'auto', fondo = 0x000000 }) {
  if (!mapa || !camara || !atlas) throw invalida(`faltan mapa, camara o atlas (${!!mapa}, ${!!camara}, ${!!atlas})`);
  if (ranuras !== 256 && ranuras !== 1024 && ranuras !== 4096) throw invalida(`ranuras debe ser 256, 1024 o 4096 (${ranuras})`);
  if (!Number.isInteger(subidasPorCuadro) || subidasPorCuadro < 1) throw invalida(`subidasPorCuadro debe ser un entero mayor que 0 (${subidasPorCuadro})`);
  if (!(instanciasMaximas >= 1)) throw invalida(`instanciasMaximas debe ser mayor que 0 (${instanciasMaximas})`);
  if (ruta !== 'auto' && ruta !== 'instancias' && ruta !== 'campo') throw invalida(`ruta desconocida (${ruta})`);
  if (ruta === 'campo' && !esProyeccionRecta(mapa.proyeccion)) throw invalida(`la ruta "campo" exige una proyección recta (${mapa.proyeccion.nombre})`);
  if (!Number.isInteger(fondo) || fondo < 0 || fondo > 0xffffff) throw invalida(`fondo inválido (${fondo})`);
  if (!Array.isArray(pasadas)) throw invalida(`pasadas debe ser un arreglo (${pasadas})`);
  if (!atlas.paginas && !atlas.recomponer) throw invalida('el atlas no tiene páginas ni puede recomponerlas');

  const contextoPropio = !gl;
  if (contextoPropio) {
    if (!lienzo) throw invalida('falta "lienzo" o "gl"');
    gl = lienzo.getContext('webgl2', ATRIBUTOS);
    if (!gl) throw new ErrorMapaTiles('SIN_WEBGL2', 'no se pudo crear un contexto WebGL2');
  } else if (!lienzo) lienzo = gl.canvas;

  const estado = crearEstadoGL(gl);
  const programas = crearProgramas(gl);
  const atlasGpus = new Map();
  const porRecomponer = new Set();   // subidos al perder el contexto, incluidos los propios de las pasadas
  const bitsRanura = ranuras === 256 ? 4 : ranuras === 1024 ? 5 : 6;
  const ladoCeldas = LADO_CHUNK << bitsRanura;
  const rojo = ((fondo >> 16) & 255) / 255, verde = ((fondo >> 8) & 255) / 255, azul = (fondo & 255) / 255;
  const metricas = { dibujos: 0, instancias: 0, subidas: 0, ranuras, ranurasUsadas: 0, bytesGpu: 0, ruta: 'instancias' };

  let residencia = null, capasDirectorio = 0;
  let vao = null, texturaCeldas = null, texturaDirectorio = null, texturaAnimacion = null;
  const variantes = [null, null];       // sin y con ANIMADA
  const variantesCampo = [null, null];
  const oclusion = crearOclusion();
  const datosCapas = [];                // por índice de capa
  const elementos = [], ordenes = [];   // capas y pasadas en orden de dibujo, y el `orden` con que se ordenaron
  const iniciadas = new Set();

  let perdido = false, recuperando = false, destruido = false, sucio = true, generacion = 0;
  let avisoExceso = false, avisoLugar = false;
  let zoomSugerido = 0, zoomAncho = -1, zoomAlto = -1, zoomCapas = -1;

  const motor = {
    gl, estado, programas,
    atlasGpu(otro) {
      let gpu = atlasGpus.get(otro);
      if (gpu === undefined) {
        gpu = crearAtlasGpu(gl, estado, otro);
        atlasGpus.set(otro, gpu);
        metricas.bytesGpu += gpu.bytes;
      }
      return gpu;
    },
  };
  const cuadro = { motor, mapa, camara, atlas, animador, ahora: 0, ancho: 0, alto: 0, escala: 1, metricas };

  /** Con un `gl` ajeno, o tras `invalidarEstado`, deja lo que el caché no sigue como lo necesita el dibujo. */
  function sanear() {
    sucio = false;
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.STENCIL_TEST);
    gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.CULL_FACE);
    gl.colorMask(true, true, true, true);
    gl.blendEquation(gl.FUNC_ADD);
    for (let unidad = 0; unidad < UNIDADES_USADAS; unidad++) gl.bindSampler(unidad, null);
  }

  function crearTexturaEntera(unidad, ancho, alto) {
    const textura = gl.createTexture();
    estado.textura(unidad, gl.TEXTURE_2D, textura);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R16UI, ancho, alto);
    // Las texturas enteras solo funcionan con NEAREST y CLAMP_TO_EDGE.
    fijarMuestreo(gl, gl.TEXTURE_2D, gl.NEAREST, gl.NEAREST);
    metricas.bytesGpu += ancho * alto * 2;
    return textura;
  }

  /** El directorio tiene 64 filas por capa: si se agregan capas, se rehace y los chunks vuelven a subirse. */
  function crearDirectorio() {
    if (texturaDirectorio !== null) {
      gl.deleteTexture(texturaDirectorio);
      metricas.bytesGpu -= LADO_DIRECTORIO * LADO_DIRECTORIO * capasDirectorio * 2;
    }
    capasDirectorio = Math.max(1, mapa.capas.length);
    residencia = crearRanuras({ cantidad: ranuras, capas: capasDirectorio });
    texturaDirectorio = crearTexturaEntera(UNIDAD_DIRECTORIO, LADO_DIRECTORIO, LADO_DIRECTORIO * capasDirectorio);
  }

  function subirAnimacion(desde, filas) {
    estado.textura(UNIDAD_ANIMACION, gl.TEXTURE_2D, texturaAnimacion);
    prepararSubida(gl, 2, false);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, desde, 256, filas, gl.RED_INTEGER, gl.UNSIGNED_SHORT, animador.tabla, desde << 8);
    animador.limpiarFilas();
  }

  function obtenerVariante(animada) {
    const k = animada ? 1 : 0;
    if (variantes[k] === null) {
      const programa = programas.obtener('capa', { RECORRIDO: mapa.proyeccion.recorrido, ANIMADA: animada });
      variantes[k] = crearVarianteCapa(gl, estado, programa, mapa.proyeccion, bitsRanura);
    }
    return variantes[k];
  }

  /** Se compila recién cuando una capa usa la ruta de campo. */
  function obtenerVarianteCampo(animada) {
    const k = animada ? 1 : 0;
    if (variantesCampo[k] === null) {
      const programa = programas.obtener('campo', { ANIMADA: animada });
      variantesCampo[k] = crearVarianteCampo(gl, estado, programa, mapa.proyeccion, bitsRanura);
    }
    return variantesCampo[k];
  }

  function crearRecursos() {
    if (sucio) sanear();
    const conAnimacion = animador !== null && atlas.animaciones.length > 0;
    // Primero se envían todas las variantes y después se consultan: así se pueden compilar en paralelo.
    programas.preparar('capa', { RECORRIDO: mapa.proyeccion.recorrido, ANIMADA: false });
    if (conAnimacion) programas.preparar('capa', { RECORRIDO: mapa.proyeccion.recorrido, ANIMADA: true });
    obtenerVariante(false);
    if (conAnimacion) obtenerVariante(true);

    vao = gl.createVertexArray();
    texturaCeldas = crearTexturaEntera(UNIDAD_CELDAS, ladoCeldas, ladoCeldas);
    if (residencia === null || capasDirectorio < mapa.capas.length) crearDirectorio();
    else {
      residencia.vaciar();
      texturaDirectorio = crearTexturaEntera(UNIDAD_DIRECTORIO, LADO_DIRECTORIO, LADO_DIRECTORIO * capasDirectorio);
    }
    if (animador !== null) {
      texturaAnimacion = crearTexturaEntera(UNIDAD_ANIMACION, 256, FILAS_ANIMACION);
      subirAnimacion(0, FILAS_ANIMACION);   // entera: el animador ya trae el primer cuadro aplicado
    }
    motor.atlasGpu(atlas);
    for (const capa of mapa.capas) if (capa.atlas !== null) motor.atlasGpu(capa.atlas);
    ordenar();
  }

  /** Rehace la lista de capas y pasadas e inicia las pasadas nuevas. */
  function ordenar() {
    elementos.length = 0;
    for (const capa of mapa.capas) elementos.push(capa);
    for (const pasada of pasadas) {
      if (!iniciadas.has(pasada)) {
        iniciadas.add(pasada);
        pasada.iniciar(motor);
      }
      elementos.push(pasada);
    }
    elementos.sort((a, b) => a.orden - b.orden);
    ordenes.length = elementos.length;
    for (let k = 0; k < elementos.length; k++) ordenes[k] = elementos[k].orden;
  }

  function revisarOrden() {
    let cambio = elementos.length !== mapa.capas.length + pasadas.length;
    for (let k = 0; !cambio && k < elementos.length; k++) cambio = elementos[k].orden !== ordenes[k];
    if (cambio) ordenar();
  }

  const seDibuja = capa => capa.visible && !capa.ordenada && capa.opacidad > 0;

  /** Pasos 2 a 4 del cuadro (6.3): pide los chunks visibles y hace todas las subidas. */
  function cargar(tope, ancho, alto) {
    if (capasDirectorio < mapa.capas.length) crearDirectorio();
    residencia.iniciarCuadro();
    const proyeccion = mapa.proyeccion, escala = camara.zoom * camara.dpr;
    let sinLugar = 0;
    oclusion.iniciarCuadro(residencia, mapa.almacen, tope);
    // De arriba hacia abajo: las capas superiores deciden qué chunks no hace falta pedir en las inferiores.
    for (let k = elementos.length - 1; k >= 0; k--) {
      const capa = elementos[k];
      if (typeof capa.dibujar === 'function' || !seDibuja(capa)) continue;
      while (datosCapas.length <= capa.indice) datosCapas.push(crearDatosCapa());
      const datos = datosCapas[capa.indice];
      const propio = capa.atlas === null || capa.atlas === atlas;
      datos.atlasGpu = motor.atlasGpu(propio ? atlas : capa.atlas);
      oclusion.fijarCapa(capa, proyeccion, datos.atlasGpu.atlas, propio);
      prepararCapa(datos, capa, mapa, camara, oclusion, ancho, alto, propio && animador !== null);
      sinLugar += datos.sinLugar;
      // Por la ruta de campo las instancias no se dibujan: solo importa el tope de chunks por eje.
      if (!avisoExceso && (datos.excedida
        || (datos.instancias > instanciasMaximas && !usaCampo(ruta, proyeccion, datos.atlasGpu.atlas, escala)))) {
        avisoExceso = true;
        console.warn(`[mapa-tiles] la capa "${capa.nombre}" supera las instancias máximas o ${CHUNKS_POR_EJE} chunks por eje `
          + `(${datos.instancias} instancias): limitar el zoom a zoomMinimoSugerido`);
      }
    }
    if (sinLugar > 0 && !avisoLugar) {
      avisoLugar = true;
      console.warn(`[mapa-tiles] no alcanzan las ranuras (${ranuras}) para los chunks visibles: ${sinLugar} sin lugar`);
    }

    const cantidad = Math.min(tope, residencia.cantidadSubidas);
    if (cantidad > 0) {
      const almacen = mapa.almacen, subidas = residencia.subidas, mascara = (1 << bitsRanura) - 1;
      estado.textura(UNIDAD_CELDAS, gl.TEXTURE_2D, texturaCeldas);
      prepararSubida(gl, 2, false);
      for (let k = 0; k < cantidad; k++) {
        const r = subidas[k * 2], i = subidas[k * 2 + 1];
        // Desde la página, con desplazamiento: `subarray` asignaría memoria.
        gl.texSubImage2D(gl.TEXTURE_2D, 0, (r & mascara) << BITS_CHUNK, (r >> bitsRanura) << BITS_CHUNK, LADO_CHUNK, LADO_CHUNK,
          gl.RED_INTEGER, gl.UNSIGNED_SHORT, almacen.paginas[i >> 6], almacen.desplazamiento(i));
        residencia.confirmar(k);
      }
    }

    const desde = residencia.filaSuciaDesde, hasta = residencia.filaSuciaHasta;
    if (desde < hasta) {
      estado.textura(UNIDAD_DIRECTORIO, gl.TEXTURE_2D, texturaDirectorio);
      prepararSubida(gl, 2, false);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, desde, LADO_DIRECTORIO, hasta - desde, gl.RED_INTEGER, gl.UNSIGNED_SHORT,
        residencia.directorio, desde * LADO_DIRECTORIO);
      residencia.limpiarSucias();
    }
    if (animador !== null && animador.filaDesde <= animador.filaHasta) {
      subirAnimacion(animador.filaDesde, animador.filaHasta - animador.filaDesde + 1);
    }

    metricas.subidas = cantidad;
    metricas.ranurasUsadas = residencia.usadas;
    return sinLugar;
  }

  function dibujar(ahoraMs) {
    if (perdido || destruido) return false;
    if (recuperando) return true;   // todavía no hay nada que mostrar: hay que volver a llamar
    const ancho = gl.drawingBufferWidth, alto = gl.drawingBufferHeight;
    if (!(ancho > 0 && alto > 0)) return false;
    if (sucio) sanear();
    revisarOrden();
    if (animador !== null) animador.actualizar(ahoraMs);

    metricas.dibujos = 0;
    metricas.instancias = 0;
    metricas.ruta = 'instancias';
    cargar(subidasPorCuadro, ancho, alto);
    const pendiente = residencia.cantidadSubidas > metricas.subidas;

    const escala = camara.zoom * camara.dpr;
    gl.viewport(0, 0, ancho, alto);
    gl.clearColor(rojo, verde, azul, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);

    cuadro.ahora = ahoraMs;
    cuadro.ancho = ancho;
    cuadro.alto = alto;
    cuadro.escala = escala;
    for (let k = 0; k < elementos.length; k++) {
      const elemento = elementos[k];
      if (typeof elemento.dibujar === 'function') {
        elemento.dibujar(cuadro);
        continue;
      }
      if (!seDibuja(elemento)) continue;
      const datos = datosCapas[elemento.indice];
      if (datos.instancias === 0) continue;
      // Una pasada anterior puede haber cambiado estos enlaces; el caché evita repetirlos.
      estado.vao(vao);
      estado.enlazar(UNIDAD_CELDAS, gl.TEXTURE_2D, texturaCeldas);
      estado.enlazar(UNIDAD_DIRECTORIO, gl.TEXTURE_2D, texturaDirectorio);
      if (datos.animada) estado.enlazar(UNIDAD_ANIMACION, gl.TEXTURE_2D, texturaAnimacion);
      if (usaCampo(ruta, mapa.proyeccion, datos.atlasGpu.atlas, escala)) {
        dibujarCampo(gl, estado, obtenerVarianteCampo(datos.animada), datos, elemento, escala, alto, metricas);
      } else {
        dibujarCapa(gl, estado, obtenerVariante(datos.animada), datos, elemento, mapa.proyeccion, escala, ancho, alto, metricas);
      }
    }
    return pendiente;
  }

  /** Olvida los recursos sin llamar a gl. */
  function olvidar() {
    estado.reiniciar();
    programas.olvidar();
    atlasGpus.clear();
    variantes[0] = variantes[1] = null;
    variantesCampo[0] = variantesCampo[1] = null;
    vao = texturaCeldas = texturaDirectorio = texturaAnimacion = null;
    iniciadas.clear();
    elementos.length = 0;
    metricas.bytesGpu = 0;
    metricas.ranurasUsadas = 0;
    sucio = true;
  }

  /** Crea los recursos; si algún atlas liberó sus páginas, primero las recompone (asíncrono). */
  function recuperar() {
    const sinPaginas = new Set();
    if (!atlas.paginas) sinPaginas.add(atlas);
    for (const capa of mapa.capas) if (capa.atlas !== null && !capa.atlas.paginas) sinPaginas.add(capa.atlas);
    for (const otro of porRecomponer) if (!otro.paginas) sinPaginas.add(otro);
    if (sinPaginas.size === 0) {
      recuperando = false;
      crearRecursos();
      porRecomponer.clear();
      return;
    }
    recuperando = true;
    const pedida = generacion;
    Promise.all([...sinPaginas].map(a => a.recomponer())).then(() => {
      if (pedida !== generacion) return;   // se volvió a perder el contexto o se destruyó
      recuperando = false;
      crearRecursos();
      porRecomponer.clear();
    }).catch(error => {
      // `recuperando` queda como estaba si falló la recomposición: no se dibuja sin atlas.
      console.error('[mapa-tiles] no se pudieron recrear los recursos de GPU', error);
    });
  }

  function alPerder(evento) {
    evento.preventDefault();
    perdido = true;
    generacion++;
    recuperando = false;
    for (const pasada of pasadas) pasada.perder();
    for (const otro of atlasGpus.keys()) porRecomponer.add(otro);   // antes de que `olvidar` los descarte
    olvidar();
  }

  function alRestaurar() {
    perdido = false;
    recuperar();
  }

  /** ¿Con este zoom todas las capas respetan el tope de instancias y de chunks por eje? */
  function cabe(zoom, datos) {
    const proyeccion = mapa.proyeccion;
    for (const capa of mapa.capas) {
      if (!seDibuja(capa)) continue;
      const a = capa.atlas === null ? atlas : capa.atlas;
      const cajaY = a.anclaY === null ? proyeccion.altoTile - a.altoTile : a.anclaY;
      proyeccion.rangoVisible(0, 0, camara.ancho / zoom, camara.alto / zoom, a.anclaX, cajaY, a.anchoTile, a.altoTile, datos.rango);
      if (datos.rango[2] * datos.rango[3] > instanciasMaximas) return false;
      proyeccion.limitesDeRango(datos.rango, datos.limites);
      // Peor alineación posible de la vista con los chunks.
      const ejeX = ((datos.limites[2] - datos.limites[0]) >> BITS_CHUNK) + 2;
      const ejeY = ((datos.limites[3] - datos.limites[1]) >> BITS_CHUNK) + 2;
      if (ejeX > CHUNKS_POR_EJE || ejeY > CHUNKS_POR_EJE) return false;
    }
    return true;
  }

  const datosZoom = crearDatosCapa();
  function calcularZoomMinimo() {
    if (!(camara.ancho > 0 && camara.alto > 0)) return 0;
    if (camara.ancho === zoomAncho && camara.alto === zoomAlto && mapa.capas.length === zoomCapas) return zoomSugerido;
    zoomAncho = camara.ancho;
    zoomAlto = camara.alto;
    zoomCapas = mapa.capas.length;
    // Búsqueda binaria en escala logarítmica entre 2^-16 y 2^10.
    let bajo = -16, alto = 10;
    for (let n = 0; n < 40; n++) {
      const medio = (bajo + alto) / 2;
      if (cabe(2 ** medio, datosZoom)) alto = medio;
      else bajo = medio;
    }
    zoomSugerido = 2 ** alto;
    return zoomSugerido;
  }

  const renderizador = {
    metricas,
    dibujar,

    redimensionar(anchoDispositivo, altoDispositivo) {
      if (!Number.isInteger(anchoDispositivo) || !Number.isInteger(altoDispositivo) || anchoDispositivo < 0 || altoDispositivo < 0) {
        throw new ErrorMapaTiles('OPCION_INVALIDA', `redimensionar: medidas inválidas (${anchoDispositivo}, ${altoDispositivo})`);
      }
      if (lienzo.width !== anchoDispositivo) lienzo.width = anchoDispositivo;
      if (lienzo.height !== altoDispositivo) lienzo.height = altoDispositivo;
    },

    /** @returns {number} chunks visibles que no entraron en las ranuras */
    cargarChunksVisibles() {
      if (perdido || recuperando || destruido) return 0;
      if (sucio) sanear();
      revisarOrden();
      return cargar(ranuras, gl.drawingBufferWidth, gl.drawingBufferHeight);
    },

    invalidarEstado() {
      estado.reiniciar();
      sucio = true;
    },

    destruir() {
      if (destruido) return;
      destruido = true;
      generacion++;
      lienzo?.removeEventListener?.('webglcontextlost', alPerder);
      lienzo?.removeEventListener?.('webglcontextrestored', alRestaurar);
      for (const pasada of pasadas) pasada.destruir();
      for (const gpu of atlasGpus.values()) gpu.destruir();
      programas.destruir();
      for (const textura of [texturaCeldas, texturaDirectorio, texturaAnimacion]) if (textura !== null) gl.deleteTexture(textura);
      if (vao !== null) gl.deleteVertexArray(vao);
      olvidar();
    },
  };
  // Fuera del literal: un getter adentro deja el objeto en modo diccionario.
  Object.defineProperties(renderizador, {
    contextoPerdido: { enumerable: true, get: () => perdido },
    zoomMinimoSugerido: { enumerable: true, get: calcularZoomMinimo },
  });

  mapa.usarBanderas(atlas.opacos, atlas.animados);
  lienzo?.addEventListener?.('webglcontextlost', alPerder);
  lienzo?.addEventListener?.('webglcontextrestored', alRestaurar);
  if (gl.isContextLost()) perdido = true;
  else recuperar();
  return renderizador;
}
