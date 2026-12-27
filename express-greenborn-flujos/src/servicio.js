// Lógica de negocio: CRUD de definiciones (tabla del host), lanzamiento, cancelación e historial.
import { ejecutarGrafo } from './ejecutor.js';
import { ErrorFlujos } from './errores.js';
import { ordenTopologico, subgrafoDesde, validarGrafo } from './validador.js';

const ahora = () => new Date();
const ORDENABLES = ['id', 'nombre', 'activo', 'updated_at'];
const ESTADOS_EJECUCION = ['en_curso', 'completado', 'error', 'cancelado'];

function parsearGrafo(texto) {
  if (texto === null || texto === undefined) return { version: 1, nodos: [], conexiones: [] };
  return typeof texto === 'string' ? JSON.parse(texto) : texto;
}

// Resumen para listados: sin el grafo completo, con la cantidad de nodos.
function resumenFlujo(fila) {
  const grafo = parsearGrafo(fila.grafo);
  const { grafo: _descartado, ...resto } = fila;
  return { ...resto, activo: Boolean(fila.activo), cantidad_nodos: Array.isArray(grafo.nodos) ? grafo.nodos.length : 0 };
}

function publicarFlujo(fila) {
  return { ...fila, activo: Boolean(fila.activo), grafo: parsearGrafo(fila.grafo) };
}

function validarDatosFlujo(datos, { comandosPermitidos, nodosPersonalizados }) {
  const errores = [];
  if (typeof datos.nombre !== 'string' || !datos.nombre.trim() || datos.nombre.trim().length > 150) {
    errores.push('El nombre es obligatorio (máximo 150 caracteres)');
  }
  if (datos.descripcion !== undefined && datos.descripcion !== null
    && (typeof datos.descripcion !== 'string' || datos.descripcion.length > 2000)) {
    errores.push('La descripción debe ser texto de hasta 2000 caracteres');
  }
  if (datos.activo !== undefined && typeof datos.activo !== 'boolean') {
    errores.push('activo debe ser booleano');
  }
  const resultadoGrafo = validarGrafo(datos.grafo, { comandosPermitidos, nodosPersonalizados });
  errores.push(...resultadoGrafo.errores);
  if (errores.length > 0) throw new ErrorFlujos(400, 'Los datos del flujo no son válidos', errores);
}

function paginar(valor, defecto, maximo) {
  const n = Number.parseInt(valor, 10);
  if (!Number.isInteger(n) || n < 1) return defecto;
  return Math.min(n, maximo);
}

/**
 * @param {object} p
 * @param {import('knex').Knex} p.db
 * @param {string} p.tabla tabla de definiciones (host)
 * @param {{ ejecuciones: string, pasos: string }} p.nombres tablas de ejecuciones
 * @param {object} p.opciones timeoutPasoMs, maxSalidaBytes, maxEjecucionesConcurrentes, comandosPermitidos
 * @param {object} p.emisor de crearEmisorProgreso
 * @param {object} p.logger
 */
