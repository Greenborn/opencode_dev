// Backend falso para la demo: flujos en memoria y ejecuciones simuladas que emiten progreso por un socket falso.
const flujos = [
  {
    id: 1, nombre: 'Backup de logs', descripcion: 'Copia los logs y los comprime', activo: true, updated_at: new Date().toISOString(),
    grafo: {
      version: 1,
      nodos: [
        { id: 'pausa', tipo: 'espera', x: 60, y: 60, entradas: [{ id: 'entrada', nombre: 'Entrada' }], salidas: [{ id: 'salida', nombre: 'Salida' }], datos: { titulo: 'Espera', segundos: 2 } },
        { id: 'listar', tipo: 'comando', x: 320, y: 60, entradas: [{ id: 'entrada', nombre: 'Entrada' }], salidas: [{ id: 'salida', nombre: 'Salida' }], datos: { titulo: 'Comando', ejecutable: 'ls', argumentos: ['-la'] } },
      ],
      conexiones: [{ id: 'c1', origen: { nodo: 'pausa', puerto: 'salida' }, destino: { nodo: 'listar', puerto: 'entrada' } }],
    },
  },
  {
    id: 2, nombre: 'Flujo desactivado', descripcion: '', activo: false, updated_at: new Date().toISOString(),
    grafo: { version: 1, nodos: [], conexiones: [] },
  },
];
const ejecuciones = [];
let siguienteId = 1;
const emisor = { listeners: new Map() };

export const socketFalso = {
  on(evento, fn) {
    if (!emisor.listeners.has(evento)) emisor.listeners.set(evento, new Set());
    emisor.listeners.get(evento).add(fn);
  },
  off(evento, fn) {
    emisor.listeners.get(evento)?.delete(fn);
  },
};

function emitir(evento, payload) {
  for (const fn of emisor.listeners.get(evento) ?? []) fn(payload);
}

function simularEjecucion(flujo) {
  const id = siguienteId;
  siguienteId += 1;
  const nodos = flujo.grafo.nodos;
  const ejec = {
    id, flujo_id: flujo.id, flujo_nombre: flujo.nombre, estado: 'en_curso', disparo: 'manual', usuario_id: 1,
    iniciado_en: new Date().toISOString(), terminado_en: null, total_pasos: nodos.length, paso_actual: null, error: null,
    pasos: nodos.map((n, i) => ({ orden: i, nodo_id: n.id, tipo: n.tipo, estado: 'pendiente', salida: null, codigo_salida: null })),
  };
  ejecuciones.push(ejec);
  emitir('flujos:ejecucion:inicio', { ejecucion_id: id, flujo_id: flujo.id, flujo_nombre: flujo.nombre, total_pasos: nodos.length });
  let i = 0;
  const siguientePaso = () => {
    if (i >= nodos.length) {
      ejec.estado = 'completado';
      ejec.terminado_en = new Date().toISOString();
      emitir('flujos:ejecucion:fin', { ejecucion_id: id, estado: 'completado', error: null });
      return;
    }
    const paso = ejec.pasos[i];
    const nodo = nodos[i];
    paso.estado = 'en_curso';
    paso.iniciado_en = new Date().toISOString();
    ejec.paso_actual = i;
    emitir('flujos:ejecucion:paso', { ejecucion_id: id, orden: i, nodo_id: nodo.id, estado: 'en_curso' });
    const duracion = nodo.tipo === 'espera' ? nodo.datos.segundos * 1000 : 900;
    const fragmentos = nodo.tipo === 'comando' ? ['total 8\n', 'app.log\n', 'error.log\n'] : [];
    let f = 0;
    const tick = setInterval(() => {
      if (f < fragmentos.length) {
        paso.salida = (paso.salida ?? '') + fragmentos[f];
        emitir('flujos:ejecucion:salida', { ejecucion_id: id, nodo_id: nodo.id, orden: i, fragmento: fragmentos[f] });
        f += 1;
      }
    }, 250);
    setTimeout(() => {
      clearInterval(tick);
      paso.estado = 'ok';
      paso.codigo_salida = nodo.tipo === 'comando' ? 0 : null;
      paso.terminado_en = new Date().toISOString();
      emitir('flujos:ejecucion:paso', { ejecucion_id: id, orden: i, nodo_id: nodo.id, estado: 'ok' });
      i += 1;
      siguientePaso();
    }, duracion);
  };
  siguientePaso();
  return id;
}

function respuesta(data, extra = {}) {
  return { status: true, data, ...extra };
}

export const apiFalsa = {
  async request(metodo, ruta, extra = {}) {
    await new Promise((r) => setTimeout(r, 120));
    const cuerpo = extra.body;
    const partes = ruta.split('/').filter(Boolean);
    if (metodo === 'get' && ruta === '/') {
      return { status: true, data: flujos.map((f) => ({ id: f.id, nombre: f.nombre, descripcion: f.descripcion, activo: f.activo, updated_at: f.updated_at, cantidad_nodos: f.grafo.nodos.length })), total: flujos.length, page: 1, pageSize: 20 };
    }
    if (metodo === 'get' && ruta === '/ejecuciones/en-curso') {
      return respuesta(ejecuciones.filter((e) => e.estado === 'en_curso').map((e) => ({ ...e, ejecucion_id: e.id })));
    }
    if (metodo === 'get' && ruta === '/ejecuciones') {
      return { status: true, data: ejecuciones.map((e) => ({ ...e })).reverse(), total: ejecuciones.length, page: 1, pageSize: 20 };
    }
    if (metodo === 'get' && partes[0] === 'ejecuciones' && partes.length === 2) {
      return respuesta(ejecuciones.find((e) => e.id === Number(partes[1])));
    }
    if (metodo === 'get' && partes.length === 1) {
      return respuesta(flujos.find((f) => f.id === Number(partes[0])));
    }
    if (metodo === 'post' && partes.length === 2 && partes[1] === 'ejecuciones') {
      const flujo = flujos.find((f) => f.id === Number(partes[0]));
      if (!flujo.activo) return { status: false, message: 'El flujo está desactivado' };
      if (ejecuciones.some((e) => e.flujo_id === flujo.id && e.estado === 'en_curso')) {
        return { status: false, message: 'El flujo tiene una ejecución en curso' };
      }
      return { status: true, ejecucion_id: simularEjecucion(flujo) };
    }
    if (metodo === 'patch' && partes[1] === 'activo') {
      const flujo = flujos.find((f) => f.id === Number(partes[0]));
      flujo.activo = cuerpo.activo;
      return respuesta(flujo);
    }
    if (metodo === 'post' && partes[0] === 'ejecuciones' && partes[2] === 'cancelar') {
      const ej = ejecuciones.find((e) => e.id === Number(partes[1]));
      if (!ej || ej.estado !== 'en_curso') return { status: false, message: 'La ejecución no está en curso' };
      return respuesta({ ejecucion_id: ej.id, cancelacion: 'solicitada' });
    }
    if (metodo === 'post' && ruta === '/') {
      const nuevo = { id: flujos.length + 1, ...cuerpo, updated_at: new Date().toISOString() };
      flujos.push(nuevo);
      return respuesta(nuevo);
    }
    if (metodo === 'put') {
      const flujo = flujos.find((f) => f.id === Number(partes[0]));
      Object.assign(flujo, cuerpo);
      return respuesta(flujo);
    }
    if (metodo === 'delete') {
      flujos.splice(flujos.findIndex((f) => f.id === Number(partes[0])), 1);
      return respuesta(null);
    }
    return { status: false, message: `Ruta no simulada: ${metodo} ${ruta}` };
  },
};
