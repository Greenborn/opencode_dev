import { createApp, h, ref } from 'vue';
import { ModalContainer } from '@greenborn/vue-greenborn-modal-manager';
import '@greenborn/vue-greenborn-modal-manager/style.css';
import '@greenborn/vue-table-editor/style.css';
import '@greenborn/vue-greenborn-node-editor/style.css';
import { FlujosAdmin } from '../src/index.js';
import { apiFalsa, socketFalso, simulacion } from './apiFalsa.js';

// Demo: backend y socket falsos. Todos los permisos concedidos (rol de administrador).
const permisos = new Set([
  'flujos.listar', 'flujos.ver', 'flujos.crear', 'flujos.editar', 'flujos.eliminar',
  'flujos.activar', 'flujos.ejecutar', 'flujos.historial',
]);

const CASOS = [
  'Paginado (32 flujos, 30 ejecuciones): seleccioná un flujo y pasá de página; Editar, Activar, Ejecutar y Eliminar se deshabilitan.',
  'El flujo 3 (Pérez & <b>Hijos</b>) debe verse literal en la lista y el nombre igual en Historial.',
  '"Falla la carga" + cambiar de pestaña (Historial / Flujos) o refrescar: aviso "No se pudieron cargar los datos"; si la tabla está vacía dice eso en vez de "Sin registros".',
  'Historial: estado y fechas salen de valueFormatters como texto; doble clic abre el detalle.',
  'Ocultá o reordená columnas y recargá la página: se conservan. "Borrar preferencias" las reinicia.',
];
const oscuro = ref(false);

function alternarOscuro(e) {
  oscuro.value = e.target.checked;
  document.documentElement.setAttribute('data-bs-theme', oscuro.value ? 'dark' : 'light');
}

function borrarPreferencias() {
  // Clave del adaptador localStorage por defecto de vue-table-editor.
  localStorage.removeItem('te_preferencias');
  location.reload();
}

createApp({
  render() {
    return h('div', [
      h('h4', 'Administración de flujos (demo)'),
      h('ul', { class: 'small' }, CASOS.map((c) => h('li', c))),
      h('div', { class: 'd-flex flex-wrap gap-3 mb-2 align-items-center' }, [
        h('label', [h('input', { type: 'checkbox', onChange: (e) => { simulacion.fallaCarga = e.target.checked; } }), ' Falla la carga']),
        h('label', [h('input', { type: 'checkbox', checked: oscuro.value, onChange: alternarOscuro }), ' Modo oscuro']),
        h('button', { type: 'button', class: 'btn btn-sm btn-outline-secondary', onClick: borrarPreferencias }, 'Borrar preferencias'),
      ]),
      h(FlujosAdmin, {
        api: apiFalsa,
        socket: socketFalso,
        tienePermiso: (p) => permisos.has(p),
      }),
      h(ModalContainer),
    ]);
  },
}).mount('#app');