export function crearServicio({ db, tabla, nombres, opciones, emisor, logger }) {
  // Una entrada por flujo en ejecución. Se reserva antes de cualquier await para evitar carreras.
  const activos = new Map();
  // Disparos del host que esperan a que se libere el flujo o un lugar de ejecución.
  const cola = [];
  const MAX_COLA = 100;

  const puedeLanzar = (flujoId) => !activos.has(flujoId) && activos.size < opciones.maxEjecucionesConcurrentes;

  async function lanzarEnCola({ flujoId, destino }) {
    try {
      await lanzarEjecucion(flujoId, null, destino);
    } catch (err) {
      // Otro lanzamiento ganó el lugar: vuelve a la cola. El resto (desactivado, borrado) se descarta.
      if (!puedeLanzar(flujoId)) cola.unshift({ flujoId, destino });
      else logger.warn(`[flujos] Disparo descartado del flujo ${flujoId}: ${err.message}`);
    }
  }

  /** Disparo desde código del host: lanza ya o deja en cola. Devuelve false si la cola está llena. */
  async function disparar(flujoId, nodoId, { variables = {}, disparo = 'externo' } = {}) {
    const pedido = { flujoId, destino: { nodoId, variables, disparo } };
    if (puedeLanzar(flujoId)) {
      await lanzarEnCola(pedido);
      return true;
    }
    if (cola.length >= MAX_COLA) {
      logger.warn(`[flujos] Cola de disparos llena: se descarta uno del flujo ${flujoId}`);
      return false;
    }
    cola.push(pedido);
    return true;
  }

  function liberar(flujoId) {
    activos.delete(flujoId);
    const i = cola.findIndex((p) => puedeLanzar(p.flujoId));
    if (i >= 0) lanzarEnCola(cola.splice(i, 1)[0]);
  }

  async function obtenerFilaFlujo(id) {
    const fila = await db(tabla).where({ id }).first();
    if (!fila) throw new ErrorFlujos(404, 'El flujo no existe');
    return fila;
  }

  function exigirSinEjecucion(flujoId) {
    if (activos.has(flujoId)) {
      throw new ErrorFlujos(409, 'El flujo tiene una ejecución en curso');
    }
  }

  async function listarFlujos({ page, pageSize, search, sortField, sortOrder }) {
    const pagina = paginar(page, 1, 100000);
    const tamanio = paginar(pageSize, 20, 200);
    const campo = ORDENABLES.includes(sortField) ? sortField : 'id';
    const orden = sortOrder === 'desc' ? 'desc' : 'asc';
    const base = () => {
      const q = db(tabla);
      if (typeof search === 'string' && search.trim()) q.where('nombre', 'like', `%${search.trim()}%`);
      return q;
    };
    const [{ total }] = await base().count({ total: '*' });
    const filas = await base().orderBy(campo, orden).limit(tamanio).offset((pagina - 1) * tamanio);
    return {
      data: filas.map(resumenFlujo),
      page: pagina,
      pageSize: tamanio,
      total: Number(total),
    };
  }

  async function obtenerFlujo(id) {
    return publicarFlujo(await obtenerFilaFlujo(id));
  }

  async function crearFlujo(datos) {
    validarDatosFlujo(datos, opciones);
    const fecha = ahora();
    const [id] = await db(tabla).insert({
      nombre: datos.nombre.trim(),
      descripcion: datos.descripcion ?? null,
      grafo: JSON.stringify(datos.grafo),
      activo: datos.activo === true,
      updated_at: fecha,
    });
    return obtenerFlujo(id);
  }

  async function editarFlujo(id, datos) {
    await obtenerFilaFlujo(id);
    exigirSinEjecucion(id);
    validarDatosFlujo(datos, opciones);
    await db(tabla).where({ id }).update({
      nombre: datos.nombre.trim(),
      descripcion: datos.descripcion ?? null,
      grafo: JSON.stringify(datos.grafo),
      ...(datos.activo === undefined ? {} : { activo: datos.activo === true }),
      updated_at: ahora(),
    });
    return obtenerFlujo(id);
  }

  async function eliminarFlujo(id) {
    await obtenerFilaFlujo(id);
    exigirSinEjecucion(id);
    await db(tabla).where({ id }).del();
  }

  async function cambiarActivo(id, activo) {
    if (typeof activo !== 'boolean') throw new ErrorFlujos(400, 'activo debe ser booleano');
    await obtenerFilaFlujo(id);
    await db(tabla).where({ id }).update({ activo, updated_at: ahora() });
    return obtenerFlujo(id);
  }

  function entradaEnCurso(ejecucionId) {
    for (const entrada of activos.values()) {
      if (entrada.ejecucion_id === ejecucionId) return entrada;
    }
    return null;
  }

  /**
   * Lanza una ejecución del flujo guardado.
   * @param {number} flujoId
   * @param {number|null} usuarioId
   * @param {{ nodoId?: string|null }} [destino] si viene nodoId, dispara desde ese nodo de tipo disparo:
   *   ejecuta solo el nodo y lo alcanzable por sus conexiones.
   */
  async function lanzarEjecucion(flujoId, usuarioId, { nodoId = null, variables = {}, disparo = null } = {}) {
    const fila = await obtenerFilaFlujo(flujoId);
    if (!fila.activo) throw new ErrorFlujos(409, 'El flujo está desactivado');
    exigirSinEjecucion(flujoId);
    if (activos.size >= opciones.maxEjecucionesConcurrentes) {
      throw new ErrorFlujos(409, 'Hay demasiadas ejecuciones en curso');
    }
    const grafoCompleto = parsearGrafo(fila.grafo);
    const validacion = validarGrafo(grafoCompleto, opciones);
    if (!validacion.ok) throw new ErrorFlujos(400, 'El grafo del flujo no es válido', validacion.errores);

    let grafo = grafoCompleto;
    if (nodoId !== null) {
      const nodo = grafoCompleto.nodos.find((n) => n.id === nodoId);
      if (!nodo) throw new ErrorFlujos(404, 'El nodo no existe en el flujo');
      if (nodo.tipo !== 'disparo' && !opciones.nodosPersonalizados[nodo.tipo]?.disparador) throw new ErrorFlujos(400, 'Solo se puede disparar desde un nodo de tipo disparo');
      grafo = subgrafoDesde(grafoCompleto, nodoId);
    }

    const orden = ordenTopologico(grafo);
    const entrada = {
      flujo_id: flujoId,
      flujo_nombre: fila.nombre,
      ejecucion_id: null,
      total_pasos: orden.length,
      paso_actual: null,
      pasos: orden.map((nodo, i) => ({
        orden: i, nodo_id: nodo.id, tipo: nodo.tipo, estado: 'pendiente', salida: null, codigo_salida: null,
      })),
      controller: new AbortController(),
    };
    activos.set(flujoId, entrada);

    try {
      const [ejecucionId] = await db(nombres.ejecuciones).insert({
        flujo_id: flujoId,
        flujo_nombre: fila.nombre.slice(0, 150),
        estado: 'en_curso',
        disparo: disparo ?? (nodoId === null ? 'manual' : 'nodo'),
        nodo_inicio_id: nodoId,
        usuario_id: usuarioId,
        iniciado_en: ahora(),
        paso_actual: null,
        total_pasos: orden.length,
      });
      entrada.ejecucion_id = ejecucionId;
      if (orden.length > 0) {
        await db(nombres.pasos).insert(orden.map((nodo, i) => ({
          ejecucion_id: ejecucionId, nodo_id: nodo.id, orden: i, tipo: nodo.tipo, estado: 'pendiente',
        })));
      }
    } catch (err) {
      activos.delete(flujoId);
      throw err;
    }

    emisor.inicio({
      ejecucion_id: entrada.ejecucion_id, flujo_id: flujoId, flujo_nombre: entrada.flujo_nombre, total_pasos: entrada.total_pasos,
    });
    correrEjecucion(entrada, grafo, variables).catch(async (err) => {
      logger.error('[flujos] Falló la ejecución', err);
      await db(nombres.ejecuciones).where({ id: entrada.ejecucion_id }).update({
        estado: 'error', error: 'Error interno del motor', terminado_en: ahora(),
      });
      emisor.fin(entrada.ejecucion_id, { ejecucion_id: entrada.ejecucion_id, estado: 'error', error: 'Error interno del motor' });
      liberar(flujoId);
    });
    return entrada.ejecucion_id;
  }

  async function correrEjecucion(entrada, grafo, variables) {
    const ejecucionId = entrada.ejecucion_id;
    const resultado = await ejecutarGrafo({
      grafo,
      variables,
      timeoutPasoMs: opciones.timeoutPasoMs,
      maxSalidaBytes: opciones.maxSalidaBytes,
      signal: entrada.controller.signal,
      nodosPersonalizados: opciones.nodosPersonalizados,
      onEvento: async (evento) => {
        if (evento.tipo === 'salida') {
          emisor.salida(ejecucionId, evento.nodo_id, evento.orden, evento.fragmento);
          entrada.pasos[evento.orden].salida = (entrada.pasos[evento.orden].salida ?? '') + evento.fragmento;
          return;
        }
        const paso = evento.paso;
        entrada.pasos[paso.orden] = { ...entrada.pasos[paso.orden], ...paso };
        if (paso.estado === 'en_curso') entrada.paso_actual = paso.orden;
        await db(nombres.pasos).where({ ejecucion_id: ejecucionId, orden: paso.orden }).update({
          estado: paso.estado,
          salida: paso.salida,
          codigo_salida: paso.codigo_salida,
          iniciado_en: paso.iniciado_en,
          terminado_en: paso.terminado_en,
        });
        await db(nombres.ejecuciones).where({ id: ejecucionId }).update({ paso_actual: entrada.paso_actual });
        emisor.paso({ ejecucion_id: ejecucionId, orden: paso.orden, nodo_id: paso.nodo_id, estado: paso.estado });
      },
    });
    const terminado = ahora();
    await db(nombres.ejecuciones).where({ id: ejecucionId }).update({
      estado: resultado.estado, error: resultado.error, terminado_en: terminado, paso_actual: null,
    });
    emisor.fin(ejecucionId, { ejecucion_id: ejecucionId, estado: resultado.estado, error: resultado.error });
    liberar(entrada.flujo_id);
  }

  function cancelarEjecucion(ejecucionId) {
    const entrada = entradaEnCurso(ejecucionId);
    if (!entrada) throw new ErrorFlujos(404, 'La ejecución no está en curso');
    entrada.controller.abort();
    return { ejecucion_id: ejecucionId, cancelacion: 'solicitada' };
  }

  function enCurso() {
    return [...activos.values()]
      .filter((e) => e.ejecucion_id !== null)
      .map((e) => ({
        ejecucion_id: e.ejecucion_id,
        flujo_id: e.flujo_id,
        flujo_nombre: e.flujo_nombre,
        total_pasos: e.total_pasos,
        paso_actual: e.paso_actual,
        pasos: e.pasos.map((p) => ({ ...p })),
      }));
  }

  async function listarEjecuciones({ flujoId, estado, page, pageSize }) {
    const pagina = paginar(page, 1, 100000);
    const tamanio = paginar(pageSize, 20, 200);
    const base = () => {
      const q = db(nombres.ejecuciones);
      if (flujoId !== undefined) q.where({ flujo_id: flujoId });
      if (ESTADOS_EJECUCION.includes(estado)) q.where({ estado });
      return q;
    };
    const [{ total }] = await base().count({ total: '*' });
    const filas = await base().orderBy('id', 'desc').limit(tamanio).offset((pagina - 1) * tamanio);
    return { data: filas, page: pagina, pageSize: tamanio, total: Number(total) };
  }

  async function obtenerEjecucion(ejecucionId) {
    const ejecucion = await db(nombres.ejecuciones).where({ id: ejecucionId }).first();
    if (!ejecucion) throw new ErrorFlujos(404, 'La ejecución no existe');
    const pasos = await db(nombres.pasos).where({ ejecucion_id: ejecucionId }).orderBy('orden', 'asc');
    return { ...ejecucion, pasos };
  }

  // Ejecuciones que quedaron en curso por un reinicio del server: se marcan como error (no se reanudan).
  async function recuperarHuerfanas() {
    const huerfanas = await db(nombres.ejecuciones).where({ estado: 'en_curso' }).select('id');
    if (huerfanas.length === 0) return 0;
    const ids = huerfanas.map((f) => f.id);
    await db(nombres.pasos).whereIn('ejecucion_id', ids).where({ estado: 'en_curso' })
      .update({ estado: 'error', terminado_en: ahora() });
    await db(nombres.pasos).whereIn('ejecucion_id', ids).where({ estado: 'pendiente' })
      .update({ estado: 'omitido' });
    await db(nombres.ejecuciones).whereIn('id', ids).update({
      estado: 'error', error: 'interrumpida por reinicio', terminado_en: ahora(), paso_actual: null,
    });
    return ids.length;
  }

  return {
    listarFlujos, obtenerFlujo, crearFlujo, editarFlujo, eliminarFlujo, cambiarActivo,
    lanzarEjecucion, disparar, cancelarEjecucion, enCurso, listarEjecuciones, obtenerEjecucion,
    recuperarHuerfanas,
  };
}
