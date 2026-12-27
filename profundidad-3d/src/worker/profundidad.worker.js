// Entrada del worker (PLAN_PROFUNDIDAD_3D.md, 5.10). Tarea T15.
// Recibe { id, izquierda, derecha, opciones }. Responde { id, tipo: 'progreso', etapa, fraccion },
// { id, tipo: 'resultado', resultado } o { id, tipo: 'error', codigo, mensaje, detalle }.
import { procesarPar } from '../procesar.js';

// Los buffers de todos los arreglos tipados del resultado, sin repetidos, para transferirlos sin copiar.
function juntarBuffers(valor, buffers) {
  if (ArrayBuffer.isView(valor)) buffers.add(valor.buffer);
  else if (valor !== null && typeof valor === 'object') for (const hijo of Object.values(valor)) juntarBuffers(hijo, buffers);
  return buffers;
}

function atender(alcance, { id, izquierda, derecha, opciones }) {
  try {
    const resultado = procesarPar(izquierda, derecha, opciones,
      ({ etapa, fraccion }) => alcance.postMessage({ id, tipo: 'progreso', etapa, fraccion }));
    alcance.postMessage({ id, tipo: 'resultado', resultado }, [...juntarBuffers(resultado, new Set())]);
  } catch (error) {
    console.error('[profundidad-3d] error en el worker', error);
    // Un error sin código no es del paquete (por ejemplo, un RangeError): se informa como fallo del worker.
    const propio = error.name === 'ErrorProfundidad';
    alcance.postMessage({
      id, tipo: 'error', codigo: propio ? error.codigo : 'WORKER_FALLIDO', mensaje: error.message,
      detalle: propio ? error.detalle : null,
    });
  }
}

// Fuera de un worker (Node, o la página) importar este archivo no hace nada.
if (typeof self !== 'undefined' && typeof self.document === 'undefined') {
  const alcance = self;
  alcance.onmessage = ({ data }) => atender(alcance, data);
}
