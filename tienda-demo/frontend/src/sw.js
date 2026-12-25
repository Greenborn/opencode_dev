import { iniciarSw } from '@greenborn/vue-greenborn-pwa/sw'
import { registrarPushListener } from '@greenborn/vue-greenborn-notificaciones/sw'

iniciarSw(self, {
  manifest: self.__WB_MANIFEST,
  apiCache: false, // nada de /api se guarda
  sinConexion: { url: '/offline.html' },
  extender: (sw) => registrarPushListener(sw, {
    urlAlEnfocar: '/cuenta/pedidos', icon: '/pwa/icono-192.png', badge: '/pwa/icono-192.png',
  }),
})
