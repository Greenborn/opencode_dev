import SsoCallback from './components/SsoCallback.vue'
import SsoSplash from './components/SsoSplash.vue'
import { useSsoAuth, installSso } from './composables/useSsoAuth.js'
import { useSsoSocket } from './composables/useSsoSocket.js'
import { useAutoUpdatePwa, activarSwNuevo, recargarConVersion } from './composables/useAutoUpdatePwa.js'
import { createSsoClient } from './core/ssoClient.js'
import { createSocketClient } from './core/socketClient.js'
import {
  SSO_TOKEN_KEY,
  SSO_USER_KEY,
  SSO_REDIRECT_URL_KEY,
  SSO_CLIENT_UNIQUE_ID,
  resolveStorageKeys,
} from './core/keys.js'

export {
  SsoCallback,
  SsoCallback as default,
  SsoSplash,
  useSsoAuth,
  installSso,
  useSsoSocket,
  useAutoUpdatePwa,
  activarSwNuevo,
  recargarConVersion,
  createSsoClient,
  createSocketClient,
  resolveStorageKeys,
  SSO_TOKEN_KEY,
  SSO_USER_KEY,
  SSO_REDIRECT_URL_KEY,
  SSO_CLIENT_UNIQUE_ID,
}
