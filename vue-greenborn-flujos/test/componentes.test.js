import { describe, it, expect, vi } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import EjecucionProgreso from '../src/components/EjecucionProgreso.vue';
import FlujosAdmin from '../src/components/FlujosAdmin.vue';
import HistorialEjecuciones from '../src/components/HistorialEjecuciones.vue';

const enCurso = {
  ejecucion_id: 5, flujo_id: 1, flujo_nombre: 'Backup <b>diario</b>', total_pasos: 2, paso_actual: 1, estado: 'en_curso', error: null,
  pasos: [
    { orden: 0, nodo_id: 'a', estado: 'ok', salida: 'hecho\n', codigo_salida: 0 },
    { orden: 1, nodo_id: 'b', estado: 'en_curso', salida: 'copiando', codigo_salida: null },
  ],
};

describe('EjecucionProgreso', () => {
  it('muestra el avance y la salida en vivo', () => {
    const w = mount(EjecucionProgreso, { props: { ejecucion: enCurso } });
    expect(w.text()).toContain('1/2');
    expect(w.find('[role="progressbar"]').attributes('aria-valuenow')).toBe('50');
    expect(w.text()).toContain('copiando');
    expect(w.text()).toContain('En curso');
  });

  it('no muestra el botón cancelar sin permiso', () => {
    const w = mount(EjecucionProgreso, { props: { ejecucion: enCurso, puedeCancelar: false } });
    expect(w.findAll('button').length).toBe(0);
    const conPermiso = mount(EjecucionProgreso, { props: { ejecucion: enCurso, puedeCancelar: true } });
    expect(conPermiso.find('button').text()).toBe('Cancelar');
  });

  it('escapa el nombre del flujo (no se interpreta HTML)', () => {
    const w = mount(EjecucionProgreso, { props: { ejecucion: enCurso } });
    expect(w.find('b').exists()).toBe(false);
    expect(w.text()).toContain('Backup <b>diario</b>');
  });
});

describe('FlujosAdmin', () => {
  it('muestra el progreso de las ejecuciones en curso al abrir la vista', async () => {
    const api = {
      request: vi.fn(async (metodo, ruta) => {
        if (ruta === '/ejecuciones/en-curso') return { status: true, data: [enCurso] };
        return { status: true, data: [], total: 0 };
      }),
    };
    const socket = { on: vi.fn(), off: vi.fn() };
    const w = mount(FlujosAdmin, {
      props: { api, socket, tienePermiso: (p) => ['flujos.ver', 'flujos.listar', 'flujos.ejecutar'].includes(p) },
      global: { stubs: { TableEditor: true, HistorialEjecuciones: true } },
    });
    await flushPromises();
    expect(api.request).toHaveBeenCalledWith('get', '/ejecuciones/en-curso', {});
    expect(w.text()).toContain('En ejecución');
    expect(w.text()).toContain('1/2');
    expect(socket.on).toHaveBeenCalledWith('flujos:ejecucion:paso', expect.any(Function));
    w.unmount();
    expect(socket.off).toHaveBeenCalledTimes(4);
  });

  it('sin flujos.ver no pide el progreso ni escucha el socket', async () => {
    const api = { request: vi.fn(async () => ({ status: true, data: [] })) };
    const socket = { on: vi.fn(), off: vi.fn() };
    mount(FlujosAdmin, {
      props: { api, socket, tienePermiso: (p) => p === 'flujos.listar' },
      global: { stubs: { TableEditor: true, HistorialEjecuciones: true } },
    });
    await flushPromises();
    expect(api.request).not.toHaveBeenCalledWith('get', '/ejecuciones/en-curso', {});
    expect(socket.on).not.toHaveBeenCalled();
  });

  it('muestra los textos de usuario tal cual en la tabla (sin HTML ni doble escape)', async () => {
    const fila = { id: 1, nombre: 'A & <img src=x>', descripcion: '"<b>x</b>"', cantidad_nodos: 0, activo: 1 };
    const api = { request: vi.fn(async () => ({ status: true, data: [fila], total: 1 })) };
    const w = mount(FlujosAdmin, { props: { api, tienePermiso: (p) => p === 'flujos.listar' } });
    await flushPromises();
    const celdas = w.find('tbody');
    expect(celdas.text()).toContain('A & <img src=x>');
    expect(celdas.text()).toContain('"<b>x</b>"');
    expect(celdas.find('img').exists()).toBe(false);
    expect(celdas.find('b').exists()).toBe(false);
    w.unmount();
  });

  it('exige api y tienePermiso', () => {
    expect(() => mount(FlujosAdmin, { props: { tienePermiso: () => true }, global: { stubs: { TableEditor: true } } })).toThrow();
  });
});

describe('HistorialEjecuciones', () => {
  it('muestra el nombre del flujo como texto, sin HTML ni doble escape', async () => {
    const nombre = 'A & <img src=x>';
    const fila = { id: 1, flujo_nombre: nombre, estado: 'ok', disparo: 'manual', total_pasos: 1, iniciado_en: null, terminado_en: null };
    const cliente = { historialGlobal: vi.fn(async () => ({ data: [fila], total: 1 })) };
    const w = mount(HistorialEjecuciones, { props: { cliente } });
    await flushPromises();
    expect(w.find('tbody').text()).toContain(nombre);
    expect(w.find('tbody img').exists()).toBe(false);
    w.unmount();
  });
});
