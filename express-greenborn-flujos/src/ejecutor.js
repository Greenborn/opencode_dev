// Ejecución secuencial de un grafo validado. Comandos con spawn sin shell.
import { spawn } from 'node:child_process';
import { cuerposDeCiclos, ordenTopologico, MAX_PROMPT_BYTES } from './validador.js';
import { evaluarCondicion, interpolar } from './variables.js';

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

const resultadoOk = (extra = {}) => ({ estado: 'ok', salida: null, codigo_salida: null, error: null, ...extra });
const resultadoError = (error) => ({ estado: 'error', salida: null, codigo_salida: null, error });

// Ejecuta un nodo que no es un ciclo. `valor` es lo que queda en la variable del nodo.
async function ejecutarNodo(nodo, opciones) {
  const { variables, nodosPersonalizados, onSalida } = opciones;
  if (nodo.tipo === 'espera') return esperar(nodo.datos.segundos, opciones.signal);
  // El disparo solo marca el inicio: su efecto es seguir por sus conexiones.
  if (nodo.tipo === 'disparo') return resultadoOk();
  if (nodo.tipo === 'comando') {
    const argumentos = nodo.datos.argumentos.map((a) => interpolar(a, variables));
    const resultado = await correrComando({ ejecutable: nodo.datos.ejecutable, argumentos }, opciones);
    return { ...resultado, valor: (resultado.salida ?? '').trim() };
  }
  if (Object.hasOwn(AGENTES, nodo.tipo)) {
    const entrada = interpolar(nodo.datos.prompt, variables);
    if (Buffer.byteLength(entrada, 'utf8') > MAX_PROMPT_BYTES) {
      return resultadoError(`El prompt con las variables reemplazadas supera los ${MAX_PROMPT_BYTES} bytes`);
    }
    const { ejecutable, argumentos } = AGENTES[nodo.tipo](nodo.datos.modelo);
    const resultado = await correrComando({ ejecutable, argumentos, entrada, soloStdout: true }, opciones);
    return { ...resultado, valor: (resultado.salida ?? '').trim() };
  }
  if (Object.hasOwn(nodosPersonalizados, nodo.tipo)) {
    const { disparador, ejecutar } = nodosPersonalizados[nodo.tipo];
    // Un disparador sin ejecutar propio solo marca el inicio; su variable la carga quien dispara.
    if (disparador && !ejecutar) return resultadoOk();
    try {
      const { valor, salida } = await ejecutar(nodo.datos, {
        signal: opciones.signal, interpolar: (texto) => interpolar(texto, variables),
      });
      const texto = salida ?? JSON.stringify(valor, null, 2) ?? '';
      if (texto) onSalida(texto);
      return resultadoOk({ valor });
    } catch (err) {
      return resultadoError(err.message);
    }
  }
  return resultadoError(`Tipo de nodo desconocido: ${nodo.tipo}`);
}

/**
 * Ejecuta los nodos del grafo en orden topológico, uno a la vez. Los ciclos (`para`, `mientras`)
 * repiten su cuerpo; cada nodo sigue siendo un único paso, que acumula la salida de sus iteraciones.
 * @param {object} p
 * @param {object} p.grafo grafo ya validado
 * @param {number} p.timeoutPasoMs
 * @param {number} p.maxSalidaBytes
 * @param {AbortSignal} p.signal cancelación
 * @param {object} [p.nodosPersonalizados] tipos de nodo del host: { tipo: { ejecutar(datos, { signal }) } }
 * @param {object} [p.variables] variables con las que arranca (ej. el evento que disparó el flujo)
 * @param {(evento: object) => Promise<void> | void} p.onEvento recibe { tipo: 'paso', paso } y { tipo: 'salida', nodo_id, orden, fragmento }
 * @returns {Promise<{ estado: 'completado'|'error'|'cancelado', error: string|null, pasos: object[] }>}
 */
