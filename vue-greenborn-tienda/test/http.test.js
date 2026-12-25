import { beforeEach, describe, expect, it, vi } from 'vitest'
import { crearHttpTienda } from '../src/core/http.js'
import { cargarConfigTienda } from '../src/core/config.js'
import { configPrueba, respuesta, ssoFalso } from './util.js'

beforeEach(() => {
  localStorage.clear()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})

const crear = (fetch, sso = ssoFalso()) => crearHttpTienda({ baseUrl: '/api/tienda/', sso, fetch })

describe('cliente HTTP', () => {
  it('exige baseUrl y sso', () => {
    expect(() => crearHttpTienda({ sso: ssoFalso() })).toThrow('baseUrl')
    expect(() => crearHttpTienda({ baseUrl: '/x' })).toThrow('sso')
  })

  it('devuelve data y omite parámetros vacíos, sin sesión no manda credenciales propias', async () => {
    const fetch = vi.fn(async () => respuesta({ status: true, data: [1] }))
    await expect(crear(fetch).get('/productos', { params: { q: 'a b', marca: '', x: undefined, ids: [1, 2] } })).resolves.toEqual([1])
    const [url, opciones] = fetch.mock.calls[0]
    expect(url).toBe('/api/tienda/productos?q=a+b&ids=1%2C2')
    expect(opciones.headers.Authorization).toBeUndefined()
  })

  it('con sesión de Google manda unique_id y con login local no', async () => {
    const fetch = vi.fn(async () => respuesta({ status: true, data: null }))
    const http = crear(fetch, ssoFalso({ token: 't' }))
    localStorage.setItem('sso_session_origin', 'sso')
    await http.get('/mi/perfil')
    localStorage.setItem('sso_session_origin', 'local')
    await http.get('/mi/perfil')
    expect(fetch.mock.calls[0][0]).toBe('/api/tienda/mi/perfil?unique_id=u-1')
    expect(fetch.mock.calls[1][0]).toBe('/api/tienda/mi/perfil')
    expect(fetch.mock.calls[1][1].headers.Authorization).toBe('Bearer t')
  })

  it('convierte el error de la API y conserva errores por campo', async () => {
    const http = crear(async () => respuesta({ status: false, codigo: 'VALIDACION', message: 'Datos inválidos', errors: { a: 'x' } }, 400))
    await expect(http.post('/x', {})).rejects.toMatchObject({ codigo: 'VALIDACION', http: 400, errores: { a: 'x' }, response: { status: 400 } })
  })

  it('cierra la sesión vencida', async () => {
    const sso = ssoFalso({ token: 't' })
    const http = crear(async () => respuesta({ success: false, message: 'Sesión expirada' }, 401), sso)
    await expect(http.get('/mi/perfil')).rejects.toMatchObject({ http: 401 })
    expect(sso.isAuthenticated.value).toBe(false)
  })

  it('informa falta de conexión y respuestas que no son JSON', async () => {
    await expect(crear(async () => { throw new TypeError('red') }).get('/x')).rejects.toMatchObject({ codigo: 'SIN_CONEXION' })
    await expect(crear(async () => new Response('<html>', { status: 502 })).get('/x')).rejects.toMatchObject({ codigo: 'RESPUESTA_INVALIDA' })
  })

  it('cargarConfigTienda rechaza una configuración incompleta', async () => {
    const buena = crear(async () => respuesta({ status: true, data: configPrueba() }))
    await expect(cargarConfigTienda(buena)).resolves.toHaveProperty('marca')
    const mala = crear(async () => respuesta({ status: true, data: { marca: {} } }))
    await expect(cargarConfigTienda(mala)).rejects.toMatchObject({ codigo: 'CONFIG_INVALIDA' })
  })
})
