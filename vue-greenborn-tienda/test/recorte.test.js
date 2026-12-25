import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { ModalContainer, useModal } from '@greenborn/vue-greenborn-modal-manager'
import { crearPrepararImagen } from '../src/admin/componentes/recorte.js'
import SubidorImagen from '../src/admin/componentes/catalogo/SubidorImagen.vue'
import { CLAVE_PREPARAR_IMAGEN, subirBinario } from '../src/admin/componentes/catalogo/util.js'
import ConfiguracionVista from '../src/admin/vistas/ConfiguracionVista.vue'
import { montar, ssoFalso } from './util.js'

const png = () => new File(['a'], 'a.png', { type: 'image/png' })
let contenedor

afterEach(() => {
  useModal().ocultar_modal()
  contenedor?.unmount()
})

const abrir = async () => {
  globalThis.URL.createObjectURL = () => 'blob:x'
  globalThis.URL.revokeObjectURL = () => {}
  contenedor = mount(ModalContainer, { attachTo: document.body })
  const preparar = crearPrepararImagen(useModal())
  const archivo = png()
  const promesa = preparar(archivo, { relacion: 1 })
  await flushPromises()
  return { archivo, promesa }
}
const pulsar = async (selector) => {
  document.querySelector(selector).click()
  await flushPromises()
}

describe('recorte opcional', () => {
  it('sin recorte entrega el original', async () => {
    const { archivo, promesa } = await abrir()
    await pulsar('[data-subir]')
    expect(await promesa).toBe(archivo)
  })

  it('con recorte entrega el original y las coordenadas', async () => {
    const { archivo, promesa } = await abrir()
    const img = document.querySelector('.gic-imagen')
    Object.defineProperties(img, { naturalWidth: { value: 400 }, naturalHeight: { value: 200 } })
    img.dispatchEvent(new Event('load'))
    await flushPromises()
    await pulsar('.gic-activar input')
    await pulsar('[data-subir]')
    expect(await promesa).toEqual({ archivo, recorte: { x: 100, y: 0, ancho: 200, alto: 200 } })
  })

  it('cancelar o cerrar el modal no sube nada', async () => {
    const { promesa } = await abrir()
    await pulsar('.gmm-header-close')
    expect(await promesa).toBeNull()
  })

  it('las coordenadas viajan en la query de la subida', async () => {
    const http = { post: vi.fn(async () => ({})) }
    const recorte = { x: 0, y: 0, ancho: 10, alto: 10 }
    const archivo = png()
    const w = mount(SubidorImagen, {
      props: { subir: (a, r) => subirBinario(http, '/admin/imagenes', a, r) },
      global: { provide: { [CLAVE_PREPARAR_IMAGEN]: async () => ({ archivo, recorte }) } },
    })
    Object.defineProperty(w.find('input').element, 'files', { value: [archivo] })
    await w.find('input').trigger('change')
    await flushPromises()
    expect(http.post).toHaveBeenCalledWith('/admin/imagenes', archivo, { params: recorte, cabeceras: { 'Content-Type': 'image/png' } })
  })
})

describe('configuración', () => {
  it('no guarda un color sin contraste y muestra el motivo de la PWA', async () => {
    const http = {
      get: vi.fn(async (ruta) => (ruta === '/admin/configuracion/pwa'
        ? { activa: false, mensaje: 'Cargá un ícono o el logo de la tienda' }
        : { claves: [
          { clave: 'tema.colorPrimario', valor: '#0d6efd', guardado: true },
          { clave: 'pwa.activa', valor: false, guardado: true },
        ] })),
      put: vi.fn(async () => ({})),
    }
    const w = montar(ConfiguracionVista, { http, sso: ssoFalso({ permisos: ['tienda_configuracion.editar'] }) })
    await flushPromises()
    expect(w.text()).toContain('Disponible como aplicación instalable')
    expect(w.find('[data-estado-pwa]').text()).toContain('Cargá un ícono')
    const formulario = w.find('[data-clave="tema.colorPrimario"]')
    await formulario.find('input').setValue('#ffcc00')
    await formulario.trigger('submit')
    await flushPromises()
    expect(formulario.text()).toContain('Contraste insuficiente')
    expect(http.put).not.toHaveBeenCalled()
  })
})
