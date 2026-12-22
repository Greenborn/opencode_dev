import { describe, it, expect } from 'vitest';
import { aplicarEvento, mezclarEnCurso, calcularProgreso } from '../src/progreso.js';
import { crearClienteFlujos } from '../src/api.js';
import { puedeEjecutar, puedeCancelar } from '../src/acciones.js';

const ej = { ejecucion_id: 9, flujo_id: 1, flujo_nombre: 'Demo', total_pasos: 2 };

describe('progreso (reducer)', () => {
  it('inicio agrega la ejecución y paso/salida la actualizan', () => {
    let lista = aplicarEvento([], 'flujos:ejecucion:inicio', ej);
    expect(lista).toHaveLength(1);
    lista = aplicarEvento(lista, 'flujos:ejecucion:paso', { ejecucion_id: 9, orden: 0, nodo_id: 'a', estado: 'en_curso' });
    expect(lista[0].paso_actual).toBe(0);
    lista = aplicarEvento(lista, 'flujos:ejecucion:salida', { ejecucion_id: 9, nodo_id: 'a', orden: 0, fragmento: 'hola ' });
    lista = aplicarEvento(lista, 'flujos:ejecucion:salida', { ejecucion_id: 9, nodo_id: 'a', orden: 0, fragmento: 'mundo' });
    expect(lista[0].pasos[0].salida).toBe('hola mundo');
    lista = aplicarEvento(lista, 'flujos:ejecucion:paso', { ejecucion_id: 9, orden: 0, nodo_id: 'a', estado: 'ok' });
    expect(calcularProgreso(lista[0])).toEqual({ terminados: 1, total: 2, porcentaje: 50 });
  });

  it('fin quita la ejecución de la lista en curso y no muta la lista original', () => {
    const original = aplicarEvento([], 'flujos:ejecucion:inicio', ej);
    const fin = aplicarEvento(original, 'flujos:ejecucion:fin', { ejecucion_id: 9, estado: 'completado' });
    expect(fin).toHaveLength(0);
    expect(original).toHaveLength(1);
  });

  it('inicio repetido no duplica la ejecución', () => {
    const lista = aplicarEvento(aplicarEvento([], 'flujos:ejecucion:inicio', ej), 'flujos:ejecucion:inicio', ej);
    expect(lista).toHaveLength(1);
  });

  it('mezclarEnCurso trae las ejecuciones que ya estaban corriendo al abrir la vista', () => {
    const respuesta = [{ ...ej, paso_actual: 1, pasos: [{ orden: 0, nodo_id: 'a', estado: 'ok', salida: 'x' }, { orden: 1, nodo_id: 'b', estado: 'en_curso', salida: '' }] }];
    const lista = mezclarEnCurso([], respuesta);
    expect(lista[0].estado).toBe('en_curso');
    expect(calcularProgreso(lista[0]).terminados).toBe(1);
  });
});

describe('acciones por permiso', () => {
  const todos = () => true;
  const ninguno = () => false;

  it('Ejecutar queda deshabilitado sin flujos.ejecutar', () => {
    expect(puedeEjecutar({ activo: true }, ninguno)).toBe(false);
    expect(puedeEjecutar({ activo: true }, (p) => p !== 'flujos.ejecutar')).toBe(false);
  });

  it('Ejecutar queda deshabilitado si el flujo está inactivo', () => {
    expect(puedeEjecutar({ activo: false }, todos)).toBe(false);
    expect(puedeEjecutar({ activo: true }, todos)).toBe(true);
  });

  it('Cancelar usa flujos.ejecutar', () => {
    expect(puedeCancelar(ninguno)).toBe(false);
    expect(puedeCancelar(todos)).toBe(true);
  });
});

describe('cliente de API', () => {
  it('arma rutas y cuerpos y lanza el mensaje cuando status es false', async () => {
    const llamadas = [];
    const api = {
      request: async (metodo, ruta, extra) => {
        llamadas.push({ metodo, ruta, extra });
        return ruta === '/9/ejecuciones' ? { status: false, message: 'El flujo está desactivado' } : { status: true, data: [] };
      },
    };
    const cliente = crearClienteFlujos(api);
    await cliente.activar(3, true);
    expect(llamadas[0]).toEqual({ metodo: 'patch', ruta: '/3/activo', extra: { body: { activo: true } } });
    await expect(cliente.ejecutar(9)).rejects.toThrow('El flujo está desactivado');
  });

  it('exige api.request', () => {
    expect(() => crearClienteFlujos({})).toThrow(/api.request/);
  });
});
