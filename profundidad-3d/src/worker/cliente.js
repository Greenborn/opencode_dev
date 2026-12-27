// Cliente del worker. Tarea T15 de PLAN_PROFUNDIDAD_3D.md.
import { ErrorProfundidad } from '../nucleo/errores.js';

function crearWorkerPorDefecto() {
  // La URL va escrita aquí para que los empaquetadores (Vite) detecten el archivo del worker.
  return new Worker(new URL('./profundidad.worker.js', import.meta.url), { type: 'module' });
}

// Copia los píxeles para transferir la copia: la imagen del llamador queda utilizable. Lo que no sea una imagen
// RGBA viaja tal cual (postMessage lo clona) y lo rechaza procesarPar dentro del worker.
function copiar(imagen, transferibles) {
  if (imagen === null || typeof imagen !== 'object' || !(imagen.datos instanceof Uint8ClampedArray)) return imagen;
  const datos = imagen.datos.slice();
  transferibles.push(datos.buffer);
  return { ancho: imagen.ancho, alto: imagen.alto, datos };
}

// Qué parte del mensaje rechaza el algoritmo de clonado, o null si todas se pueden clonar.
function claveNoClonable(mensaje) {
  for (const clave of ['opciones', 'izquierda', 'derecha']) {
    try {
      structuredClone(mensaje[clave]);
    } catch (error) {
      console.error(`[profundidad-3d] ${clave} no se puede enviar al worker`, error);
      return clave;
    }
  }
  return null;
}

/**
 * Procesa pares en un worker, de a uno por vez. El worker se crea en la primera llamada y se reutiliza; se descarta
 * al cancelar o si falla, y la llamada siguiente crea otro.
 * @param {{crearWorker?:(()=>Worker)|null}} [opciones] crearWorker reemplaza la creación por defecto del worker
 * @returns {{procesar:(izquierda, derecha, opciones, extra?:{alProgresar?:Function|null, senal?:AbortSignal|null})=>Promise<Object>, destruir:()=>void}}
 * procesar rechaza con OCUPADO, CANCELADO, WORKER_FALLIDO o el código de procesarPar. Después de destruir rechaza
 * siempre con CANCELADO. Si un argumento no se puede clonar (por ejemplo, un `reactive` de Vue) rechaza con
 * OPCION_INVALIDA y `detalle.clave` ('opciones', 'izquierda' o 'derecha'); el worker se conserva.
 */
export function crearProcesador({ crearWorker = null } = {}) {
  const fabrica = crearWorker === null ? crearWorkerPorDefecto : crearWorker;
  let worker = null;
  let pendiente = null;   // { id, resolver, rechazar, alProgresar, senal, alAbortar }
  let ultimoId = 0;
  let destruido = false;

  function descartarWorker() {
    if (worker === null) return;
    worker.onmessage = null;
    worker.onerror = null;
    worker.onmessageerror = null;
    worker.terminate();
    worker = null;
  }

  // Saca la llamada en curso (o null) para resolverla o rechazarla una sola vez.
  function cerrar() {
    const actual = pendiente;
    if (actual === null) return null;
    pendiente = null;
    if (actual.senal !== null) actual.senal.removeEventListener('abort', actual.alAbortar);
    return actual;
  }

  function rechazarPendiente(codigo, mensaje, detalle = null) {
    const actual = cerrar();
    if (actual !== null) actual.rechazar(new ErrorProfundidad(codigo, mensaje, detalle));
  }

  function fallar(mensaje, evento) {
    console.error(`[profundidad-3d] ${mensaje}`, evento);
    descartarWorker();
    const detalle = evento && typeof evento.message === 'string' ? evento.message : null;
    rechazarPendiente('WORKER_FALLIDO', mensaje, detalle);
  }

  function recibir({ data }) {
    if (pendiente === null || data.id !== pendiente.id) return;
    if (data.tipo === 'progreso') {
      if (pendiente.alProgresar === null) return;
      try {
        pendiente.alProgresar({ etapa: data.etapa, fraccion: data.fraccion });
      } catch (error) {
        // El fallo es del aviso de progreso del llamador: se registra y el proceso sigue.
        console.error('[profundidad-3d] alProgresar lanzó un error', error);
      }
    } else if (data.tipo === 'resultado') {
      cerrar().resolver(data.resultado);
    } else if (data.tipo === 'error') {
      // data.mensaje ya trae el prefijo del paquete, que ErrorProfundidad vuelve a poner.
      rechazarPendiente(data.codigo, data.mensaje.replace(/^\[profundidad-3d\] /, ''), data.detalle);
    } else {
      fallar(`respuesta desconocida del worker: ${data.tipo}`, data);
    }
  }

  function obtenerWorker() {
    if (worker !== null) return worker;
    worker = fabrica();
    worker.onmessage = recibir;
    worker.onerror = evento => fallar('el worker falló', evento);
    worker.onmessageerror = evento => fallar('no se pudo leer un mensaje del worker', evento);
    return worker;
  }

  function procesar(izquierda, derecha, opciones, { alProgresar = null, senal = null } = {}) {
    return new Promise((resolver, rechazar) => {
      if (destruido) throw new ErrorProfundidad('CANCELADO', 'el procesador ya fue destruido');
      if (pendiente !== null) throw new ErrorProfundidad('OCUPADO', 'ya hay un par en proceso');
      if (senal !== null && senal.aborted) throw new ErrorProfundidad('CANCELADO', 'proceso cancelado');

      const id = ++ultimoId;
      const alAbortar = () => {
        descartarWorker();
        rechazarPendiente('CANCELADO', 'proceso cancelado');
      };
      pendiente = { id, resolver, rechazar, alProgresar, senal, alAbortar };
      if (senal !== null) senal.addEventListener('abort', alAbortar, { once: true });
      let mensaje = null;
      try {
        const transferibles = [];
        mensaje = { id, izquierda: copiar(izquierda, transferibles), derecha: copiar(derecha, transferibles), opciones };
        obtenerWorker().postMessage(mensaje, transferibles);
      } catch (error) {
        // postMessage lanza DataCloneError por los datos del llamador: el worker sigue sano.
        const clave = error.name === 'DataCloneError' && mensaje !== null ? claveNoClonable(mensaje) : null;
        if (clave === null) {
          fallar('no se pudo enviar el par al worker', error);
          return;
        }
        rechazarPendiente('OPCION_INVALIDA', `${clave} no se puede enviar al worker: pasá datos planos, sin funciones ni proxies`, { clave });
      }
    });
  }

  function destruir() {
    destruido = true;
    descartarWorker();
    rechazarPendiente('CANCELADO', 'el procesador fue destruido');
  }

  return { procesar, destruir };
}
