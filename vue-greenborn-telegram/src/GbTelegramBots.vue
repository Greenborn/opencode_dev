<template>
  <div class="gb-telegram-bots">
    <div class="d-flex justify-content-between align-items-center mb-3">
      <h5 class="mb-0">Bots de Telegram</h5>
      <button v-if="puede('crear')" type="button" class="btn btn-primary btn-sm" @click="abrirAlta">
        Nuevo bot
      </button>
    </div>

    <div v-if="cargando" class="text-muted small">Cargando…</div>
    <div v-else-if="bots.length === 0" class="text-muted small">No hay bots configurados.</div>

    <div v-else class="table-responsive">
      <table class="table table-sm align-middle">
        <thead>
          <tr>
            <th>Nombre</th>
            <th>Token</th>
            <th>Chats</th>
            <th>Activo</th>
            <th v-for="campo in camposExtra" :key="campo.name">{{ campo.label }}</th>
            <th class="text-end">Acciones</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="bot in bots" :key="bot.id">
            <td>{{ bot.nombre }}</td>
            <td>{{ bot.hasToken ? 'Configurado' : 'Sin token' }}</td>
            <td>{{ bot.chatIdsCount }}</td>
            <td>{{ bot.activo ? 'Sí' : 'No' }}</td>
            <td v-for="campo in camposExtra" :key="campo.name">{{ bot[campo.name] ? 'Sí' : 'No' }}</td>
            <td class="text-end text-nowrap">
              <button v-if="puede('probar')" type="button" class="btn btn-outline-secondary btn-sm me-1" @click="probar(bot)">
                Probar
              </button>
              <button v-if="puede('editar')" type="button" class="btn btn-outline-primary btn-sm me-1" @click="abrirEdicion(bot)">
                Editar
              </button>
              <button v-if="puede('eliminar')" type="button" class="btn btn-outline-danger btn-sm" @click="confirmarEliminar(bot)">
                Eliminar
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script>
import { useModal } from '@greenborn/vue-greenborn-modal-manager';
import { crearClienteTelegram } from './cliente.js';
import GbTelegramBotForm from './GbTelegramBotForm.vue';

/**
 * Panel de administración de bots de Telegram.
 *
 * Props:
 *  - apiBase (requerido): prefijo del router del backend, ej. '/api/telegram'.
 *  - puede (requerido): función (accion) => boolean. Recibe 'listar', 'crear',
 *    'editar', 'eliminar', 'probar'. Suele salir de los permisos del SSO
 *    (`telegram.<accion>`). Las acciones no permitidas se ocultan; el backend
 *    igual valida cada ruta.
 *  - camposExtra: flags propios del proyecto, igual que en el backend:
 *    [{ name: 'notificar_jugadas', label: 'Notificar jugadas', default: false }].
 *
 * Requiere <ModalContainer /> montado (vue-greenborn-modal-manager).
 */
export default {
  name: 'GbTelegramBots',
  props: {
    apiBase: { type: String, required: true },
    puede: { type: Function, required: true },
    camposExtra: { type: Array, default: () => [] },
  },
  emits: ['cambio'],
  setup() {
    const { mostrar_modal, mostrar_alerta, mostrar_confirm } = useModal();
    return { mostrar_modal, mostrar_alerta, mostrar_confirm };
  },
  data() {
    return { bots: [], cargando: false };
  },
  computed: {
    cliente() {
      return crearClienteTelegram({ apiBase: this.apiBase });
    },
  },
  mounted() {
    if (!this.puede('listar')) {
      console.error('Telegram: el usuario no tiene permiso para listar bots');
      return;
    }
    this.recargar();
  },
  methods: {
    async recargar() {
      this.cargando = true;
      try {
        const data = await this.cliente.listar();
        this.bots = data.bots;
      } catch (error) {
        console.error('Telegram: no se pudieron cargar los bots', error);
        this.mostrar_alerta(`No se pudieron cargar los bots: ${error.message}`, { tipo: 'error' });
      } finally {
        this.cargando = false;
      }
    },
    parametrosFormulario(bot) {
      return {
        cliente: this.cliente,
        bot,
        camposExtra: this.camposExtra,
        onGuardado: () => {
          this.recargar();
          this.$emit('cambio');
        },
      };
    },
    abrirAlta() {
      this.mostrar_modal(GbTelegramBotForm, 'Nuevo bot de Telegram', this.parametrosFormulario(null));
    },
    abrirEdicion(bot) {
      this.mostrar_modal(GbTelegramBotForm, `Editar bot: ${bot.nombre}`, this.parametrosFormulario(bot));
    },
    async probar(bot) {
      try {
        await this.cliente.probar(bot.id);
        this.mostrar_alerta(`Mensaje de prueba enviado con "${bot.nombre}".`, { tipo: 'success' });
      } catch (error) {
        console.error('Telegram: falló la prueba de envío', error);
        this.mostrar_alerta(`No se pudo enviar la prueba: ${error.message}`, { tipo: 'error' });
      }
    },
    confirmarEliminar(bot) {
      this.mostrar_confirm({
        title: 'Eliminar bot',
        text: `¿Eliminar el bot "${bot.nombre}"? Los totems asignados quedan sin bot.`,
        texto_plano: true,
        severity_confirmar: 'danger',
        confirmar_accion: async () => {
          try {
            await this.cliente.eliminar(bot.id);
            await this.recargar();
            this.$emit('cambio');
          } catch (error) {
            console.error('Telegram: falló la eliminación del bot', error);
            this.mostrar_alerta(`No se pudo eliminar: ${error.message}`, { tipo: 'error' });
          }
        },
      });
    },
  },
};
</script>
