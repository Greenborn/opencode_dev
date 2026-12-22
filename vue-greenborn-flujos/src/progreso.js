// Reducer puro del progreso de ejecuciones. Cada operación devuelve una lista nueva (inmutable).

export const ESTADOS_PASO_TERMINADO = ['ok', 'error', 'omitido', 'cancelado'];

function conPaso(pasos, orden, cambios) {
  const existe = pasos.some((p) => p.orden === orden);
  if (!existe) {
    return [...pasos, { orden, nodo_id: cambios.nodo_id ?? null, estado: 'pendiente', salida: '', ...cambios }]
      .sort((a, b) => a.orden - b.orden);
  }
  return pasos.map((p) => (p.orden === orden ? { ...p, ...cambios } : p));
}

function conEjecucion(lista, ejecucionId, transformar) {
  return lista.map((e) => (e.ejecucion_id === ejecucionId ? transformar(e) : e));
}

/** Normaliza una ejecución que llega de GET /ejecuciones/en-curso. */
export function normalizarEnCurso(ejecucion) {
  return {
    ejecucion_id: ejecucion.ejecucion_id,
    flujo_id: ejecucion.flujo_id,
    flujo_nombre: ejecucion.flujo_nombre,
    total_pasos: ejecucion.total_pasos,
    paso_actual: ejecucion.paso_actual ?? null,
    estado: 'en_curso',
    error: null,
    pasos: (ejecucion.pasos ?? []).map((p) => ({ ...p, salida: p.salida ?? '' })),
  };
}

/**
 * Combina la respuesta de en-curso con lo que ya llegó por socket. Gana lo más reciente de la respuesta.
 */
export function mezclarEnCurso(listaActual, respuesta) {
  const nuevas = respuesta.map(normalizarEnCurso);
  const ids = new Set(nuevas.map((e) => e.ejecucion_id));
  return [...nuevas, ...listaActual.filter((e) => !ids.has(e.ejecucion_id))];
}

/**
 * Aplica un evento `flujos:ejecucion:*` sobre la lista de ejecuciones en curso.
 * @param {object[]} lista
 * @param {string} evento
 * @param {object} payload
 */
export function aplicarEvento(lista, evento, payload) {
  switch (evento) {
    case 'flujos:ejecucion:inicio': {
      if (lista.some((e) => e.ejecucion_id === payload.ejecucion_id)) return lista;
      return [...lista, normalizarEnCurso({ ...payload, paso_actual: null, pasos: [] })];
    }
    case 'flujos:ejecucion:paso':
      return conEjecucion(lista, payload.ejecucion_id, (e) => ({
        ...e,
        paso_actual: payload.estado === 'en_curso' ? payload.orden : e.paso_actual,
        pasos: conPaso(e.pasos, payload.orden, { nodo_id: payload.nodo_id, estado: payload.estado }),
      }));
    case 'flujos:ejecucion:salida':
      return conEjecucion(lista, payload.ejecucion_id, (e) => {
        const actual = e.pasos.find((p) => p.orden === payload.orden);
        const previa = actual ? actual.salida : '';
        return {
          ...e,
          pasos: conPaso(e.pasos, payload.orden, { nodo_id: payload.nodo_id, salida: previa + payload.fragmento }),
        };
      });
    case 'flujos:ejecucion:fin':
      return lista.filter((e) => e.ejecucion_id !== payload.ejecucion_id);
    default:
      return lista;
  }
}

/** Progreso calculado: pasos terminados sobre el total. */
export function calcularProgreso(ejecucion) {
  const total = ejecucion.total_pasos ?? 0;
  const terminados = (ejecucion.pasos ?? []).filter((p) => ESTADOS_PASO_TERMINADO.includes(p.estado)).length;
  const porcentaje = total > 0 ? Math.round((terminados / total) * 100) : 0;
  return { terminados, total, porcentaje };
}
