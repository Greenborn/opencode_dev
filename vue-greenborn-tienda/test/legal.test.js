import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { ref } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { crearTiendaVue } from '../src/core/plugin.js'
import { crearRutasTienda } from '../src/tienda/rutas.js'
import { ErrorApi } from '../src/core/errores.js'
import PieLegal from '../src/componentes/PieLegal.vue'
import BotonArrepentimiento from '../src/componentes/BotonArrepentimiento.vue'
import ArcoVista from '../src/tienda/vistas/ArcoVista.vue'
import ArrepentimientoVista from '../src/tienda/vistas/ArrepentimientoVista.vue'
import LegalVista from '../src/tienda/vistas/LegalVista.vue'
import SeguimientoSolicitudVista from '../src/tienda/vistas/SeguimientoSolicitudVista.vue'
import SolicitudesVista from '../src/admin/vistas/SolicitudesVista.vue'
import ConfiguracionVista from '../src/admin/vistas/ConfiguracionVista.vue'
import { excluirPanelDelPrecache } from '../vite/index.js'
import { configPrueba, ssoFalso } from './util.js'

const esperar = async () => {
  for (let i = 0; i < 3; i += 1) {
    await flushPromises()
    await new Promise((r) => setTimeout(r, 20))
  }
}

async function montar(componente, { ruta = '/', http = {}, permisos = [], config = configPrueba(), props } = {}) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: crearRutasTienda({ config, layout: { template: '<RouterView />' } }),
  })
  router.push(ruta)
  await router.isReady()
  const sso = { ...ssoFalso({ permisos }), permisos: ref(permisos) }
  const w = mount(componente, { props, global: { plugins: [createPinia(), router, crearTiendaVue({ http, sso, config })] } })
  await esperar()
  return { w, router }
}

beforeEach(() => {
  localStorage.clear()
  document.title = ''
})

describe('botones y rutas públicas', () => {
  it.each(['online', 'catalogo'])('el pie enlaza los botones y los textos en modo %s', async (modo) => {
    const { w, router } = await montar(PieLegal, { config: configPrueba({ venta: { modo, mostrarPrecios: 'todos' } }) })
    const enlaces = w.findAll('a').map((a) => a.attributes('href'))
    for (const href of ['/arco', '/arrepentimiento', '/privacidad', '/terminos-y-condiciones', '/derechos-arco']) {
      expect(enlaces).toContain(href)
      expect(router.resolve(href).name).not.toBe('no-encontrada')
    }
    expect(enlaces).toContain('/terminos-de-uso-de-datos')
    expect(router.resolve('/solicitudes/S1').name).toBe('solicitud')
  })

  it('el botón de arrepentimiento de un pedido precarga su código', async () => {
    const { w } = await montar(BotonArrepentimiento, { props: { pedido: 'P-9' } })
    expect(w.find('a').attributes('href')).toBe('/arrepentimiento?pedido=P-9')
    const vista = await montar(ArrepentimientoVista, { ruta: '/arrepentimiento?pedido=P-9' })
    expect(vista.w.find('#arr-pedido_codigo').element.value).toBe('P-9')
  })
})

