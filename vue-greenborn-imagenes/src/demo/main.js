import { createApp, ref } from 'vue'
import App from './App.vue'
import GbImagenes from '../index.js'

// En una aplicación real es la instancia de @greenborn/vue-greenborn-sso-front.
const accessToken = ref(null)
const sso = { accessToken, getToken: () => accessToken.value, getUniqueId: () => 'demo' }

createApp(App, { accessToken }).use(GbImagenes, { base: '/api/imagenes', sso }).mount('#app')
