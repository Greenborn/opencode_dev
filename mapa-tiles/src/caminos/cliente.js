import { ErrorMapaTiles } from '../nucleo/errores.js';

/**
 * Búsquedas fuera del hilo principal. `crearWorker` devuelve un Worker del subpath `caminos/worker`.
 * `buscar(ox, oy, dx, dy, { senal })` resuelve un Int32Array de pares tx, ty (vacío si no hay camino) y envía antes la
 * rejilla si cambió su `version`. `actualizar()` la envía sin buscar. Si el worker falla o se destruye, se rechaza todo.
 */
export function crearBuscadorEnWorker({ crearWorker, rejilla }) {
  if (typeof crearWorker !== 'function') throw new ErrorMapaTiles('OPCION_INVALIDA', `crearWorker tiene que ser una función: ${crearWorker}`);
  if (typeof rejilla !== 'object' || rejilla === null) throw new ErrorMapaTiles('OPCION_INVALIDA', `crearBuscadorEnWorker: falta la rejilla (${rejilla})`);
  const worker = crearWorker();
  const pendientes = new Map();   // id → { resolver, rechazar, senal, alAbortar }
  let siguiente = 1;
  let enviada = null;             // version de la rejilla que tiene el worker
  let cierre = null;              // error con el que se rechaza todo, una vez cerrado

  function retirar(id) {
    const pedido = pendientes.get(id);
    if (pedido === undefined) return null;
    pendientes.delete(id);
    if (pedido.senal !== null) pedido.senal.removeEventListener('abort', pedido.alAbortar);
    return pedido;
  }

  function cerrar(error) {
    if (cierre !== null) return;
    cierre = error;
    for (const id of [...pendientes.keys()]) retirar(id).rechazar(error);
    worker.terminate();
  }

  function fallar(evento) {
    console.error('[mapa-tiles] falló el worker de caminos', evento);
    cerrar(new ErrorMapaTiles('OPCION_INVALIDA', `falló el worker de caminos: ${evento?.message}`));
  }

  worker.onerror = fallar;
  worker.onmessageerror = fallar;
  worker.onmessage = ({ data }) => {
    if (data.tipo === 'error' && data.id === null) {
      // Falló algo que no es una búsqueda (la rejilla): se reenvía en el próximo pedido.
      console.error('[mapa-tiles] error del worker de caminos', data.codigo, data.mensaje);
      enviada = null;
      return;
    }
    const pedido = retirar(data.id);
    if (pedido === null) return;   // cancelado antes de llegar la respuesta
    if (data.tipo === 'camino') pedido.resolver(data.datos);
    else {
      const error = new ErrorMapaTiles(data.codigo, data.mensaje);
      error.message = data.mensaje;   // ya trae el prefijo del paquete
      pedido.rechazar(error);
    }
  };

  function actualizar() {
    if (cierre !== null) throw cierre;
    if (rejilla.version === enviada) return;
    const costos = rejilla.costos.slice();
    worker.postMessage({
      tipo: 'rejilla', x: rejilla.x, y: rejilla.y, ancho: rejilla.ancho, alto: rejilla.alto, topologia: rejilla.topologia, costos,
    }, [costos.buffer]);
    enviada = rejilla.version;
  }

  return {
    actualizar,

    buscar(ox, oy, dx, dy, { senal = null } = {}) {
      return new Promise((resolver, rechazar) => {
        // Lo que se lance acá rechaza la promesa.
        if (senal !== null && senal.aborted) {
          rechazar(senal.reason);
          return;
        }
        actualizar();
        const id = siguiente++;
        const alAbortar = () => {
          retirar(id);
          worker.postMessage({ tipo: 'cancelar', id });
          rechazar(senal.reason);
        };
        worker.postMessage({ tipo: 'buscar', id, ox, oy, dx, dy });
        pendientes.set(id, { resolver, rechazar, senal, alAbortar });
        if (senal !== null) senal.addEventListener('abort', alAbortar, { once: true });
      });
    },

    destruir() {
      cerrar(new ErrorMapaTiles('OPCION_INVALIDA', 'el buscador en worker fue destruido'));
    },
  };
}
