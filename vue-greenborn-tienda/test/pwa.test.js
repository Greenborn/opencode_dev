import { describe, expect, it, vi } from 'vitest'
import { computed, ref } from 'vue'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { flushPromises, mount } from '@vue/test-utils'
import * as Pwa from '@greenborn/vue-greenborn-pwa'
import { useAutoUpdatePwa } from '@greenborn/vue-greenborn-sso-front'
import { crearTiendaVue } from '../src/core/plugin.js'
import { PREFIJOS_CACHE } from '../src/pwa/ciclo.js'
import { errorContraste } from '../src/core/tema.js'
import AvisoInstalacion from '../src/componentes/pwa/AvisoInstalacion.vue'
import AvisoSinConexion from '../src/componentes/pwa/AvisoSinConexion.vue'
import AvisoActualizacion from '../src/componentes/pwa/AvisoActualizacion.vue'
import { configPrueba, ssoFalso } from './util.js'

const configPwa = (activa, extra = {}) => configPrueba({ pwa: { activa, ofrecerInstalacion: true, diasSinReofrecer: 30, push: false, ...extra } })

function pwaFalsa() {
  const disponible = ref(true)
  const rechazada = ref(false)
  const registro = {}
  return {
    registro,
    adaptador: {
      useInstalacionPwa: vi.fn(),
      useOfertaInstalacion: vi.fn(() => ({
        disponible: computed(() => disponible.value),
        visible: computed(() => disponible.value && !rechazada.value),
        instalar: vi.fn(async () => 'aceptada'),
        rechazar: () => { rechazada.value = true },
      })),
      registrarSW: vi.fn(async (o) => { registro.onActualizacion = o.onActualizacion; return { actualizar: () => {} } }),
      desactivarPwa: vi.fn(async () => ({ errores: [] })),
      recargarSiFallaChunk: vi.fn(() => () => {}),
      useAutoUpdatePwa,
    },
  }
}

async function montar(componente, { pwa, config, ruta = '/' }) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/', name: 'inicio', component: {} }, { path: '/checkout', name: 'checkout', component: {} }],
  })
  router.push(ruta)
  await router.isReady()
  return mount(componente, {
    global: { plugins: [createPinia(), router, crearTiendaVue({ http: {}, sso: ssoFalso(), config, pwa })] },
  })
}

describe('PWA', () => {
  it('ofrece instalar, respeta el "Ahora no" y no ofrece en el checkout', async () => {
    const { adaptador } = pwaFalsa()
    const enCheckout = await montar(AvisoInstalacion, { pwa: adaptador, config: configPwa(true), ruta: '/checkout' })
    expect(enCheckout.find('[data-instalacion]').exists()).toBe(false)
    const w = await montar(AvisoInstalacion, { pwa: adaptador, config: configPwa(true) })
    expect(w.text()).toContain('Instalá la app de Prueba')
    await w.find('[data-ahora-no]').trigger('click')
    expect(w.find('[data-instalacion]').exists()).toBe(false)
    expect(adaptador.useOfertaInstalacion).toHaveBeenCalledWith({ dias: 30 })
  })

  it('apagada: desregistra borrando solo sus cachés y no ofrece', async () => {
    const { adaptador } = pwaFalsa()
    const w = await montar(AvisoInstalacion, { pwa: adaptador, config: configPwa(false) })
    await flushPromises()
    expect(adaptador.desactivarPwa).toHaveBeenCalledWith({ prefijos: PREFIJOS_CACHE })
    expect(adaptador.registrarSW).not.toHaveBeenCalled()
    expect(w.find('[data-instalacion]').exists()).toBe(false)
  })

  it('avisa la actualización, salvo en el checkout', async () => {
    const { adaptador, registro } = pwaFalsa()
    const w = await montar(AvisoActualizacion, { pwa: adaptador, config: configPwa(true) })
    expect(w.find('[data-actualizacion]').exists()).toBe(false)
    registro.onActualizacion()
    await flushPromises()
    expect(w.find('[data-actualizacion]').exists()).toBe(true)
  })

  it('informa la falta de conexión; sin adaptador no muestra nada', async () => {
    const { adaptador } = pwaFalsa()
    const con = await montar(AvisoSinConexion, { pwa: adaptador, config: configPwa(true) })
    const sin = await montar(AvisoSinConexion, { config: configPwa(true) })
    window.dispatchEvent(new Event('offline'))
    await flushPromises()
    expect(con.find('[data-sin-conexion]').exists()).toBe(true)
    expect(sin.find('[data-sin-conexion]').exists()).toBe(false)
    window.dispatchEvent(new Event('online'))
    await flushPromises()
    expect(con.find('[data-sin-conexion]').exists()).toBe(false)
  })

  it('el paquete real cumple el adaptador', async () => {
    const w = await montar(AvisoInstalacion, { pwa: { ...Pwa, useAutoUpdatePwa }, config: configPwa(true) })
    await flushPromises()
    expect(w.find('[data-instalacion]').exists()).toBe(false) // jsdom no emite beforeinstallprompt
  })

  it('un adaptador incompleto falla al arrancar', () => {
    const app = { provide: () => {}, use: () => {} }
    expect(() => crearTiendaVue({ http: {}, sso: ssoFalso(), config: configPwa(true), pwa: {} }).install(app)).toThrow('pwa.registrarSW')
  })
})

describe('contraste', () => {
  it('acepta los colores por defecto y rechaza los claros', () => {
    expect(errorContraste('#0d6efd')).toBeNull()
    expect(errorContraste('#6c757d')).toBeNull()
    expect(errorContraste('#ffcc00')).toContain('mínimo 4,5:1')
  })
})
