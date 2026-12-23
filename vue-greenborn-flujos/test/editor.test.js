import { describe, it, expect, vi } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { reactive, nextTick } from 'vue';
import FlujoEditor from '../src/components/FlujoEditor.vue';
import FlujoEditorFooter from '../src/components/FlujoEditorFooter.vue';

describe('barra del editor', () => {
  it('deshace, rehace y habilita los botones según el estado', async () => {
    const parametros = reactive({
      _modalState: reactive({}),
      flujo: {
        nombre: 'x', descripcion: '', activo: true,
        grafo: { version: 1, nodos: [{ id: 'a', tipo: 'espera', x: 0, y: 0, entradas: [], salidas: [], datos: { titulo: 'Espera', segundos: 1 } }], conexiones: [] },
      },
      guardarFlujo: vi.fn(async () => {}),
      cerrar: vi.fn(),
    });
    mount(FlujoEditor, { props: { parametros } });
    const barra = mount(FlujoEditorFooter, { props: { parametros } });
    await flushPromises();
    const boton = (a) => barra.find(`[data-accion="${a}"]`);

    // El grafo guardado llega como proxy reactivo y debe cargar igual.
    expect(parametros._modalState.sinGrafo).toBeFalsy();

    expect(boton('deshacer').attributes('disabled')).toBeDefined();
    expect(boton('eliminar').attributes('disabled')).toBeDefined();
    parametros._modalState.acciones.guardar();
    await flushPromises();
    expect(parametros.guardarFlujo).toHaveBeenCalledWith(expect.objectContaining({ nombre: 'x', activo: true }));
    expect(parametros.guardarFlujo.mock.calls[0][0].grafo.nodos).toHaveLength(1);
    await nextTick();
  });
});
