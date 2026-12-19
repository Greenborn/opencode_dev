<template>
  <div class="gb-telegram-asistente">
    <ol class="list-unstyled d-flex flex-wrap gap-2 mb-3">
      <li v-for="(etiqueta, i) in pasos" :key="etiqueta" class="d-flex align-items-center gap-1" :class="i <= paso ? 'text-success' : 'text-muted'">
        <span class="badge" :class="i < paso ? 'bg-success' : i === paso ? 'bg-primary' : 'bg-secondary'">{{ i + 1 }}</span>
        <span class="small">{{ etiqueta }}</span>
      </li>
    </ol>

    <section v-if="paso === 0">
      <p>Vas a crear el bot con <strong>@BotFather</strong>, el bot oficial de Telegram para crear bots. Es gratis y lleva un minuto.</p>
      <a class="btn btn-outline-primary mb-2" href="https://t.me/botfather" target="_blank" rel="noopener noreferrer">Abrir @BotFather en Telegram</a>
      <p class="small text-muted mb-0">Cuando se abra el chat, enviá el comando <code>/newbot</code>.</p>
    </section>

    <section v-else-if="paso === 1">
      <p>BotFather te pide dos datos, uno por mensaje:</p>
      <ul>
        <li><strong>Nombre</strong>: lo que ve la gente (ej. <em>Alertas Greenborn</em>).</li>
        <li><strong>Username</strong>: único y terminado en <code>bot</code> (ej. <code>alertas_greenborn_bot</code>).</li>
      </ul>
      <label class="form-label" for="gb-tg-asist-user">Username elegido (opcional, solo valida el formato)</label>
      <input id="gb-tg-asist-user" v-model.trim="username" class="form-control" placeholder="alertas_greenborn_bot" />
      <small v-if="username && !usernameValido" class="text-danger">Tiene que terminar en "bot" y usar solo letras, números y guion bajo.</small>
    </section>

    <section v-else-if="paso === 2">
      <p>BotFather te responde con un <strong>token</strong> (parece <code>123456789:AAE...</code>). Copialo, pegalo acá y verificalo. No lo compartas con nadie.</p>
      <div class="input-group mb-2">
        <input v-model.trim="token" type="password" class="form-control" autocomplete="off" placeholder="123456789:AAE..." :disabled="ocupado" />
        <button type="button" class="btn btn-info" :disabled="ocupado || !token" @click="verificar">Verificar</button>
      </div>
      <div v-if="info" class="alert alert-success py-2 small mb-0">Bot válido: <strong>{{ info.name }}</strong> (@{{ info.username }})</div>
    </section>

    <section v-else-if="paso === 3">
      <p>Abrí tu bot en Telegram (o agregalo a un grupo) y enviále <code>/start</code>. Después tocá <strong>Buscar chats</strong>.</p>
      <button type="button" class="btn btn-info mb-2" :disabled="ocupado" @click="buscarChats">Buscar chats</button>
      <p v-if="buscado && !chats.length" class="small text-muted">Todavía no hay chats. Revisá que le hayas enviado /start y probá de nuevo.</p>
      <div v-for="c in chats" :key="c.id" class="form-check border rounded p-2 mb-1">
        <input :id="`gb-tg-chat-${c.id}`" v-model="elegidos" type="checkbox" class="form-check-input" :value="String(c.id)" />
        <label class="form-check-label ms-1 small" :for="`gb-tg-chat-${c.id}`">
          <span class="badge bg-secondary me-1">{{ c.type }}</span>{{ c.title || c.first_name || c.username || c.id }} <code>{{ c.id }}</code>
        </label>
      </div>
      <label class="form-label mt-2" for="gb-tg-asist-ids">Chat IDs (separados por coma)</label>
      <input id="gb-tg-asist-ids" v-model.trim="chatIds" class="form-control" placeholder="123456789,-1001234567890" />
    </section>

    <section v-else>
      <p>Revisá los datos. Se van a cargar en el formulario del bot.</p>
      <ul class="small">
        <li>Bot: <strong v-if="info">{{ info.name }} (@{{ info.username }})</strong><span v-else>sin verificar</span></li>
        <li>Chat IDs: <code>{{ chatIds || 'ninguno (podés cargarlos después)' }}</code></li>
      </ul>
    </section>

    <div v-if="error" class="alert alert-danger py-2 small mt-3 mb-0">{{ error }}</div>

    <div class="d-flex justify-content-between mt-4">
      <button type="button" class="btn btn-secondary" :disabled="paso === 0 || ocupado" @click="paso--">Anterior</button>
      <button v-if="paso < pasos.length - 1" type="button" class="btn btn-success" :disabled="!puedeAvanzar || ocupado" @click="paso++">Siguiente</button>
      <button v-else type="button" class="btn btn-success" @click="usar">Usar estos datos</button>
    </div>
  </div>
</template>

<script>
import { useModal } from '@greenborn/vue-greenborn-modal-manager';

/**
 * Asistente paso a paso para crear un bot con @BotFather.
 * Se abre con mostrar_modal(GbTelegramAsistente, titulo, parametros).
 * parametros: { cliente, apiBase (opcional), onData({ bot_token, chat_ids }), _modal_cod }
 */
export default {
  name: 'GbTelegramAsistente',
  props: { parametros: { type: Object, required: true } },
  setup() {
    const { ocultar_modal } = useModal();
    return { ocultar_modal };
  },
  data() {
    return {
      pasos: ['BotFather', 'Nombre', 'Token', 'Chats', 'Listo'],
      paso: 0,
      username: '',
      token: '',
      info: null,
      chats: [],
      elegidos: [],
      chatIds: '',
      buscado: false,
      ocupado: false,
      error: '',
    };
  },
  computed: {
    usernameValido() {
      return /^[A-Za-z0-9_]{3,}bot$/i.test(this.username);
    },
    puedeAvanzar() {
      if (this.paso === 1) return !this.username || this.usernameValido;
      if (this.paso === 2) return !!this.info;
      return true;
    },
  },
  watch: {
    elegidos(ids) {
      this.chatIds = ids.join(',');
    },
    token() {
      this.info = null;
    },
  },
  methods: {
    async verificar() {
      this.error = '';
      this.ocupado = true;
      try {
        this.info = await this.parametros.cliente.verificarToken(this.token, this.parametros.apiBase);
      } catch (error) {
        console.error('Telegram: falló la verificación del token', error);
        this.info = null;
        this.error = `No se pudo validar el token: ${error.message}`;
      } finally {
        this.ocupado = false;
      }
    },
    async buscarChats() {
      this.error = '';
      this.ocupado = true;
      try {
        this.chats = await this.parametros.cliente.listarChats(this.token, this.parametros.apiBase);
        this.buscado = true;
      } catch (error) {
        console.error('Telegram: falló la búsqueda de chats', error);
        this.error = `No se pudieron obtener los chats: ${error.message}`;
      } finally {
        this.ocupado = false;
      }
    },
    usar() {
      this.parametros.onData?.({ bot_token: this.token, chat_ids: this.chatIds });
      this.ocultar_modal(this.parametros._modal_cod);
    },
  },
};
</script>
