import { randomUUID } from 'node:crypto';
import { rm } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { separarPath } from './archivos.js';
import { ErrorGrabacion } from './errores.js';

const ACTIVOS = ['en_cola', 'grabando'];

/** Cola en memoria con concurrencia limitada y borrado de archivos por antigüedad. */
export function crearTrabajos({ ejecutar, obtenerDirectorioSalida, concurrencia, maximoEnCola, maximoPorUsuario = null, retencionMs, logger }) {
  const trabajos = new Map();
  const cola = [];
  const enCurso = new Set();
  let cerrado = false;

  const borrarArchivo = (trabajo) =>
    trabajo.archivo
      ? rm(trabajo.archivo, { force: true }).catch((error) =>
          logger.error(`[canvas-recorder] No se pudo borrar ${trabajo.archivo}:`, error))
      : Promise.resolve();

  function programarBorrado(trabajo) {
    trabajo.vence = setTimeout(() => {
      trabajos.delete(trabajo.id);
      borrarArchivo(trabajo);
    }, retencionMs);
    trabajo.vence.unref();
  }

  async function correr(trabajo) {
    trabajo.estado = 'grabando';
    try {
      const destino = join(await obtenerDirectorioSalida(), `${trabajo.id}.${trabajo.opciones.formato}`);
      const resultado = await ejecutar(trabajo.opciones, {
        archivo: destino,
        signal: trabajo.control.signal,
        alProgresar: (progreso) => {
          trabajo.progreso = progreso;
        },
      });
      trabajo.archivo = destino;
      trabajo.resultado = resultado;
      trabajo.estado = 'lista';
      // Cancelado justo al terminar: nadie va a pedir el archivo.
      if (!trabajos.has(trabajo.id)) await borrarArchivo(trabajo);
    } catch (error) {
      trabajo.estado = error.codigo === 'CANCELADA' ? 'cancelada' : 'error';
      trabajo.error = error instanceof ErrorGrabacion
        ? { codigo: error.codigo, mensaje: error.mensajePublico }
        : { codigo: 'GRABACION_ERROR', mensaje: 'Falló la grabación' };
      if (trabajo.estado === 'error') logger.error(`[canvas-recorder] Falló la grabación ${trabajo.id}:`, error);
    }
    if (trabajos.has(trabajo.id)) programarBorrado(trabajo);
  }

  function despachar() {
    while (!cerrado && cola.length && enCurso.size < concurrencia) {
      const promesa = correr(cola.shift()).finally(() => {
        enCurso.delete(promesa);
        despachar();
      });
      enCurso.add(promesa);
    }
  }

  function obtener(id, usuarioId) {
    const trabajo = trabajos.get(id);
    // Un trabajo ajeno se informa igual que uno inexistente.
    if (!trabajo || trabajo.usuarioId !== usuarioId) {
      throw new ErrorGrabacion('GRABACION_NO_ENCONTRADA', 'La grabación no existe o ya venció', 404);
    }
    return trabajo;
  }

  return {
    crear(opciones, usuarioId) {
      if (cerrado) throw new ErrorGrabacion('GRABADOR_CERRADO', 'El grabador está cerrado', 503);
      if (cola.length >= maximoEnCola) {
        throw new ErrorGrabacion('COLA_LLENA', 'Hay demasiadas grabaciones en espera', 429);
      }
      if (maximoPorUsuario !== null) {
        const propios = [...trabajos.values()].filter((t) => t.usuarioId === usuarioId && ACTIVOS.includes(t.estado));
        if (propios.length >= maximoPorUsuario) {
          throw new ErrorGrabacion('COLA_LLENA', 'Ya tenés el máximo de grabaciones pendientes', 429);
        }
      }
      const trabajo = {
        id: randomUUID(), usuarioId, opciones, estado: 'en_cola', progreso: 0,
        archivo: null, resultado: null, error: null, control: new AbortController(), vence: null,
      };
      trabajos.set(trabajo.id, trabajo);
      cola.push(trabajo);
      despachar();
      return trabajo;
    },
    obtener,
    async eliminar(id, usuarioId) {
      const trabajo = obtener(id, usuarioId);
      trabajos.delete(id);
      clearTimeout(trabajo.vence);
      const posicion = cola.indexOf(trabajo);
      if (posicion !== -1) cola.splice(posicion, 1);
      if (ACTIVOS.includes(trabajo.estado)) trabajo.control.abort();
      await borrarArchivo(trabajo);
    },
    async cerrar() {
      cerrado = true;
      cola.length = 0;
      const todos = [...trabajos.values()];
      trabajos.clear();
      for (const trabajo of todos) {
        clearTimeout(trabajo.vence);
        trabajo.control.abort();
      }
      await Promise.all(enCurso);
      await Promise.all(todos.map(borrarArchivo));
    },
  };
}

/** Vista pública de un trabajo: no expone rutas del servidor ni el usuario. */
export function serializarTrabajo({ id, estado, progreso, resultado, error, opciones }) {
  const datos = { id, estado, progreso, error, formato: opciones.formato, nombre: nombreDescarga(opciones) };
  if (resultado) {
    const { ancho, alto, fps, cuadros, duracion, avisos } = resultado;
    Object.assign(datos, { ancho, alto, fps, cuadros, duracion, avisos });
  }
  return datos;
}

export function nombreDescarga({ path, formato }) {
  return `${basename(separarPath(path).ruta).replace(/\.html?$/i, '')}.${formato}`;
}
