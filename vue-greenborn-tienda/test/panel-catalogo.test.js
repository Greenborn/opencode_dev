import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { TableEditor } from '@greenborn/vue-table-editor'
import { montar, ssoFalso } from './util.js'
import { aCentesimos, aplanarCategorias, CLAVE_PREPARAR_IMAGEN, isoAPared, paredAIso, textoACentavos } from '../src/admin/componentes/catalogo/util.js'
import { httpCupones } from '../src/admin/componentes/catalogo/httpCupones.js'
import { edicionPrecios } from '../src/admin/componentes/catalogo/edicionPrecios.js'
import TablaAdmin from '../src/admin/componentes/catalogo/TablaAdmin.vue'
import SubidorImagen from '../src/admin/componentes/catalogo/SubidorImagen.vue'
import AsistenteMasivo from '../src/admin/componentes/catalogo/AsistenteMasivo.vue'
import StockVista from '../src/admin/vistas/StockVista.vue'
import ImportarVista from '../src/admin/vistas/ImportarVista.vue'

vi.mock('../src/core/avisos.js', () => ({
  useAvisos: () => ({
    info: vi.fn(), exito: vi.fn(), advertencia: vi.fn(), error: vi.fn(),
    confirmar: ({ alConfirmar }) => alConfirmar(),
  }),
}))

const ZONA = 'America/Argentina/Buenos_Aires'
const esperar = async () => {
  await flushPromises()
  await new Promise((r) => setTimeout(r, 20))
  await flushPromises()
}

beforeEach(() => localStorage.clear())

describe('utilidades', () => {
  it('convierte importes escritos a centavos', () => {
    expect(textoACentavos('1.234,50')).toBe(123450)
    expect(textoACentavos('1234.5')).toBe(123450)
    expect(textoACentavos('1.234')).toBe(123400)
    expect(textoACentavos('$ 99')).toBe(9900)
    expect(textoACentavos('')).toBeNull()
    expect(textoACentavos('abc')).toBeUndefined()
    expect(aCentesimos(10.5)).toBe(1050)
    expect(aCentesimos('')).toBeNull()
  })

  it('usa la zona de la tienda en las fechas', () => {
    expect(paredAIso('2027-02-01T00:00', ZONA)).toBe('2027-02-01T03:00:00.000Z')
    expect(isoAPared('2027-02-01T03:00:00.000Z', ZONA)).toBe('2027-02-01T00:00')
    expect(paredAIso('', ZONA)).toBeNull()
  })

  it('aplana el árbol de categorías', () => {
    const arbol = [{ id: 1, nombre: 'A', hijas: [{ id: 2, nombre: 'B', hijas: [] }] }]
    expect(aplanarCategorias(arbol).map((c) => c.etiqueta)).toEqual(['A', '— B'])
  })
})

describe('cupones', () => {
  it('traduce importes y fechas entre la pantalla y el back', async () => {
    const http = {
      crud: {
        post: vi.fn(async () => ({})),
        get: vi.fn(async () => ({ status: true, data: { rows: [{ valor: 1000, desde: '2027-02-01T03:00:00.000Z' }] } })),
      },
    }
    const api = httpCupones(http, () => ZONA)
    await api.post('/admin/cupones', { tipo: 'envio_gratis', valor: null, minimo_cent: null, tope_cent: 15.5, desde: '2027-02-01', hasta: null })
    expect(http.crud.post.mock.calls[0][1]).toEqual({
      tipo: 'envio_gratis', valor: 0, minimo_cent: 0, tope_cent: 1550, desde: '2027-02-01T03:00:00.000Z', hasta: null,
    })
    expect((await api.get('/x', {})).data.rows[0]).toEqual({ valor: 10, desde: '2027-02-01' })
  })
})

describe('edición de precios', () => {
  it('conserva el otro importe y rechaza valores inválidos', async () => {
    const http = { put: vi.fn(async () => ({})) }
    const e = edicionPrecios(http, () => ({ lista_id: 3 }))
    const fila = { variante_id: 7, precio_cent: 1000, precio_tachado_cent: 2000 }
    await e.precio.guardar(fila, '15,00')
    expect(http.put).toHaveBeenLastCalledWith('/admin/precios/7', { lista_id: 3, precio_cent: 1500, precio_tachado_cent: 2000 })
    await e.tachado.guardar(fila, '')
    expect(http.put).toHaveBeenLastCalledWith('/admin/precios/7', { lista_id: 3, precio_cent: 1000, precio_tachado_cent: null })
    expect(() => e.precio.guardar(fila, '')).toThrow('mayor que cero')
    expect(() => e.tachado.guardar({ ...fila, precio_cent: null }, '5')).toThrow('Primero')
  })
})

