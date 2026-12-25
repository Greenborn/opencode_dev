// Mundo infinito: terreno generado en un worker, con carga y descarte de chunks alrededor de la cámara.
import { ortogonal } from '@greenborn/mapa-tiles/proyecciones';
import { crearGestorChunks } from '@greenborn/mapa-tiles/streaming';
import { arteOrtogonal, TILES } from '../comun/arte.js';
import { crearBase } from '../comun/base.js';

const LADO_CHUNK = 32;
const MAXIMO_CHUNKS = 256;
const VELOCIDAD_AUTOMATICA = 240;   // px CSS por segundo

/** Cliente del worker: cada carga es una promesa que respeta la señal de cancelación del gestor. */
function crearGenerador(semilla) {
  const worker = new Worker(new URL('../comun/ruido.worker.js', import.meta.url), { type: 'module' });
  const pendientes = new Map();
  let siguiente = 0, generados = 0, falla = null;
  worker.onmessage = ({ data }) => {
    const pedido = pendientes.get(data.id);
    if (pedido === undefined) return;   // cancelado
    pendientes.delete(data.id);
    if (data.error !== undefined) pedido.rechazar(new Error(data.error));
    else {
      generados++;
      pedido.resolver([data.terreno, data.decoracion]);
    }
  };
  worker.onerror = evento => {
    console.error('[demo] falló el worker de ruido:', evento.message, evento);
    falla = new Error(`falló el worker de ruido: ${evento.message}`);
    for (const pedido of pendientes.values()) pedido.rechazar(falla);
    pendientes.clear();
  };
  worker.postMessage({ tipo: 'iniciar', semilla, tiles: { ...TILES } });

  return {
    get generados() { return generados; },
    cargar(cx, cy, senal) {
      return new Promise((resolver, rechazar) => {
        if (falla !== null) {
          rechazar(falla);
          return;
        }
        const id = ++siguiente;
        pendientes.set(id, { resolver, rechazar });
        senal.addEventListener('abort', () => {
          if (pendientes.delete(id)) rechazar(senal.reason);
        }, { once: true });
        worker.postMessage({ tipo: 'chunk', id, cx, cy });
      });
    },
    destruir() {
      worker.terminate();
      pendientes.clear();
    },
  };
}

export async function iniciar(contexto) {
  const { opciones } = contexto;
  const arte = arteOrtogonal();
  const base = await crearBase(contexto, {
    proyeccion: ortogonal({ anchoTile: 16, altoTile: 16 }),
    atlas: { fuentes: [arte.fuente], animaciones: arte.animaciones },
    capas: [{ nombre: 'terreno', opaca: true }, { nombre: 'decoracion' }],
    camara: { zoom: 2, zoomMinimo: 0.5, zoomMaximo: 6 },
    velocidadTeclas: 500,
  });
  const { mapa, camara } = base;

  let generador = null, gestor = null;
  const destruir = () => {
    if (gestor !== null) gestor.destruir();
    if (generador !== null) generador.destruir();
    base.destruir();
  };
  try {
    generador = crearGenerador(1234);
    gestor = crearGestorChunks({
      mapa, camara, capas: [0, 1], cargar: generador.cargar, margen: 1, maximoChunks: MAXIMO_CHUNKS,
    });
    await gestor.precargar();
  } catch (error) {
    console.error('[demo] no se pudo preparar el mundo infinito:', error);
    destruir();
    throw error;
  }

  let automatico = false, tiempo = 0, desdeInforme = 0, huecos = 0, huecosMaximos = 0;
  opciones.agregar({ tipo: 'casilla', etiqueta: 'Recorrido automático', valor: false, alCambiar: v => { automatico = v; } });
  opciones.agregar({ tipo: 'boton', etiqueta: 'Saltar lejos', alCambiar: () => {
    // Un salto deja la vista sin chunks hasta que llegan: ahí los huecos son esperables.
    camara.irA(camara.x + 100000, camara.y + 60000);
  } });
  const informar = opciones.informe();

  /** Chunks visibles que todavía no están en el mapa (la capa de terreno nunca está vacía). */
  function contarHuecos() {
    const medioAncho = camara.ancho / (2 * camara.zoom), medioAlto = camara.alto / (2 * camara.zoom);
    const lado = LADO_CHUNK * mapa.proyeccion.anchoTile;
    const cx1 = Math.floor((camara.x + medioAncho - 0.001) / lado), cy1 = Math.floor((camara.y + medioAlto - 0.001) / lado);
    let n = 0;
    for (let cy = Math.floor((camara.y - medioAlto) / lado); cy <= cy1; cy++) {
      for (let cx = Math.floor((camara.x - medioAncho) / lado); cx <= cx1; cx++) {
        if (mapa.indiceChunk(0, cx, cy) < 0) n++;
      }
    }
    return n;
  }

  return {
    ...base,

    actualizar(dt) {
      if (automatico && dt > 0) {
        tiempo += dt;
        camara.mover(-VELOCIDAD_AUTOMATICA * dt * Math.cos(tiempo / 7), -VELOCIDAD_AUTOMATICA * dt * Math.sin(tiempo / 11));
      }
      base.actualizar(dt);
      gestor.actualizar();

      huecos = contarHuecos();
      if (huecos > huecosMaximos) huecosMaximos = huecos;
      desdeInforme += dt;
      if (desdeInforme >= 0.25 || dt === 0) {
        desdeInforme = 0;
        const e = gestor.estado;
        informar(`Chunks: ${e.cargados} residentes (tope ${MAXIMO_CHUNKS}) · ${e.cargando} cargando · ${e.pendientes} en cola · `
          + `${e.fallidos} fallidos · ${generador.generados} generados · huecos en pantalla: ${huecos} (máximo ${huecosMaximos}) · `
          + `tile ${Math.floor(camara.x / 16)}, ${Math.floor(camara.y / 16)}`);
      }
    },

    destruir,
  };
}
