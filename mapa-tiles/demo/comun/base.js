// Base común de los escenarios: atlas, mapa, cámara, renderizador, medidas, inercia y calidad adaptativa.
// Parámetros de la URL: ?render=canvas2d (respaldo) y ?ruta=instancias|campo.
import { crearCamara, crearMapa, soportaWebGL2 } from '@greenborn/mapa-tiles';
import { crearAnimador } from '@greenborn/mapa-tiles/animaciones';
import { cargarAtlas } from '@greenborn/mapa-tiles/atlas';
import { crearCalidadAdaptativa } from '@greenborn/mapa-tiles/bucle';
import { conectarCamara } from '@greenborn/mapa-tiles/controles';
import { crearRenderizadorWebGL2 } from '@greenborn/mapa-tiles/webgl2';

/**
 * Arma un escenario listo para mostrar. El objeto devuelto ya cumple el contrato de la sección 5.12
 * (`actualizar`, `dibujar`, `metricas`, `destruir`, y además `hayCambios`), así que un escenario puede devolverlo
 * tal cual o envolverlo para agregar su lógica.
 *
 * @param {Object} contexto  lo que recibe `iniciar` de main.js: { lienzo, marco, controles, pantalla, cuadros, opciones }
 * @param {Object} opciones
 * @param {Object} opciones.proyeccion
 * @param {Object} opciones.atlas  opciones de `cargarAtlas` ({ fuentes, sprites, animaciones, ... })
 * @param {Array<Object>} opciones.capas  opciones de `mapa.agregarCapa`, en orden de dibujo
 * @param {Object|null} [opciones.limites]  en tiles; null = infinito
 * @param {Object} [opciones.camara]  opciones de `crearCamara`
 * @param {(ctx:{mapa:Object,atlas:Object,camara:Object,animador:Object})=>Array<Object>} [opciones.crearPasadas]
 *   se llama después de crear las capas: ahí se cargan los datos que las pasadas necesiten
 * @param {Object|null} [opciones.lote]  lote de sprites: se vigila su versión para saber si hay que redibujar
 * @param {boolean} [opciones.arrastre]  arrastrar y hacer zoom mueve la cámara
 * @param {number} [opciones.velocidadTeclas]  px CSS por segundo que `mover` desplaza la cámara; 0 = no la mueve
 * @param {number} [opciones.fondo]  0xRRGGBB
 */
