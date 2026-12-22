import { createApp, h } from 'vue';
import { ModalContainer } from '@greenborn/vue-greenborn-modal-manager';
import '@greenborn/vue-greenborn-modal-manager/style.css';
import '@greenborn/vue-table-editor/style.css';
import '@greenborn/vue-greenborn-node-editor/style.css';
import { FlujosAdmin } from '../src/index.js';
import { apiFalsa, socketFalso } from './apiFalsa.js';

// Demo: backend y socket falsos. Todos los permisos concedidos (rol de administrador).
const permisos = new Set([
  'flujos.listar', 'flujos.ver', 'flujos.crear', 'flujos.editar', 'flujos.eliminar',
  'flujos.activar', 'flujos.ejecutar', 'flujos.historial',
]);

createApp({
  render() {
    return h('div', [
      h('h4', 'Administración de flujos (demo)'),
      h(FlujosAdmin, {
        api: apiFalsa,
        socket: socketFalso,
        tienePermiso: (p) => permisos.has(p),
      }),
      h(ModalContainer),
    ]);
  },
}).mount('#app');