export async function ejecutarGrafo({
  grafo, timeoutPasoMs, maxSalidaBytes, signal, onEvento, nodosPersonalizados = {}, variables: iniciales = {},
}) {
  const orden = ordenTopologico(grafo);
  if (orden === null) throw new Error('El grafo tiene ciclos');

  const pasos = orden.map((nodo, i) => ({
    orden: i, nodo_id: nodo.id, tipo: nodo.tipo, estado: 'pendiente',
    salida: null, codigo_salida: null, iniciado_en: null, terminado_en: null,
  }));
  const usados = pasos.map(() => 0);
  const cuerpos = cuerposDeCiclos(grafo);
  // Ciclo inmediato que contiene a cada nodo (el de cuerpo más chico), o null.
  const padre = new Map(orden.map((nodo) => [nodo.id, [...cuerpos]
    .filter(([, cuerpo]) => cuerpo.has(nodo.id))
    .sort((a, b) => a[1].size - b[1].size)[0]?.[0] ?? null]));
  const variables = Object.assign(Object.create(null), iniciales);
  let estadoFinal = 'completado';
  let errorFinal = null;

  const publicar = (paso) => onEvento({ tipo: 'paso', paso: { ...paso } });

  function escribir(i, texto) {
    const restante = maxSalidaBytes - usados[i];
    if (restante < 0) return;
    const buffer = Buffer.from(texto);
    let parte = texto;
    if (buffer.length > restante) {
      parte = buffer.subarray(0, restante).toString('utf8') + MARCA_TRUNCADO;
      usados[i] = maxSalidaBytes + 1;
    } else {
      usados[i] += buffer.length;
    }
    pasos[i].salida = (pasos[i].salida ?? '') + parte;
    onEvento({ tipo: 'salida', nodo_id: pasos[i].nodo_id, orden: i, fragmento: parte });
  }

  async function correrCiclo(nodo, i) {
    const { datos } = nodo;
    let elementos = null;
    if (nodo.tipo === 'para' && datos.modo === 'lista') {
      elementos = variables[datos.lista];
      if (!Array.isArray(elementos)) return resultadoError(`La variable "${datos.lista}" no es una lista`);
    }
    const total = nodo.tipo === 'para' ? elementos?.length ?? datos.veces : null;
    const nombre = datos.variable || (nodo.tipo === 'para' ? 'item' : '');
    let n = 0;
    for (;;) {
      if (signal.aborted) return { estado: 'cancelado', salida: null, codigo_salida: null, error: 'Ejecución cancelada' };
      if (total !== null && n >= total) break;
      if (nodo.tipo === 'mientras') {
        if (!evaluarCondicion(datos, variables)) break;
        if (n >= datos.maxIteraciones) return resultadoError(`El ciclo superó el máximo de ${datos.maxIteraciones} iteraciones`);
      }
      if (nombre) {
        variables[nombre] = nodo.tipo === 'para' ? (elementos ? elementos[n] : n + 1) : n + 1;
        variables[`${nombre}_indice`] = n + 1;
      }
      n += 1;
      if (!(await correrNivel(nodo.id, n))) return { estado: estadoFinal === 'cancelado' ? 'cancelado' : 'error', salida: null, codigo_salida: null, error: errorFinal };
    }
    escribir(i, `${n} iteraciones\n`);
    return resultadoOk();
  }

  // Corre los nodos cuyo ciclo inmediato es `ciclo`. Devuelve false si hay que detener todo.
  async function correrNivel(ciclo, iteracion) {
    for (let i = 0; i < orden.length; i += 1) {
      const nodo = orden[i];
      if (padre.get(nodo.id) !== ciclo) continue;
      if (signal.aborted) {
        estadoFinal = 'cancelado';
        return false;
      }
      const paso = pasos[i];
      paso.estado = 'en_curso';
      paso.iniciado_en ??= ahora();
      paso.terminado_en = null;
      await publicar(paso);

      let resultado;
      if (cuerpos.has(nodo.id)) {
        resultado = await correrCiclo(nodo, i);
      } else {
        if (iteracion !== null) escribir(i, `${paso.salida ? '\n' : ''}--- iteración ${iteracion} ---\n`);
        resultado = await ejecutarNodo(nodo, {
          timeoutPasoMs, maxSalidaBytes, signal, variables, nodosPersonalizados,
          onSalida: (fragmento) => escribir(i, fragmento),
        });
        if (resultado.estado === 'ok' && nodo.datos.variable && resultado.valor !== undefined) variables[nodo.datos.variable] = resultado.valor;
      }

      paso.estado = resultado.estado;
      paso.codigo_salida = resultado.codigo_salida;
      paso.terminado_en = ahora();
      await publicar(paso);

      if (resultado.estado !== 'ok') {
        estadoFinal = resultado.estado === 'cancelado' ? 'cancelado' : 'error';
        errorFinal = resultado.error ?? null;
        return false;
      }
    }
    return true;
  }

  await correrNivel(null, null);

  // Lo que no llegó a correr (por un error, una cancelación o un ciclo sin iteraciones) queda omitido.
  for (const paso of pasos) {
    if (paso.estado !== 'pendiente') continue;
    paso.estado = 'omitido';
    await publicar(paso);
  }

  return { estado: estadoFinal, error: errorFinal, pasos };
}
