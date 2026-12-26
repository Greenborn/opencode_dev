import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { crearTiendaVue } from '../src/core/plugin.js'
import { ErrorApi } from '../src/core/errores.js'
import IngresarVista from '../src/tienda/vistas/cuenta/IngresarVista.vue'
import VerificarVista from '../src/tienda/vistas/cuenta/VerificarVista.vue'
import DomiciliosVista from '../src/tienda/vistas/cuenta/DomiciliosVista.vue'
import PedidosVista from '../src/tienda/vistas/cuenta/PedidosVista.vue'
import PerfilVista from '../src/tienda/vistas/cuenta/PerfilVista.vue'
import FormularioFacturacion from '../src/componentes/cuenta/FormularioFacturacion.vue'
import PasswordVista from '../src/tienda/vistas/cuenta/PasswordVista.vue'
import { volverSeguro } from '../src/componentes/cuenta/util.js'
import { configPrueba, ssoFalso } from './util.js'

const NOMBRES = ['inicio', 'productos', 'ingresar', 'registro', 'recuperar', 'verificar', 'cuenta', 'cuenta-pedidos', 'cuenta-pedido', 'cuenta-domicilios', 'cuenta-facturacion', 'cuenta-password']

async function montar(componente, { ruta = '/', http = {}, sso = ssoFalso({ token: 't' }), config = configPrueba() } = {}) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: {} },
      ...NOMBRES.map((name) => ({ name, path: name === 'cuenta-pedido' ? '/pedidos/:codigo' : `/${name}`, component: {} })),
    ],
  })
  router.push(ruta)
  await router.isReady()
  const vista = mount(componente, { global: { plugins: [createPinia(), router, crearTiendaVue({ http, sso, config })] } })
  await flushPromises()
  return { vista, router, sso }
}

