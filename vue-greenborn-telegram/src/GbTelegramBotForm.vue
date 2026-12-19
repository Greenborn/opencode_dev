<template>
  <form class="gb-telegram-form" @submit.prevent="guardar">
    <div class="mb-3">
      <label class="form-label">Nombre</label>
      <input v-model.trim="form.nombre" class="form-control" required maxlength="100" />
    </div>

    <div v-if="!esEdicion" class="mb-3">
      <button type="button" class="btn btn-info btn-sm" :disabled="ocupado" @click="abrirAsistente">
        Crear bot paso a paso
      </button>
      <span class="form-text ms-2">Te guía con @BotFather, valida el token y busca los chats.</span>
    </div>

    <div class="mb-3">
      <label class="form-label">Token del bot</label>
      <div class="input-group">
        <input
          v-model.trim="form.bot_token"
          type="password"
          class="form-control"
          autocomplete="off"
          :required="!esEdicion"
          :placeholder="esEdicion ? 'Dejar vacío para mantener el token actual' : ''"
        />
        <button type="button" class="btn btn-outline-secondary" :disabled="ocupado" @click="verificar">
          Verificar
        </button>
      </div>
    </div>

    <div class="mb-3">
      <label class="form-label">Chat IDs (separados por coma)</label>
      <div class="input-group">
        <input v-model.trim="form.chat_ids" class="form-control" placeholder="111111,-1002222" />
        <button type="button" class="btn btn-outline-secondary" :disabled="ocupado || !form.bot_token" @click="descubrirChats">
          Buscar chats
        </button>
      </div>
      <div class="form-text">Para descubrir un chat, enviá /start al bot desde Telegram y luego usá "Buscar chats".</div>
    </div>

    <div class="mb-3">
      <label class="form-label">URL de la API (opcional)</label>
      <input v-model.trim="form.api_base" class="form-control" placeholder="https://api.telegram.org" />
    </div>

    <div class="form-check mb-2">
      <input id="gb-tg-activo" v-model="form.activo" class="form-check-input" type="checkbox" />
      <label class="form-check-label" for="gb-tg-activo">Activo</label>
    </div>

    <div v-for="campo in camposExtra" :key="campo.name" class="form-check mb-2">
      <input :id="`gb-tg-${campo.name}`" v-model="form[campo.name]" class="form-check-input" type="checkbox" />
      <label class="form-check-label" :for="`gb-tg-${campo.name}`">{{ campo.label }}</label>
    </div>

    <div v-if="mensaje" class="alert alert-info py-2 small mt-3 mb-0" role="status">{{ mensaje }}</div>

    <div class="d-flex justify-content-end gap-2 mt-4">
      <button type="button" class="btn btn-secondary" @click="cancelar">Cancelar</button>
      <button type="submit" class="btn btn-primary" :disabled="ocupado">Guardar</button>
    </div>
  </form>
</template>

<script>
import { useModal } from '@greenborn/vue-greenborn-modal-manager';
import GbTelegramAsistente from './GbTelegramAsistente.vue';

/**
 * Formulario de alta/edición. Se abre con mostrar_modal(GbTelegramBotForm, titulo, parametros).
 * parametros: { cliente, bot (opcional), camposExtra, onGuardado, _modal_cod }
 * Se oculta con ocultar_modal(parametros._modal_cod), como exige el gestor de modales.
 */
export default {
  name: 'GbTelegramBotForm',
  props: {
    parametros: { type: Object, required: true },
  },
  data() {
    const bot = this.parametros.bot ?? null;
    const form = {
      nombre: bot?.nombre ?? '',
      bot_token: '',
      chat_ids: bot?.chatIds ?? '',
      api_base: bot?.apiBase ?? '',
      activo: bot ? bot.activo : true,
    };
    for (const campo of this.parametros.camposExtra ?? []) {
      form[campo.name] = bot ? !!bot[campo.name] : !!campo.default;
    }
    return { form, ocupado: false, mensaje: '' };
  },
  computed: {
    esEdicion() {
      return this.parametros.bot != null;
    },
    camposExtra() {
      return this.parametros.camposExtra ?? [];
    },
  },
  setup() {
    const { ocultar_modal, mostrar_alerta, mostrar_modal } = useModal();
    return { ocultar_modal, mostrar_alerta, mostrar_modal };
  },
  methods: {
    cancelar() {
      this.ocultar_modal(this.parametros._modal_cod);
    },
    abrirAsistente() {
      this.mostrar_modal(GbTelegramAsistente, 'Crear bot de Telegram', {
        cliente: this.parametros.cliente,
        apiBase: this.form.api_base,
        onData: ({ bot_token, chat_ids }) => {
          this.form.bot_token = bot_token;
          if (chat_ids) this.form.chat_ids = chat_ids;
        },
      }, { size: 'lg' });
    },
    async verificar() {
      this.ocupado = true;
      try {
        const info = await this.parametros.cliente.verificarToken(this.form.bot_token, this.form.api_base);
        this.mensaje = `Token válido: @${info.username ?? '?'} (${info.name ?? 'sin nombre'})`;
      } catch (error) {
        console.error('Telegram: falló la verificación del token', error);
        this.mensaje = `No se pudo validar el token: ${error.message}`;
      } finally {
        this.ocupado = false;
      }
    },
    async descubrirChats() {
      this.ocupado = true;
      try {
        const chats = await this.parametros.cliente.listarChats(this.form.bot_token, this.form.api_base);
        if (chats.length === 0) {
          this.mensaje = 'No hay chats. Enviá /start al bot desde Telegram y volvé a intentar.';
        } else {
          const lista = chats.map((c) => `${c.id} (${c.title ?? c.first_name ?? c.username ?? c.type})`).join('\n');
          this.mensaje = `Chats encontrados:\n${lista}\nCopiá los IDs deseados en "Chat IDs".`;
        }
      } catch (error) {
        console.error('Telegram: falló la búsqueda de chats', error);
        this.mensaje = `No se pudieron obtener los chats: ${error.message}`;
      } finally {
        this.ocupado = false;
      }
    },
    async guardar() {
      this.ocupado = true;
      this.mensaje = '';
      const datos = { ...this.form };
      if (this.esEdicion && !datos.bot_token) delete datos.bot_token;
      try {
        const cliente = this.parametros.cliente;
        const guardado = this.esEdicion
          ? await cliente.actualizar(this.parametros.bot.id, datos)
          : await cliente.crear(datos);
        this.parametros.onGuardado?.(guardado);
        this.ocultar_modal(this.parametros._modal_cod);
      } catch (error) {
        console.error('Telegram: falló el guardado del bot', error);
        this.mensaje = error.message;
      } finally {
        this.ocupado = false;
      }
    },
  },
};
</script>