export async function crearBase(contexto, {
  proyeccion, atlas: opcionesAtlas, capas, limites = null, camara: opcionesCamara = {}, crearPasadas = () => [],
  lote = null, arrastre = true, velocidadTeclas = 0, fondo = 0x12161c,
}) {
  const { lienzo, controles, pantalla, cuadros } = contexto;
  const parametros = new URLSearchParams(location.search);
  const atlas = await cargarAtlas(opcionesAtlas);
  const mapa = crearMapa({ proyeccion, limites });
  for (const capa of capas) mapa.agregarCapa(capa);
  const camara = crearCamara(opcionesCamara);
  const zoomMinimoPedido = camara.zoomMinimo;
  const animador = atlas.animaciones.length > 0 ? crearAnimador({ atlas }) : null;
  const pasadas = crearPasadas({ mapa, atlas, camara, animador });

  const tipoRender = parametros.get('render') === 'canvas2d' || !soportaWebGL2() ? 'canvas2d' : 'webgl2';
  let renderizador;
  if (tipoRender === 'canvas2d') {
    // Solo se descarga si hace falta.
    const { crearRenderizadorCanvas2D } = await import('@greenborn/mapa-tiles/canvas2d');
    renderizador = crearRenderizadorCanvas2D({ lienzo, mapa, camara, atlas, animador, pasadas, fondo });
  } else {
    const ruta = parametros.get('ruta');
    renderizador = crearRenderizadorWebGL2({ lienzo, mapa, camara, atlas, animador, pasadas, fondo, ruta: ruta === null ? 'auto' : ruta });
  }

  // ---------- Medidas y densidad ----------
  let sucio = true, pendiente = false, camaraDibujada = -1, mapaDibujado = -1, loteDibujado = -1;
  let calidad = null, densidadFija = null, densidadTope = 0;

  function medir() {
    const { ancho, alto, dpr } = pantalla.medidas;
    if (dpr !== densidadTope) {
      densidadTope = dpr;
      calidad = crearCalidadAdaptativa({ dprMaximo: dpr, dprMinimo: Math.min(1, dpr), alCambiar: () => medir() });
    }
    const densidad = densidadFija === null ? calidad.dpr : densidadFija;
    camara.fijarMedidas(ancho, alto, densidad);
    renderizador.redimensionar(Math.round(ancho * densidad), Math.round(alto * densidad));
    // Alejar más superaría las instancias o los chunks por capa del renderizador.
    camara.zoomMinimo = Math.min(camara.zoomMaximo, Math.max(zoomMinimoPedido, renderizador.zoomMinimoSugerido));
    camara.actualizar(0);
    sucio = true;
  }
  medir();

  const ensuciar = () => { sucio = true; };
  lienzo.addEventListener('webglcontextrestored', ensuciar);
  const bajas = [
    pantalla.on('cambio', medir),
    cuadros.suscribir(ms => { if (densidadFija === null) calidad.registrar(ms); }),
  ];

  const puente = arrastre ? conectarCamara({ controles, camara, desplazar: 'desplazar', zoom: 'zoom' }) : null;

  // ---------- Puntero ----------
  const mundo = new Float64Array(2), tile = new Int32Array(2);
  /** Tile bajo un punto en px CSS del lienzo, para una capa (índice). El objeto devuelto es nuevo. */
  function tileBajo(px, py, capa = 0) {
    camara.pantallaAMundo(px, py, mundo, mapa.capas[capa]);
    proyeccion.mundoATile(mundo[0], mundo[1], tile);
    return { px, py, x: mundo[0], y: mundo[1], tx: tile[0], ty: tile[1] };
  }

  const base = {
    mapa, camara, atlas, animador, renderizador, pasadas, tipoRender, tileBajo, ensuciar,

    /** Llama a `fn` con `tileBajo` en cada toque o clic sin arrastre. */
    alTocar(fn, capa = 0) {
      bajas.push(controles.on('toque', ({ x, y }) => fn(tileBajo(x, y, capa))));
    },

    /** null vuelve a la densidad adaptativa. */
    fijarDensidad(densidad) {
      if (densidad !== null && !(densidad > 0)) throw new Error(`fijarDensidad: debe ser null o mayor que 0 (${densidad})`);
      densidadFija = densidad;
      medir();
    },

    actualizar(dt) {
      if (puente !== null) puente.actualizar(dt);
      if (velocidadTeclas > 0 && dt > 0) {
        const { x, y } = controles.vector('mover');
        if (x !== 0 || y !== 0) camara.mover(-x * velocidadTeclas * dt, -y * velocidadTeclas * dt);
      }
      camara.actualizar(dt);
    },

    /** Dibujar solo cuando algo cambia (D8). Lo que no sea cámara, mapa, animación o lote se avisa con `ensuciar()`. */
    hayCambios() {
      return sucio || pendiente || camara.version !== camaraDibujada || mapa.version !== mapaDibujado
        || (lote !== null && lote.version !== loteDibujado)
        || (animador !== null && performance.now() >= animador.proximoCambio);
    },

    dibujar(ahoraMs) {
      sucio = false;
      camaraDibujada = camara.version;
      mapaDibujado = mapa.version;
      if (lote !== null) loteDibujado = lote.version;
      pendiente = renderizador.dibujar(ahoraMs);
    },

    metricas: () => renderizador.metricas,

    destruir() {
      for (const baja of bajas) baja();
      bajas.length = 0;
      lienzo.removeEventListener('webglcontextrestored', ensuciar);
      if (puente !== null) puente.destruir();
      renderizador.destruir();
      atlas.destruir();
    },
  };
  return base;
}