describe('solicitudes públicas', () => {
  it('exige el derecho, envía sin datos de más y muestra el seguimiento', async () => {
    const post = vi.fn(async () => ({ codigo: 'SAB', estado: 'en_verificacion', vence_en: '2027-01-10T02:59:59.000Z', verificacion_requerida: true }))
    const { w } = await montar(ArcoVista, { ruta: '/arco', http: { post } })
    await w.find('#arco-nombre').setValue('Ana')
    await w.find('#arco-email').setValue('ana@b.com')
    await w.find('form').trigger('submit')
    expect(post).not.toHaveBeenCalled()
    expect(w.text()).toContain('Elegí qué querés pedir')
    await w.find('#arco-tipo').setValue('rectificacion')
    await w.find('form').trigger('submit')
    await esperar()
    expect(post).toHaveBeenCalledWith('/solicitudes', { tipo: 'rectificacion', nombre: 'Ana', email: 'ana@b.com' })
    expect(w.find('[data-codigo]').text()).toBe('SAB')
    expect(w.find('[data-seguimiento]').attributes('href')).toBe('/solicitudes/SAB')
  })

  it('muestra el error del límite de envíos', async () => {
    const mudo = vi.spyOn(console, 'error').mockImplementation(() => {})
    const post = vi.fn(async () => { throw new ErrorApi('DEMASIADAS_PETICIONES', 'Demasiadas solicitudes', { http: 429 }) })
    const { w } = await montar(ArrepentimientoVista, { ruta: '/arrepentimiento?pedido=P-1', http: { post } })
    await w.find('#arr-nombre').setValue('Ana')
    await w.find('#arr-email').setValue('ana@b.com')
    await w.find('form').trigger('submit')
    await esperar()
    expect(w.text()).toContain('Demasiadas solicitudes')
    mudo.mockRestore()
  })

  it('consulta con cabecera, verifica y reenvía el código', async () => {
    const base = {
      codigo: 'SAB', tipo: 'arco', derecho: 'acceso', estado: 'en_verificacion', verificada: false,
      creado_en: '2027-01-02T12:00:00.000Z', vence_en: null, cerrada_en: null, respuesta_resumen: null,
    }
    const get = vi.fn(async () => base)
    const post = vi.fn(async (ruta) => (ruta.endsWith('reenviar') ? { enviado: true } : { ...base, estado: 'en_proceso', verificada: true }))
    const { w } = await montar(SeguimientoSolicitudVista, { ruta: '/solicitudes/SAB', http: { get, post } })
    await w.find('#seg-email').setValue('ana@b.com')
    await w.find('[data-consulta]').trigger('submit')
    await esperar()
    expect(get).toHaveBeenCalledWith('/solicitudes/SAB', { cabeceras: { 'X-Solicitud-Email': 'ana@b.com' } })
    await w.find('[data-reenviar]').trigger('click')
    await esperar()
    expect(post).toHaveBeenLastCalledWith('/solicitudes/SAB/reenviar', { email: 'ana@b.com' })
    await w.find('#seg-codigo').setValue('123456')
    await w.find('[data-verificacion]').trigger('submit')
    await esperar()
    expect(post).toHaveBeenLastCalledWith('/solicitudes/SAB/verificar', { email: 'ana@b.com', codigo_verificacion: '123456' })
    expect(w.find('[data-estado]').text()).toBe('En proceso')
    expect(w.find('[data-verificacion]').exists()).toBe(false)
  })

  it('las páginas legales muestran versión, fecha y aviso de borrador sin pisar el título inicial', async () => {
    const get = vi.fn(async () => ({
      documento: 'privacidad', titulo: 'Política de privacidad', version: 3, actualizado_en: '2027-01-02T12:00:00.000Z',
      borrador: true, contenido_md: '**BORRADOR** texto',
    }))
    document.title = 'Título del HTML'
    const { w } = await montar(LegalVista, { ruta: '/privacidad', http: { get } })
    expect(get).toHaveBeenCalledWith('/legal/privacidad')
    expect(w.find('[data-version]').text()).toContain('Versión 3')
    expect(w.find('[data-borrador]').exists()).toBe(true)
    expect(document.title).toBe('Título del HTML')
  })
})

const solicitud = {
  id: 7, codigo: 'SAB', tipo: 'arco', derecho: 'acceso', estado: 'en_verificacion', nombre: 'Ana', email: 'a@b.com',
  pedido_codigo: null, mensaje: '<img src=x onerror=1>', creado_en: '2027-01-02T12:00:00.000Z', vence_en: '2027-01-12T02:59:59.000Z',
  dias_restantes: 9, verificada_en: null, respuesta_resumen: null, transiciones: [], arrepentimiento: null, email_disponible: false,
}

