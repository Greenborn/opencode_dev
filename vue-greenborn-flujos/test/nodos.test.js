import { describe, it, expect, vi } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { reactive } from 'vue';
import NodoDatosModal from '../src/components/NodoDatosModal.vue';
import { tipoNodoPorNombre } from '../src/tiposNodo.js';

async function abrir(nodo, definicion) {
  const parametros = reactive({ _modalState: reactive({}), nodo, definicion, proveedor: null, aplicar: vi.fn(), cerrar: vi.fn() });
  const w = mount(NodoDatosModal, { props: { parametros } });
  await flushPromises();
  return { w, parametros };
}

describe('formulario genérico de nodo', () => {
  it('muestra solo los campos visibles del ciclo y aplica los datos', async () => {
    const def = tipoNodoPorNombre('para');
    const { w, parametros } = await abrir({ tipo: 'para', datos: def.datosIniciales() }, def);
    expect(w.find('#nodo-veces').exists()).toBe(false);
    await w.find('#nodo-lista').setValue('notas');
    parametros._modalState.aplicar();
    expect(parametros.aplicar).toHaveBeenCalledWith(expect.objectContaining({ modo: 'lista', lista: 'notas', variable: 'item' }));
  });

  it('carga las opciones async de un nodo propio', async () => {
    const def = { titulo: 'X', campos: [{ clave: 'p', etiqueta: 'P', tipo: 'select', opciones: async () => [{ valor: 'a', etiqueta: 'A' }] }] };
    const { w } = await abrir({ tipo: 'x', datos: { p: 'a' } }, def);
    expect(w.findAll('#nodo-p option')).toHaveLength(1);
  });
});
