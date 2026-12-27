// Visor 3D. Tarea T13 de PLAN_PROFUNDIDAD_3D.md.
import { crearControles } from '@greenborn/controles-juego';
import { crearCamaraOrbital } from '@greenborn/controles-juego/three';
import { ErrorProfundidad } from '../nucleo/errores.js';
import { crearObjeto3D, liberarObjeto3D, encuadre } from '../three/objeto.js';

const CAMPO_VISUAL = 50; // grados, vertical; el mismo que supone `encuadre`
const ORIGEN = { x: 0, y: 0, z: 0 };
const DENSIDAD_MAXIMA = 2;
// Vista inicial: la de la cámara de referencia (que mira a -Z) con un giro leve para que se note el relieve.
const GIRO = 0.25;
const ELEVACION = 0.12;
const ELEVACION_TOPE = 1.4;
const ACCIONES = {
  mirar: { tipo: 'delta', mouse: true, tactil: true },
  zoom: { tipo: 'escala', mouse: true, tactil: true },
};

/** Tamaño de punto acorde a las unidades y a la densidad de la nube, para que no queden huecos ni manchas. */
function tamanoDePunto({ posiciones, caja }) {
  const tamano = Math.hypot(caja.max[0] - caja.min[0], caja.max[1] - caja.min[1]) / Math.sqrt(posiciones.length / 3);
  return Number.isFinite(tamano) && tamano > 0 ? tamano : 0.01;
}

/** Visor sin WebGL: el fallo ya se informó por `alFallar`, así que las llamadas no hacen nada. */
function visorInerte(error) {
  return {
    mostrar() {},
    cambiarModo() {},
    reiniciarVista() {},
    capturar: () => Promise.reject(error),
    destruir() {},
  };
}

/**
 * Visor con órbita y zoom (mouse y táctil). Dibuja solo cuando cambia la cámara, el tamaño o el modelo.
 * El contenedor debe tener tamaño propio: el lienzo lo ocupa entero.
 * @param {Object} parametros
 * @param {Object} parametros.THREE módulo de three
 * @param {HTMLElement} parametros.contenedor
 * @param {number} [parametros.fondo] color de fondo
 * @param {(error:ErrorProfundidad)=>void} parametros.alFallar obligatorio; recibe SIN_WEBGL si no hay WebGL o se pierde
 *   el contexto. Sin WebGL se devuelve un visor inerte.
 * @returns {{mostrar:(mallaONube:Object, opciones?:{modo?:string, textura?:Object|null, conservarVista?:boolean})=>void,
 *   cambiarModo:(modo:string)=>void, reiniciarVista:()=>void, capturar:()=>Promise<Blob>, destruir:()=>void}}
 *   `mostrar` vuelve a la vista inicial (con `conservarVista: true` mantiene giro, elevación y zoom, relativos al
 *   encuadre del modelo nuevo) y sin `modo` usa 'malla' ('puntos' si es una nube); `cambiarModo` conserva la vista.
 *   `destruir` libera también la textura recibida.
 */
