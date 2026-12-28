import {
  generateUniqueId,
  resolveStorageKeys,
  safeGet,
  safeSet,
} from './keys.js'

function normUrl(base) {
  return String(base || '').replace(/\/+$/, '')
}

/**
 * Crea un cliente SSO puro (framework-agnostic) que replica el servicio
 * `SSOAuthService` del frontend de referencia (GFC-Front / Angular).
 *
 * @param {object} config
 * @param {string} config.ssoBaseUrl      Base del servidor SSO, ej. "https://auth.greenborn.com.ar"
 * @param {string} config.ssoRedirect     Ruta de la app que procesa el callback, ej. "/login-redirect"
 * @param {string} [config.nodeApiBaseUrl] Base del API Node local, para verificar el perfil local ("user/sso-profile")
 * @param {string} [config.meEndpoint]    Ruta del perfil local para fetchMe, default "/user/me"
 * @param {string} [config.loginEndpoint] Ruta del login local, default "/login"
 * @param {string|false} [config.logoutEndpoint] Ruta del logout del back propio, default "/user/logout"; false/'' lo desactiva
 * @returns {object} Cliente SSO con login, handleCallback, verifySession, logout, loginLocal, fetchMe y helpers.
 */
export function createSsoClient(config = {}) {
  const {
    ssoBaseUrl = '',
    ssoRedirect = '/login-redirect',
    nodeApiBaseUrl = '',
    meEndpoint = '/user/me',
    loginEndpoint = '/login',
    logoutEndpoint = '/user/logout',
    preferenciasEndpoint = '/user/preferencias',
  } = config

  const keys = resolveStorageKeys(config)
  const ssoBase = normUrl(ssoBaseUrl)

  function login() {
    const uniqueId = getUniqueId()
    const currentUrl = window.location.href
    const inAppPath = (() => {
      try {
        return window.location.hash || window.location.pathname + window.location.search
      } catch {
        return ''
      }
    })()
    if (inAppPath && inAppPath !== '/login' && inAppPath !== '/login-redirect') {
      safeSet(keys.redirectUrl, currentUrl)
    }

    const params = new URLSearchParams({
      url_redireccion_app: window.location.origin + ssoRedirect,
      unique_id: uniqueId,
    })

    window.location.href = `${ssoBase}/auth/google?${params.toString()}`
  }

  async function handleCallback(temporalToken, uniqueId) {
    if (getUniqueId() !== uniqueId) {
      throw new Error('Unique ID no coincide')
    }

    const response = await fetch(`${ssoBase}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: temporalToken, unique_id: uniqueId }),
    })

    if (!response.ok) {
      const errText = await response.text().catch(() => '')
      console.error('SSO handleCallback: Error al obtener bearer token', response.status, errText)
      throw new Error('Error al obtener bearer token')
    }

    const data = await response.json()
    const bearerToken = data?.data?.bearer_token
    const ssoEmail = data?.data?.user?.email

    if (!bearerToken) {
      throw new Error('No se recibió bearer token del servidor SSO')
    }

    safeSet(keys.token, bearerToken)
    safeSet(keys.origin, 'sso')
    safeSet(keys.user, JSON.stringify(data?.data?.user || {}))

    if (nodeApiBaseUrl) {
      const profileResponse = await fetch(
        `${normUrl(nodeApiBaseUrl)}/user/sso-profile?unique_id=${uniqueId}`,
        { headers: { Authorization: `Bearer ${bearerToken}` } },
      )

      if (!profileResponse.ok) {
        clearSession()
        throw new Error('Error al verificar perfil local')
      }

      const profileData = await profileResponse.json()

      if (profileData?.exists && profileData?.user) {
        const pu = profileData.user
        return {
          exists: true,
          localUser: {
            id: pu.id,
            username: pu.username,
            email: pu.email,
            role_id: pu.role_id,
            roles: pu.roles || [],
            permisos: pu.permisos || [],
          },
          ssoEmail,
          bearer_token: bearerToken,
        }
      }

      return {
        exists: false,
        ssoEmail,
        bearer_token: bearerToken,
      }
    }

    return {
      exists: true,
      ssoEmail,
      bearer_token: bearerToken,
    }
  }

  async function verifySession() {
    const token = getToken()
    if (!token) {
      return { authenticated: false }
    }

    try {
      const response = await fetch(
        `${ssoBase}/auth/verify?unique_id=${getUniqueId()}`,
        { headers: { Authorization: `Bearer ${token}` } },
      )

      if (!response.ok) {
        const error = await response.json().catch(() => ({}))
        if (error.require_reauth) {
          clearSession()
          return { authenticated: false, requireReauth: true }
        }
        throw new Error('Token inválido')
      }

      const result = await response.json()
      safeSet(keys.user, JSON.stringify(result?.data?.user || {}))

      return {
        authenticated: true,
        user: result?.data?.user,
        extended: result?.data?.extended,
      }
    } catch (error) {
      clearSession()
      return { authenticated: false }
    }
  }

  async function fetchMe(baseUrl) {
    const token = getToken()
    const base = normUrl(baseUrl || nodeApiBaseUrl)
    if (!token) {
      return { success: false, authenticated: false, error: 'Sin token' }
    }
    if (!base) {
      return { success: false, authenticated: false, error: 'Sin nodeApiBaseUrl configurado' }
    }

    try {
      const response = await fetch(withUniqueId(`${base}${meEndpoint}`), {
        headers: { Authorization: `Bearer ${token}` },
      })

      if (!response.ok) {
        const error = await response.json().catch(() => ({}))
        if (error.require_reauth) {
          return { success: false, authenticated: false, requireReauth: true }
        }
        return { success: false, authenticated: false, error: 'Error al obtener perfil local' }
      }

      const result = await response.json()
      const user = result?.data?.user ?? result?.user
      if (user) {
        safeSet(keys.user, JSON.stringify(user))
      }

      return {
        success: true,
        authenticated: true,
        user: user || null,
        roles: user?.roles || [],
        permisos: user?.permisos || [],
      }
    } catch (error) {
      console.error('SSO fetchMe: error', error)
      return { success: false, authenticated: false, error: error.message }
    }
  }

  async function loginLocal(username, password) {
    const base = normUrl(nodeApiBaseUrl)
    if (!base) {
      throw new Error('Login local requiere nodeApiBaseUrl')
    }
    if (!username || !password) {
      throw new Error('Usuario y contraseña requeridos')
    }

    const response = await fetch(`${base}${loginEndpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    })

    const body = await response.json().catch(() => ({}))

    if (!response.ok || !body?.success) {
      // El error lleva el código y el cuerpo de la respuesta (ej. code 'ACCOUNT_SUSPENDED' con datos extra)
      const err = new Error(body?.message || 'Credenciales inválidas')
      err.status = response.status
      err.code = body?.code
      err.data = body
      throw err
    }

    const bearerToken = body?.data?.token
    if (!bearerToken) {
      throw new Error('No se recibió token del servidor')
    }

    safeSet(keys.token, bearerToken)
    safeSet(keys.origin, 'local')
    safeSet(keys.user, JSON.stringify(body?.data?.user || {}))

    return {
      success: true,
      user: body?.data?.user || null,
      bearer_token: bearerToken,
    }
  }

  const LOGOUT_TIMEOUT_MS = 5000

  // POST con tiempo máximo, que incluye leer el cuerpo; lanza si falla la red o vence el plazo.
  async function postConTimeout(url, token) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), LOGOUT_TIMEOUT_MS)
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        signal: controller.signal,
      })
      if (!response.ok) return { ok: false, status: response.status, body: null }
      const body = await response.json().catch((error) => {
        console.error('SSO logout: respuesta no válida', error?.message || error)
        return null
      })
      return { ok: true, status: response.status, body }
    } finally {
      clearTimeout(timer)
    }
  }

  async function logout() {
    const token = getToken()
    const uniqueId = getUniqueId()
    const origen = safeGet(keys.origin)
    try {
      if (token) {
        let local = origen === 'local'
        let ssoRevocado = false
        if (nodeApiBaseUrl && logoutEndpoint) {
          try {
            const url = `${normUrl(nodeApiBaseUrl)}${logoutEndpoint}?unique_id=${encodeURIComponent(uniqueId)}`
            const response = await postConTimeout(url, token)
            if (response.ok) {
              const { body } = response
              if (body?.data?.local === true) local = true
              ssoRevocado = body?.data?.sso === true
            } else {
              console.error('SSO logout: el back respondió', response.status)
            }
          } catch (error) {
            console.error('SSO logout: error al cerrar sesión en el back:', error?.message || error)
          }
        }
        if (!local && !ssoRevocado) {
          try {
            await postConTimeout(`${ssoBase}/auth/logout?unique_id=${encodeURIComponent(uniqueId)}`, token)
          } catch (error) {
            console.error('Error al cerrar sesión SSO:', error?.message || error)
          }
        }
      }
    } finally {
      clearSession()
    }
  }

  function getToken() {
    return safeGet(keys.token)
  }

  function getUser() {
    const raw = safeGet(keys.user)
    if (!raw) return null
    try {
      return JSON.parse(raw)
    } catch {
      return null
    }
  }

  function isSSOSession() {
    return safeGet(keys.token) !== null
  }

  function getUniqueId() {
    let id = safeGet(keys.uniqueId)
    if (!id) {
      id = generateUniqueId()
      safeSet(keys.uniqueId, id)
    }
    return id
  }

  function getAndClearRedirectUrl() {
    const url = safeGet(keys.redirectUrl)
    safeSet(keys.redirectUrl, null)
    return url
  }

  function clearSession() {
    safeSet(keys.token, null)
    safeSet(keys.user, null)
    safeSet(keys.redirectUrl, null)
    safeSet(keys.uniqueId, null)
    safeSet(keys.origin, null)
  }

  // El back exige unique_id en la query para validar tokens SSO (con token local lo ignora).
  function withUniqueId(url) {
    const separador = url.includes('?') ? '&' : '?'
    return `${url}${separador}unique_id=${encodeURIComponent(getUniqueId())}`
  }

  // ---- Preferencias de usuario (requiere el router de preferencias del back) ----

  function urlPreferencias(clave) {
    const base = normUrl(nodeApiBaseUrl)
    if (!base) {
      throw new Error('Sin nodeApiBaseUrl configurado para preferencias')
    }
    const sufijo = clave === undefined ? '' : `/${encodeURIComponent(clave)}`
    return withUniqueId(`${base}${preferenciasEndpoint}${sufijo}`)
  }

  function cabecerasPreferencias() {
    const token = getToken()
    if (!token) {
      throw new Error('Sin sesión SSO para preferencias')
    }
    return { Authorization: `Bearer ${token}` }
  }

  async function respuestaPreferencias(response, operacion) {
    const body = await response.json().catch((err) => {
      console.error(`SSO preferencias (${operacion}): respuesta no JSON`, err)
      return {}
    })
    if (!response.ok || body.success !== true) {
      const mensaje = typeof body.message === 'string' ? body.message : `Error en preferencias (${operacion}): ${response.status}`
      throw new Error(mensaje)
    }
    return body.data
  }

  /** Devuelve { clave: valor } con todas las preferencias del usuario. */
  async function obtenerPreferencias() {
    const response = await fetch(urlPreferencias(), { headers: cabecerasPreferencias() })
    return respuestaPreferencias(response, 'listar')
  }

  /** Guarda una preferencia del usuario. */
  async function guardarPreferencia(clave, valor) {
    const response = await fetch(urlPreferencias(clave), {
      method: 'PUT',
      headers: { ...cabecerasPreferencias(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ valor }),
    })
    return respuestaPreferencias(response, 'guardar')
  }

  /** Elimina una preferencia del usuario. */
  async function eliminarPreferencia(clave) {
    const response = await fetch(urlPreferencias(clave), {
      method: 'DELETE',
      headers: cabecerasPreferencias(),
    })
    return respuestaPreferencias(response, 'eliminar')
  }

  return {
    login,
    loginLocal,
    handleCallback,
    verifySession,
    fetchMe,
    logout,
    getToken,
    getUser,
    isSSOSession,
    getUniqueId,
    getAndClearRedirectUrl,
    clearSession,
    obtenerPreferencias,
    guardarPreferencia,
    eliminarPreferencia,
  }
}
