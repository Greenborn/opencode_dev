// Ejecución secuencial de un grafo validado. Comandos con spawn sin shell.
import { spawn } from 'node:child_process';
import { ordenTopologico } from './validador.js';

export const ESTADOS_PASO = ['pendiente', 'en_curso', 'ok', 'error', 'omitido', 'cancelado'];
export const MARCA_TRUNCADO = '\n[salida truncada]';

const ahora = () => new Date();

function esperar(segundos, signal) {
  return new Promise((resolve) => {
    if (signal.aborted) {
      resolve({ estado: 'cancelado', salida: null, codigo_salida: null, error: 'Ejecución cancelada' });
      return;
    }
    const alCancelar = () => {
      clearTimeout(timer);
      resolve({ estado: 'cancelado', salida: null, codigo_salida: null, error: 'Ejecución cancelada' });
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', alCancelar);
      resolve({ estado: 'ok', salida: null, codigo_salida: null, error: null });
    }, segundos * 1000);
    signal.addEventListener('abort', alCancelar, { once: true });
  });
}

// Argumentos fijos de los agentes. El prompt viaja por stdin (no por argv) y solo se registra stdout.
export const AGENTES = {
  'agente-claude': (modelo) => ({ ejecutable: 'claude', argumentos: ['-p', '--model', modelo] }),
  'agente-opencode': (modelo) => ({ ejecutable: 'opencode', argumentos: ['run', '-m', modelo] }),
};