export function crearVisor({ THREE, contenedor, fondo = 0x202428, alFallar }) {
  if (typeof alFallar !== 'function') throw new ErrorProfundidad('OPCION_INVALIDA', 'crearVisor: falta la función alFallar', { clave: 'alFallar' });
  if (!THREE) throw new ErrorProfundidad('OPCION_INVALIDA', 'crearVisor: falta THREE', { clave: 'THREE' });
  if (!contenedor) throw new ErrorProfundidad('OPCION_INVALIDA', 'crearVisor: falta el contenedor', { clave: 'contenedor' });

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true });
  } catch (causa) {
    console.error('[profundidad-3d] no se pudo crear el contexto WebGL:', causa);
    const error = new ErrorProfundidad('SIN_WEBGL', 'no se pudo iniciar WebGL en este navegador', String(causa));
    alFallar(error);
    return visorInerte(error);
  }

  const lienzo = renderer.domElement;
  Object.assign(lienzo.style, { display: 'block', position: 'absolute', left: '0', top: '0', width: '100%', height: '100%' });

  let controles;
  try {
    controles = crearControles({ contenedor, acciones: ACCIONES, mouse: { modo: 'arrastre' } });
  } catch (causa) {
    renderer.dispose();
    renderer.forceContextLoss();
    throw causa;
  }
  contenedor.append(lienzo);

  const escena = new THREE.Scene();
  escena.background = new THREE.Color(fondo);
  const camara = new THREE.PerspectiveCamera(CAMPO_VISUAL, 1, 0.01, 1000);

  let actual = null; // { datos, textura, objeto }
  let orbita = null; // se crea en el primer cuadro con tamaño: la distancia depende de la relación de aspecto
  let objetivo = null;
  let distanciaBase = 1; // con la que se creó la órbita
  let escalaVista = 1; // del encuadre del modelo actual respecto de `distanciaBase`
  let reencuadrar = false;
  let ancho = 0;
  let alto = 0;
  let sucio = true;
  let destruido = false;
  let anterior = null;
  let cuadroPedido = 0;
  const posicion = new THREE.Vector3();

  function ajustar() {
    const w = contenedor.clientWidth;
    const h = contenedor.clientHeight;
    if (w === ancho && h === alto) return false;
    ancho = w;
    alto = h;
    if (w < 1 || h < 1) return false; // oculto: se dibuja cuando vuelva a tener tamaño
    renderer.setPixelRatio(Math.min(DENSIDAD_MAXIMA, window.devicePixelRatio));
    renderer.setSize(w, h, false);
    camara.aspect = w / h;
    camara.updateProjectionMatrix();
    return true;
  }

  function dibujar() {
    sucio = false;
    renderer.render(escena, camara);
  }

  /** Encuadre de la vista inicial del modelo actual; ajusta también los planos de recorte. */
  function encuadrar() {
    const { caja, posiciones } = actual.datos;
    const marco = encuadre(caja, { posiciones, aspecto: camara.aspect, giro: GIRO, elevacion: ELEVACION });
    objetivo = marco.objetivo;
    camara.near = marco.distancia * 0.01;
    camara.far = marco.distancia * 20;
    camara.updateProjectionMatrix();
    reencuadrar = false;
    return marco.distancia;
  }

  // La órbita gira alrededor del origen; en cada cuadro se escala y se traslada al objetivo del modelo. Así un
  // modelo nuevo con otra escala puede conservar la vista.
  function crearOrbita() {
    const distancia = encuadrar();
    distanciaBase = distancia;
    escalaVista = 1;
    orbita = crearCamaraOrbital({
      camara, controles, mirar: 'mirar', zoom: 'zoom', giro: GIRO, elevacion: ELEVACION, distancia,
      distanciaMin: distancia * 0.2, distanciaMax: distancia * 4, elevacionMin: -ELEVACION_TOPE, elevacionMax: ELEVACION_TOPE,
    });
  }

  /**
   * Lleva a la cámara la entrada acumulada y el modelo actual. `controles.actualizar` va siempre junto a la órbita:
   * las lecturas no consumen el desplazamiento, y aplicarlo sin cerrar el cuadro lo duplicaría.
   */
  function actualizarCamara(dt) {
    controles.actualizar(dt);
    if (ancho < 1 || alto < 1) return;
    if (actual !== null) {
      if (orbita === null) {
        crearOrbita();
        sucio = true;
      } else if (reencuadrar) {
        escalaVista = encuadrar() / distanciaBase;
        sucio = true;
      }
      posicion.copy(camara.position);
      orbita.actualizar(ORIGEN);
      camara.position.multiplyScalar(escalaVista).add(objetivo);
      if (!posicion.equals(camara.position)) sucio = true;
    }
  }

  function cuadro(ahora) {
    cuadroPedido = requestAnimationFrame(cuadro);
    actualizarCamara(anterior === null ? 0 : (ahora - anterior) / 1000);
    anterior = ahora;
    if (ancho < 1 || alto < 1) return;
    if (sucio) dibujar();
  }

  function alPerderContexto(evento) {
    evento.preventDefault(); // permite que el navegador restaure el contexto
    console.log('[profundidad-3d] se perdió el contexto WebGL');
    alFallar(new ErrorProfundidad('SIN_WEBGL', 'se perdió el contexto WebGL'));
  }
  function alRestaurarContexto() {
    sucio = true;
  }
  lienzo.addEventListener('webglcontextlost', alPerderContexto);
  lienzo.addEventListener('webglcontextrestored', alRestaurarContexto);

  const observador = new ResizeObserver(() => {
    // Cambiar el tamaño borra el lienzo: se dibuja en el momento para que no parpadee.
    if (ajustar()) dibujar();
  });
  observador.observe(contenedor);
  ajustar();
  cuadroPedido = requestAnimationFrame(cuadro);

  function exigirVivo(funcion) {
    if (destruido) throw new ErrorProfundidad('OPCION_INVALIDA', `${funcion}: el visor ya fue destruido`, { clave: 'visor' });
  }

  function quitarActual() {
    if (actual === null) return;
    escena.remove(actual.objeto);
    liberarObjeto3D(actual.objeto);
  }

  function poner(datos, modo, textura) {
    // Se crea antes de quitar el anterior: si los datos son inválidos, lo que se ve no cambia.
    const objeto = crearObjeto3D(THREE, datos, modo === 'puntos'
      ? { modo, textura, tamanoPunto: tamanoDePunto(datos) }
      : { modo, textura });
    quitarActual();
    escena.add(objeto);
    actual = { datos, textura, objeto };
    sucio = true;
  }

  return {
    mostrar(mallaONube, { modo, textura = null, conservarVista = false } = {}) {
      exigirVivo('mostrar');
      const porDefecto = mallaONube.indices === undefined ? 'puntos' : 'malla';
      poner(mallaONube, modo === undefined ? porDefecto : modo, textura);
      if (conservarVista) reencuadrar = true;
      else orbita = null;
    },
    cambiarModo(modo) {
      exigirVivo('cambiarModo');
      if (actual === null) throw new ErrorProfundidad('OPCION_INVALIDA', 'cambiarModo: todavía no se mostró ningún modelo', { clave: 'modo' });
      poner(actual.datos, modo, actual.textura);
    },
    reiniciarVista() {
      exigirVivo('reiniciarVista');
      orbita = null;
    },
    async capturar() {
      exigirVivo('capturar');
      // Tras `mostrar` o `reiniciarVista` la cámara puede no estar ubicada todavía (se hace en el cuadro siguiente).
      actualizarCamara(0);
      // Sin preserveDrawingBuffer: toBlob tiene que pedirse en la misma tarea que el dibujo.
      dibujar();
      return new Promise((resolver, rechazar) => {
        lienzo.toBlob(blob => {
          if (blob !== null) resolver(blob);
          else rechazar(new ErrorProfundidad('SIN_WEBGL', 'no se pudo capturar el lienzo'));
        }, 'image/png');
      });
    },
    destruir() {
      if (destruido) return;
      destruido = true;
      cancelAnimationFrame(cuadroPedido);
      observador.disconnect();
      lienzo.removeEventListener('webglcontextlost', alPerderContexto);
      lienzo.removeEventListener('webglcontextrestored', alRestaurarContexto);
      controles.destruir();
      quitarActual();
      actual = null;
      orbita = null;
      renderer.dispose();
      renderer.forceContextLoss();
      lienzo.remove();
    },
  };
}