describe('TablaAdmin', () => {
  it('usa TableEditor con escape y muestra los datos como texto', async () => {
    const w = montar(TablaAdmin, { props: { nombre: 'x', columnas: [{ field: 'nombre', headerName: 'Nombre' }], filas: [{ id: 1, nombre: '<img src=x>' }] } })
    await esperar()
    expect(w.findComponent(TableEditor).props('escaparHtml')).toBe(true)
    expect(w.text()).toContain('<img src=x>')
    expect(w.find('img').exists()).toBe(false)
  })

  it('guarda la edición en línea con el texto escrito', async () => {
    const guardar = vi.fn(async () => {})
    const w = montar(TablaAdmin, {
      props: {
        nombre: 'y',
        columnas: [{ field: 'precio', headerName: 'Precio' }],
        filas: [{ id: 1, precio: '$ 10' }],
        edicion: { precio: { inicial: () => '10,00', guardar } },
      },
    })
    await esperar()
    await w.find('.te-inline-edit-btn').trigger('click')
    const campo = w.find('.te-editing-input')
    expect(campo.element.value).toBe('10,00')
    await campo.setValue('12,50')
    await campo.trigger('keydown.enter')
    await esperar()
    expect(guardar).toHaveBeenCalledWith({ id: 1, precio: '$ 10' }, '12,50')
    expect(w.emitted('guardado')).toHaveLength(1)
  })
})

describe('subida de imágenes', () => {
  async function elegir(preparar) {
    const subir = vi.fn(async () => {})
    const { mount } = await import('@vue/test-utils')
    const w = mount(SubidorImagen, { props: { subir }, global: { provide: { [CLAVE_PREPARAR_IMAGEN]: preparar } } })
    const archivo = new File(['a'], 'a.png', { type: 'image/png' })
    Object.defineProperty(w.find('input').element, 'files', { value: [archivo] })
    await w.find('input').trigger('change')
    await esperar()
    return { subir, archivo }
  }

  it('sube lo que devuelve el paso previo y permite cancelar', async () => {
    const recortada = new Blob(['b'], { type: 'image/png' })
    expect((await elegir(async () => recortada)).subir).toHaveBeenCalledWith(recortada)
    expect((await elegir(async () => null)).subir).not.toHaveBeenCalled()
  })
})

describe('asistente masivo', () => {
  it('simula y aplica con la huella', async () => {
    const http = {
      post: vi.fn(async (ruta) => (ruta.endsWith('previsualizar')
        ? { total: 1, huella: 'h1', omitidos: [], items: [{ variante_id: 1, nombre: 'P', sku: 'S', anterior_cent: 100, nuevo_cent: 90 }] }
        : { total: 1 })),
    }
    const w = montar(AsistenteMasivo, { http, props: { listaId: 2, categorias: [], marcas: [] } })
    await w.find('#m-sentido').setValue('bajar')
    await w.find('#m-valor').setValue('10')
    await w.find('[data-test=form-masivo]').trigger('submit')
    await esperar()
    const esperado = { lista_id: 2, filtro: {}, operacion: { tipo: 'porcentaje', valor: -1000, tachado: 'mantener' } }
    expect(http.post).toHaveBeenCalledWith('/admin/precios/masivo/previsualizar', esperado)
    await w.find('[data-test=aplicar]').trigger('click')
    await esperar()
    expect(http.post).toHaveBeenLastCalledWith('/admin/precios/masivo/aplicar', { ...esperado, huella: 'h1' })
    expect(w.emitted('cambiado')).toHaveLength(1)
  })
})

describe('stock', () => {
  it('oculta el ajuste sin permiso', async () => {
    const http = { get: vi.fn(async () => ({ items: [{ variante_id: 1, nombre: 'P', sku: 'S', stock_fisico: 5, stock_reservado: 2 }], total: 1 })) }
    const w = montar(StockVista, { http, sso: ssoFalso({ permisos: ['tienda_stock.ver'] }) })
    await esperar()
    expect(w.text()).toContain('Movimientos')
    expect(w.text()).not.toContain('Ajustar')
  })
})

describe('importación CSV', () => {
  it('previsualiza y no deja importar con errores', async () => {
    const http = {
      post: vi.fn(async () => ({
        resumen: { total: 1, crear: 0, variante: 0, actualizar: 0, errores: 1 },
        detalle: [{ fila: 2, sku: null, accion: null, errores: { sku: 'Es obligatorio' } }],
      })),
    }
    const w = montar(ImportarVista, { http })
    const input = w.find('input[type=file]')
    Object.defineProperty(input.element, 'files', { value: [{ size: 5, text: async () => 'sku\n' }] })
    await input.trigger('change')
    await esperar()
    expect(http.post).toHaveBeenCalledWith('/admin/importaciones/productos/previsualizar', { csv: 'sku\n' })
    expect(w.text()).toContain('sku: Es obligatorio')
    expect(w.find('[data-test=aplicar]').attributes('disabled')).toBeDefined()
  })
})
