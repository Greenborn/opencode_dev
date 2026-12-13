// Adaptador para three.js. Solo usa los objetos que recibe: no importa three ni fija su versión.
import { limitar } from '../util.js';

/**
 * Pasa un vector de pantalla (x derecha, y abajo) al plano del suelo según el giro de la cámara.
 * Con giro 0 la cámara mira hacia -Z, como en three.js.
 */
export function direccionMundo({ x, y }, giro) {
  const c = Math.cos(giro), s = Math.sin(giro);
  return { x: x * c + y * s, z: -x * s + y * c };
}

/** Mantiene el renderer y la cámara en perspectiva al tamaño del contenedor. Devuelve la función para soltarlo. */
export function ajustarRenderer({ renderer, camara, pantalla }) {
  if (!renderer || !camara || !pantalla) throw new TypeError('ajustarRenderer: faltan renderer, camara o pantalla');
  if (!camara.isPerspectiveCamera) throw new TypeError('ajustarRenderer: solo admite PerspectiveCamera');
  const aplicar = ({ ancho, alto, dpr }) => {
    renderer.setPixelRatio(dpr);
    renderer.setSize(ancho, alto);
    camara.aspect = ancho / alto;
    camara.updateProjectionMatrix();
  };
  aplicar(pantalla.medidas);
  return pantalla.on('cambio', aplicar);
}

/** Cámara en tercera persona que orbita un objetivo. `zoom` es opcional. */
export function crearCamaraOrbital({ camara, controles, mirar, zoom, giro = 0, elevacion = 0.5, distancia = 8, distanciaMin = 3, distanciaMax = 20, elevacionMin = 0.05, elevacionMax = 1.4 }) {
  if (!camara || !controles || !mirar) throw new TypeError('crearCamaraOrbital: faltan camara, controles o mirar');
  return {
    get giro() { return giro; },
    /** Después de controles.actualizar(). `objetivo` es { x, y, z }. */
    actualizar(objetivo) {
      const d = controles.delta(mirar);
      giro -= d.x;
      elevacion = limitar(elevacion + d.y, elevacionMin, elevacionMax);
      if (zoom !== undefined) distancia = limitar(distancia / controles.escala(zoom), distanciaMin, distanciaMax);
      const h = Math.cos(elevacion) * distancia;
      camara.position.set(objetivo.x + Math.sin(giro) * h, objetivo.y + Math.sin(elevacion) * distancia, objetivo.z + Math.cos(giro) * h);
      camara.lookAt(objetivo.x, objetivo.y, objetivo.z);
    },
  };
}

/** Cámara en primera persona: gira en el lugar; la posición la pone el juego. */
export function crearCamaraPrimeraPersona({ camara, controles, mirar, giro = 0, cabeceo = 0, cabeceoMax = Math.PI / 2 - 0.01 }) {
  if (!camara || !controles || !mirar) throw new TypeError('crearCamaraPrimeraPersona: faltan camara, controles o mirar');
  camara.rotation.order = 'YXZ';
  return {
    get giro() { return giro; },
    actualizar() {
      const d = controles.delta(mirar);
      giro -= d.x;
      cabeceo = limitar(cabeceo - d.y, -cabeceoMax, cabeceoMax);
      camara.rotation.set(cabeceo, giro, 0);
    },
  };
}