describe('panel', () => {
  async function abrir(detalle) {
    const http = {
      get: vi.fn(async (ruta) => (ruta === '/admin/solicitudes'
        ? { items: [solicitud], total: 1, pagina: 1, por_pagina: 25, email_disponible: detalle.email_disponible }
        : detalle)),
      put: vi.fn(async () => ({ ...detalle, estado: 'en_proceso', transiciones: ['respondida', 'rechazada'] })),
    }
    const { w } = await montar(SolicitudesVista, { http, permisos: ['tienda_solicitudes.ver', 'tienda_solicitudes.editar'] })
    const boton = w.findAll('button').find((b) => b.text() === 'Ver')
    await boton.trigger('click')
    await esperar()
    return { w, http }
  }

  it('sin email permite verificar a mano y envía el cambio', async () => {
    const { w, http } = await abrir(solicitud)
    expect(w.find('[data-sin-email]').exists()).toBe(true)
    expect(w.find('[data-plazo]').text()).toContain('Días restantes: 9')
    expect(w.find('img[onerror]').exists()).toBe(false)
    expect(w.findAll('#solicitud-estado option')).toHaveLength(1)
    await w.find('#solicitud-manual').setValue(true)
    await w.find('#solicitud-estado').setValue('en_proceso')
    await w.find('#solicitud-resumen').setValue('En curso')
    await w.find('[data-cambio]').trigger('submit')
    await esperar()
    expect(http.put).toHaveBeenCalledWith('/admin/solicitudes/7', { estado: 'en_proceso', respuesta_resumen: 'En curso', verificada_manualmente: true })
  })

  it('con email solo ofrece las transiciones del back', async () => {
    const { w } = await abrir({ ...solicitud, transiciones: ['rechazada'], email_disponible: true })
    expect(w.find('#solicitud-manual').exists()).toBe(false)
    expect(w.findAll('#solicitud-estado option').map((o) => o.attributes('value'))).toEqual(['', 'rechazada'])
  })

  it('configuración muestra los textos legales y copia el vigente', async () => {
    const http = {
      get: vi.fn(async (ruta) => {
        if (ruta === '/admin/configuracion') return { claves: [{ clave: 'legal.privacidad', valor: null, guardado: false, version: 0 }] }
        const resumen = { documento: 'privacidad', titulo: 'Política de privacidad', version: 1, actualizado_en: '2027-01-02T12:00:00.000Z', borrador: true }
        return ruta === '/legal' ? [resumen] : { ...resumen, contenido_md: 'texto vigente' }
      }),
    }
    const { w } = await montar(ConfiguracionVista, { http, permisos: ['tienda_configuracion.editar'] })
    expect(w.find('[data-documento="privacidad"]').text()).toContain('BORRADOR')
    await w.find('[data-copiar="privacidad"]').trigger('click')
    await esperar()
    expect(w.find('#config-legal-privacidad').element.value).toBe('texto vigente')
  })
})

describe('precache sin el panel', () => {
  it('excluye JavaScript y CSS que solo usa el panel', async () => {
    const lib = '/n/vue-greenborn-tienda/dist'
    const modulos = {
      '/app/main.js': { importedIds: [`${lib}/admin.js`, `${lib}/tienda.js`], dynamicallyImportedIds: [] },
      [`${lib}/admin.js`]: { importedIds: [], dynamicallyImportedIds: ['/panel.js'] },
      [`${lib}/tienda.js`]: { importedIds: [], dynamicallyImportedIds: ['/publica.js'] },
      '/panel.js': { importedIds: ['/comun.js'], dynamicallyImportedIds: [] },
      '/publica.js': { importedIds: ['/comun.js'], dynamicallyImportedIds: [] },
      '/comun.js': { importedIds: [], dynamicallyImportedIds: [] },
    }
    const chunk = (fileName, ids, css = [], isEntry = false) => (
      { type: 'chunk', fileName, moduleIds: ids, isEntry, facadeModuleId: isEntry ? ids[0] : null, viteMetadata: { importedCss: new Set(css) } })
    const bundle = {
      a: chunk('index.js', ['/app/main.js', `${lib}/admin.js`, `${lib}/tienda.js`], ['index.css'], true),
      b: chunk('panel.js', ['/panel.js'], ['panel.css', 'comun.css']),
      c: chunk('publica.js', ['/publica.js']),
      d: chunk('comun.js', ['/comun.js'], ['comun.css']),
    }
    const panel = excluirPanelDelPrecache()
    await expect(panel.transformar([])).rejects.toThrow('falta agregar')
    panel.plugin.generateBundle.call({ getModuleInfo: (id) => modulos[id] ?? null, warn: vi.fn() }, {}, bundle)
    const entradas = ['index.js', 'index.css', 'panel.js', 'panel.css', 'publica.js', 'comun.js', 'comun.css'].map((url) => ({ url }))
    const { manifest } = await panel.transformar(entradas)
    expect(manifest.map((e) => e.url)).toEqual(['index.js', 'index.css', 'publica.js', 'comun.js', 'comun.css'])
  })
})