function correrComando(datos, { timeoutPasoMs, maxSalidaBytes, signal, onSalida }) {
  return new Promise((resolve) => {
    let bytes = 0;
    let salida = '';
    let truncada = false;
    let motivo = null;
    let finalizado = false;
    let child = null;
    let errorTexto = '';

    const finalizar = (resultado) => {
      if (finalizado) return;
      finalizado = true;
      clearTimeout(timer);
      signal.removeEventListener('abort', alCancelar);
      resolve({ salida: salida === '' ? null : salida, codigo_salida: null, ...resultado });
    };

    const agregar = (chunk) => {
      if (truncada) return;
      const buffer = Buffer.from(chunk);
      const restante = maxSalidaBytes - bytes;
      const parte = buffer.length > restante ? buffer.subarray(0, Math.max(restante, 0)) : buffer;
      const texto = parte.toString('utf8');
      bytes += parte.length;
      salida += texto;
      if (texto.length > 0) onSalida(texto);
      if (buffer.length > restante) {
        truncada = true;
        salida += MARCA_TRUNCADO;
        onSalida(MARCA_TRUNCADO);
      }
    };

    const timer = setTimeout(() => {
      motivo = 'timeout';
      if (child) child.kill('SIGTERM');
    }, timeoutPasoMs);

    const alCancelar = () => {
      motivo = 'cancelado';
      if (child) child.kill('SIGTERM');
    };

    if (signal.aborted) {
      finalizar({ estado: 'cancelado', error: 'Ejecución cancelada' });
      return;
    }
    signal.addEventListener('abort', alCancelar, { once: true });

    try {
      child = spawn(datos.ejecutable, datos.argumentos, {
        shell: false,
        stdio: [datos.entrada === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'],
      });
    } catch (err) {
      finalizar({ estado: 'error', error: `No se pudo ejecutar "${datos.ejecutable}": ${err.message}` });
      return;
    }

    if (datos.entrada !== undefined) {
      child.stdin.on('error', () => {});
      child.stdin.end(datos.entrada, 'utf8');
    }
    child.stdout.on('data', agregar);
    // En agentes el stderr es ruido de la CLI (encabezados, avisos): no se registra como respuesta.
    child.stderr.on('data', (chunk) => {
      if (datos.soloStdout) errorTexto = (errorTexto + chunk.toString('utf8')).slice(-2000);
      else agregar(chunk);
    });
    child.on('error', (err) => {
      finalizar({ estado: 'error', error: `No se pudo ejecutar "${datos.ejecutable}": ${err.message}` });
    });
    child.on('close', (codigo) => {
      if (motivo === 'cancelado') {
        finalizar({ estado: 'cancelado', codigo_salida: codigo, error: 'Ejecución cancelada' });
      } else if (motivo === 'timeout') {
        finalizar({ estado: 'error', codigo_salida: codigo, error: `Tiempo de espera agotado (${timeoutPasoMs} ms)` });
      } else if (codigo === 0) {
        finalizar({ estado: 'ok', codigo_salida: 0, error: null });
      } else {
        const detalle = datos.soloStdout && errorTexto.trim() ? `: ${errorTexto.trim().slice(-300)}` : '';
        finalizar({ estado: 'error', codigo_salida: codigo, error: `El comando terminó con código ${codigo}${detalle}` });
      }
    });
  });
}

async function ejecutarNodo(nodo, opciones) {
  if (nodo.tipo === 'espera') return esperar(nodo.datos.segundos, opciones.signal);
  if (nodo.tipo === 'comando') return correrComando(nodo.datos, opciones);
  // El disparo solo marca el inicio: su efecto es seguir por sus conexiones.
  if (nodo.tipo === 'disparo') return { estado: 'ok', salida: null, codigo_salida: null, error: null };
  if (nodo.tipo in AGENTES) {
    const { ejecutable, argumentos } = AGENTES[nodo.tipo](nodo.datos.modelo);
    return correrComando({
      ejecutable, argumentos, entrada: nodo.datos.prompt, soloStdout: true,
    }, opciones);
  }
  return { estado: 'error', salida: null, codigo_salida: null, error: `Tipo de nodo desconocido: ${nodo.tipo}` };
}

/**
 * Ejecuta los nodos del grafo en orden topológico, uno a la vez.
 * @param {object} p
 * @param {object} p.grafo grafo ya validado
 * @param {number} p.timeoutPasoMs
 * @param {number} p.maxSalidaBytes
 * @param {AbortSignal} p.signal cancelación
 * @param {(evento: object) => Promise<void> | void} p.onEvento recibe { tipo: 'paso', paso } y { tipo: 'salida', nodo_id, orden, fragmento }
 * @returns {Promise<{ estado: 'completado'|'error'|'cancelado', error: string|null, pasos: object[] }>}
 */
export async function ejecutarGrafo({ grafo, timeoutPasoMs, maxSalidaBytes, signal, onEvento }) {
  const orden = ordenTopologico(grafo);
  if (orden === null) throw new Error('El grafo tiene ciclos');

  const pasos = [];
  let estadoFinal = 'completado';
  let errorFinal = null;

  for (let i = 0; i < orden.length; i += 1) {
    const nodo = orden[i];
    const paso = {
      orden: i, nodo_id: nodo.id, tipo: nodo.tipo, estado: 'pendiente',
      salida: null, codigo_salida: null, iniciado_en: null, terminado_en: null,
    };
    pasos.push(paso);

    if (estadoFinal !== 'completado' || signal.aborted) {
      if (signal.aborted && estadoFinal === 'completado') estadoFinal = 'cancelado';
      paso.estado = 'omitido';
      await onEvento({ tipo: 'paso', paso: { ...paso } });
      continue;
    }

    paso.estado = 'en_curso';
    paso.iniciado_en = ahora();
    await onEvento({ tipo: 'paso', paso: { ...paso } });

    const resultado = await ejecutarNodo(nodo, {
      timeoutPasoMs,
      maxSalidaBytes,
      signal,
      onSalida: (fragmento) => {
        onEvento({ tipo: 'salida', nodo_id: nodo.id, orden: i, fragmento });
      },
    });

    paso.estado = resultado.estado;
    paso.salida = resultado.salida;
    paso.codigo_salida = resultado.codigo_salida;
    paso.terminado_en = ahora();
    await onEvento({ tipo: 'paso', paso: { ...paso } });

    if (resultado.estado === 'ok') continue;
    estadoFinal = resultado.estado === 'cancelado' ? 'cancelado' : 'error';
    errorFinal = resultado.error ?? null;
  }

  return { estado: estadoFinal, error: errorFinal, pasos };
}