describe('cuenta', () => {
  it('solo admite destinos internos', () => {
    expect(volverSeguro('/checkout')).toBe('/checkout')
    for (const malo of ['//otro.com', 'https://otro.com', '/\\otro.com', undefined, ['/a']]) expect(volverSeguro(malo)).toBeNull()
  })

  it('tras ingresar lee el perfil, une el carrito y vuelve', async () => {
    localStorage.setItem('tienda_carrito_token', 'abc')
    const sso = ssoFalso()
    const pasos = []
    sso.loginLocal = vi.fn(async () => pasos.push('login'))
    sso.fetchMe = vi.fn(async () => { pasos.push('me'); return { authenticated: true } })
    const http = { post: vi.fn(async () => { pasos.push('fusion'); return {} }) }
    const { vista, router } = await montar(IngresarVista, { ruta: '/ingresar?volver=/productos', sso, http })
    await vista.find('[name=email]').setValue('a@b.com')
    await vista.find('[name=password]').setValue('secreta12')
    await vista.find('form').trigger('submit')
    await flushPromises()
    expect(sso.loginLocal).toHaveBeenCalledWith('a@b.com', 'secreta12')
    expect(pasos).toEqual(['login', 'me', 'fusion'])
    expect(http.post.mock.calls[0][2].cabeceras).toEqual({ 'X-Carrito-Token': 'abc' })
    expect(router.currentRoute.value.path).toBe('/productos')
  })

  it('cambiar la contraseña valida antes de enviar', async () => {
    const http = { get: vi.fn(async () => ({ tiene_password: true })), post: vi.fn(async () => ({ mensaje: 'Contraseña actualizada' })) }
    const { vista } = await montar(PasswordVista, { http })
    const completar = async (actual, nueva, repetir) => {
      await vista.find('[name=password_actual]').setValue(actual)
      await vista.find('[name=password]').setValue(nueva)
      await vista.find('[name=repetir]').setValue(repetir)
      await vista.find('form').trigger('submit')
      await flushPromises()
    }
    await completar('secreta12', 'nueva-clave-22', 'otra')
    expect(http.post).not.toHaveBeenCalled()
    await completar('secreta12', 'nueva-clave-22', 'nueva-clave-22')
    expect(http.post).toHaveBeenCalledWith('/mi/password', { password_actual: 'secreta12', password: 'nueva-clave-22' })
    expect(vista.text()).toContain('Contraseña actualizada')
  })

  it('sin contraseña ofrece crearla por email', async () => {
    const { vista } = await montar(PasswordVista, { http: { get: async () => ({ tiene_password: false }) } })
    expect(vista.find('form').exists()).toBe(false)
    expect(vista.text()).toContain('Crear una contraseña por email')
  })

  it('verificar pide el token del fragmento y la contraseña', async () => {
    const http = { post: vi.fn(async () => ({ mensaje: 'Cuenta verificada' })) }
    const { vista } = await montar(VerificarVista, { ruta: '/verificar#t=TOKEN1', http })
    await vista.find('form').trigger('submit')
    expect(http.post).not.toHaveBeenCalled()
    await vista.find('[name=password]').setValue('secreta12')
    await vista.find('form').trigger('submit')
    await flushPromises()
    expect(http.post).toHaveBeenCalledWith('/cuenta/verificar', { token: 'TOKEN1', password: 'secreta12' })
    expect(vista.text()).toContain('Cuenta verificada')

    const sin = await montar(VerificarVista, { ruta: '/verificar', http })
    expect(sin.vista.find('form').exists()).toBe(false)
  })

  it('el listado escapa el HTML de los datos', async () => {
    const domicilio = {
      id: 1, alias: '<img src=x onerror=1>', destinatario: 'A', calle: 'C', numero: '1', localidad: 'L', provincia: 'P',
      codigo_postal: '7000', predeterminado: true,
    }
    const { vista } = await montar(DomiciliosVista, { http: { get: async () => [domicilio] } })
    expect(vista.find('img').exists()).toBe(false)
    expect(vista.text()).toContain('<img src=x onerror=1>')
  })

  it('pagina los pedidos en el servidor y abre el detalle', async () => {
    const pedido = { codigo: 'P-1', estado: 'confirmado', estado_pago: 'aprobado', total_cent: 1000, creado_en: '2026-01-01T12:00:00.000Z' }
    const http = { get: vi.fn(async () => ({ items: [pedido], total: 1 })) }
    const { vista, router } = await montar(PedidosVista, { http })
    expect(http.get).toHaveBeenCalledWith('/mi/pedidos', { params: { pagina: 1, por_pagina: 10 } })
    expect(vista.text()).toContain('Confirmado')
    await vista.find('button[title=Ver]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/pedidos/P-1')
  })

  it('con la sesión cerrada por un token vencido manda a ingresar', async () => {
    const sso = ssoFalso({ token: 'vencido' })
    const http = { get: async () => { sso.client.clearSession(); throw new ErrorApi('HTTP_400', 'unique_id requerido', { http: 400 }) } }
    const { router, vista } = await montar(PerfilVista, { ruta: '/cuenta', http, sso })
    expect(router.currentRoute.value.name).toBe('ingresar')
    expect(router.currentRoute.value.query.volver).toBe('/cuenta')
    expect(vista.text()).not.toContain('unique_id')
  })

  it('la baja confirma al servidor y cierra la sesión', async () => {
    const http = { get: async () => ({ email: 'a@b.com', acepta_novedades: false }), post: vi.fn(async () => ({})) }
    const { vista, router, sso } = await montar(PerfilVista, { ruta: '/cuenta', http })
    await vista.vm.darDeBaja()
    expect(http.post).toHaveBeenCalledWith('/mi/baja', { confirmar: true })
    expect(sso.isAuthenticated.value).toBe(false)
    expect(router.currentRoute.value.name).toBe('inicio')
  })

  it('facturación: responsable inscripto exige CUIT y no conserva uno inválido', async () => {
    const modelo = { tipo_persona: 'fisica', condicion_iva: 'consumidor_final', tipo_documento: 'DNI', numero_documento: '30111222' }
    const { vista } = await montar(FormularioFacturacionEnvuelto(modelo))
    await vista.find('[name=condicion_iva]').setValue('responsable_inscripto')
    expect(vista.vm.datos).toMatchObject({ tipo_documento: 'CUIT', numero_documento: '' })
    const cuit = vista.find('input[inputmode=numeric]')
    await cuit.setValue('20123456786')
    expect(vista.vm.datos.numero_documento).toBe('20123456786')
    await cuit.setValue('2012345678')
    expect(vista.vm.datos.numero_documento).toBe('2012345678')
    expect(cuit.element.value).toBe('20-12345678')
  })
})

function FormularioFacturacionEnvuelto(inicial) {
  return {
    components: { FormularioFacturacion },
    data: () => ({ datos: { ...inicial } }),
    template: '<FormularioFacturacion v-model="datos" />',
  }
}
