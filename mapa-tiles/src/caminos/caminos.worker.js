// Worker de búsqueda de caminos. Protocolo en PLAN_MAPA_TILES.md, tarea T10.
// Entrada: { tipo: 'rejilla', x, y, ancho, alto, topologia, costos } · { tipo: 'buscar', id, ox, oy, dx, dy } · { tipo: 'cancelar', id }
// Salida: { tipo: 'camino', id, datos } (transferido) · { tipo: 'error', id, codigo, mensaje }
// Las búsquedas se encolan y se hace una por tarea, para que una cancelación llegue a las que todavía esperan.
import { ErrorMapaTiles } from '../nucleo/errores.js';
import { crearBuscador } from './astar.js';
import { crearRejilla } from './rejilla.js';

if (typeof self !== 'undefined' && typeof self.postMessage === 'function') {
  const cola = new Map();   // id → pedido, en orden de llegada
  let buscador = null, salida = null, canal = null;

  const informar = (id, error) => {
    console.error('[mapa-tiles] caminos.worker', error);
    const codigo = error instanceof ErrorMapaTiles ? error.codigo : 'OPCION_INVALIDA';
    self.postMessage({ tipo: 'error', id, codigo, mensaje: error.message });
  };

  const atender = () => {
    const { value } = cola.values().next();
    if (value !== undefined) {
      cola.delete(value.id);
      try {
        if (buscador === null) throw new ErrorMapaTiles('OPCION_INVALIDA', 'no hay una rejilla válida para buscar');
        const largo = buscador.buscar(value.ox, value.oy, value.dx, value.dy, salida);
        const datos = salida.slice(0, largo * 2);
        self.postMessage({ tipo: 'camino', id: value.id, datos }, [datos.buffer]);
      } catch (e) {
        informar(value.id, e);
      }
    }
    if (cola.size > 0) canal.port2.postMessage(null);
    else {
      canal.port1.close();
      canal = null;
    }
  };

  const programar = () => {
    if (canal !== null) return;
    canal = new MessageChannel();
    canal.port1.onmessage = atender;
    canal.port2.postMessage(null);
  };

  const cargar = ({ x, y, ancho, alto, topologia, costos }) => {
    // Sin rejilla válida no se busca sobre la anterior.
    buscador = null;
    const rejilla = crearRejilla({ x, y, ancho, alto, topologia });
    if (costos?.length !== ancho * alto) throw new ErrorMapaTiles('OPCION_INVALIDA', `costos no mide ${ancho} x ${alto} (${costos?.length})`);
    rejilla.costos = costos;
    buscador = crearBuscador({ rejilla });
    salida = new Int32Array(ancho * alto * 2);
  };

  self.onmessage = ({ data }) => {
    if (data.tipo === 'buscar') {
      cola.set(data.id, data);
      programar();
    } else if (data.tipo === 'cancelar') {
      cola.delete(data.id);
    } else if (data.tipo === 'rejilla') {
      // Las búsquedas anteriores a la rejilla se resuelven con la rejilla que veían.
      while (cola.size > 0) atender();
      try {
        cargar(data);
      } catch (e) {
        informar(null, e);
      }
    } else {
      informar(data.id ?? null, new ErrorMapaTiles('OPCION_INVALIDA', `mensaje desconocido: ${data.tipo}`));
    }
  };
}
