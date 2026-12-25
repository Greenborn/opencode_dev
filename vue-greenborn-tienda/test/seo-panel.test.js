import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import ConfiguracionVista from '../src/admin/vistas/ConfiguracionVista.vue'
import SubidorImagen from '../src/admin/componentes/catalogo/SubidorImagen.vue'
import { ErrorApi } from '../src/core/errores.js'
import { configPrueba, montar, ssoFalso } from './util.js'

const claves = (extra = {}) => ['marca.nombre', 'marca.redes.instagram', 'seo.titulo', 'seo.descripcion', 'seo.imagenId', 'seo.twitter']
  .map((clave) => ({ clave, valor: Object.hasOwn(extra, clave) ? extra[clave] : null, guardado: true }))

const estado = {
  disponible: true, publicado: true, en_curso: false, pendientes: null,
  ultima: { fin: '2026-12-25T12:00:00.000Z', escritos: 3, borrados: 0, errores: [{ archivo: 'producto/a.html', mensaje: '<b>falló</b>' }], avisos: ['imagen_predeterminada'] },
}

function httpFalso({ extra, estatico = estado } = {}) {
  return {
    get: vi.fn(async (ruta) => (ruta === '/admin/estatico' ? estatico : { claves: claves(extra) })),
    put: vi.fn(async () => ({})),
    post: vi.fn(async (ruta) => (ruta === '/admin/configuracion/imagen' ? { imagen_id: 'img-1' } : { encolado: true })),
  }
}

let w
async function abrir(http, permisos = ['tienda_configuracion.editar']) {
  const config = configPrueba()
  config.marca.urlPublica = 'https://tienda.test'
  w = montar(ConfiguracionVista, { http, config, sso: ssoFalso({ permisos }) })
  await flushPromises()
  return w
}
afterEach(() => w?.unmount())

describe('panel SEO', () => {
  it('agrupa SEO y redes, previsualiza y avisa la imagen neutra', async () => {
    await abrir(httpFalso({ extra: { 'marca.nombre': 'Mi tienda', 'seo.descripcion': 'Lo mejor' } }))
    const seccion = w.find('section[aria-label="SEO y redes sociales"]')
    expect(seccion.find('[data-clave="marca.redes.instagram"]').exists()).toBe(true)
    const previa = seccion.find('[data-vista-previa]')
    expect(previa.text()).toContain('tienda.test')
    expect(previa.text()).toContain('Mi tienda')
    expect(previa.text()).toContain('Lo mejor')
    expect(previa.find('[data-imagen-neutra]').exists()).toBe(true)
  })

  it('sube la imagen con recorte 1200x630 y la guarda en seo.imagenId', async () => {
    const http = httpFalso()
    await abrir(http)
    const subidor = w.findComponent(SubidorImagen)
    expect(subidor.props('relacion')).toBeCloseTo(1200 / 630)
    const archivo = new File(['a'], 'a.png', { type: 'image/png' })
    const recorte = { x: 0, y: 0, ancho: 1200, alto: 630 }
    await subidor.props('subir')(archivo, recorte)
    await flushPromises()
    expect(http.post).toHaveBeenCalledWith('/admin/configuracion/imagen', archivo, { params: recorte, cabeceras: { 'Content-Type': 'image/png' } })
    expect(http.put).toHaveBeenCalledWith('/admin/configuracion/seo.imagenId', { valor: 'img-1' })
    expect(w.find('[data-imagen-neutra]').exists()).toBe(false)
  })

  it('muestra en línea el error de campo del back', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const http = httpFalso()
    http.put = vi.fn(async () => {
      throw Object.assign(new ErrorApi('VALIDACION', 'Datos inválidos'), { errores: { 'seo.twitter': 'Formato inválido' } })
    })
    await abrir(http)
    const form = w.find('[data-clave="seo.twitter"]')
    await form.find('input').setValue('sin arroba')
    await form.trigger('submit')
    await flushPromises()
    expect(form.find('[role="alert"]').text()).toBe('Formato inválido')
  })

  it('muestra la última generación, sus errores escapados y regenera', async () => {
    const http = httpFalso()
    await abrir(http)
    const panel = w.find('[data-estatico]')
    expect(panel.text()).toContain('3 archivos escritos')
    expect(panel.text()).toContain('imagen neutra')
    expect(panel.text()).toContain('<b>falló</b>')
    expect(panel.find('b').exists()).toBe(false)
    await panel.find('[data-regenerar]').trigger('click')
    await flushPromises()
    expect(http.post).toHaveBeenCalledWith('/admin/estatico/regenerar')
  })

  it('sin permiso o sin generador no ofrece regenerar', async () => {
    await abrir(httpFalso(), [])
    expect(w.find('[data-regenerar]').exists()).toBe(false)
    w.unmount()
    await abrir(httpFalso({ estatico: { disponible: false } }))
    expect(w.find('[data-estatico]').text()).toContain('no genera HTML estático')
    expect(w.find('[data-regenerar]').exists()).toBe(false)
  })
})
