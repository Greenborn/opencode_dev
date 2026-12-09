import { randomBytes } from 'node:crypto';
import { auth as googleAuth } from '@googleapis/drive';
import { GoogleError, requerido } from './errors.js';

export const DEFAULT_SCOPES = Object.freeze([
  'openid',
  'email',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/gmail.drafts.create',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/calendar.app.created',
]);

const SCOPES_BASICOS = new Set(['openid', 'email', 'profile']);

/** Valida scopes pedidos en una llamada: strings no vacíos, básicos de OpenID o URLs https de googleapis.com. */
export function validarScopes(scopes) {
  if (!Array.isArray(scopes) || scopes.length === 0) {
    throw new GoogleError('SCOPES_INVALIDOS', 'scopes debe ser un array no vacío de strings');
  }
  for (const scope of scopes) {
    if (typeof scope !== 'string' || scope.trim() === '' || scope !== scope.trim()) {
      throw new GoogleError('SCOPES_INVALIDOS', 'Cada scope debe ser un string no vacío');
    }
    if (SCOPES_BASICOS.has(scope)) continue;
    let url;
    try {
      url = new URL(scope);
    } catch (error) {
      console.log('[greenborn-google] scope no es una URL:', error.name);
      throw new GoogleError('SCOPES_INVALIDOS', `Scope no permitido: ${scope}`);
    }
    if (url.protocol !== 'https:' || url.hostname !== 'www.googleapis.com') {
      throw new GoogleError('SCOPES_INVALIDOS', `Scope no permitido: ${scope}`);
    }
  }
  return [...new Set(scopes)];
}

const STATE_TTL = 10 * 60 * 1000;
const SINGLE_KEY = '__single__';

export function parseClientJson(input) {
  requerido(input, 'clientJson');
  let json = input;
  if (typeof input === 'string' || Buffer.isBuffer(input)) {
    try {
      json = JSON.parse(input.toString());
    } catch (error) {
      // El detalle del parser puede incluir fragmentos del secreto: se registra solo el tipo.
      console.log('[greenborn-google] JSON de cliente ilegible:', error.name);
      throw new GoogleError('CLIENTE_INVALIDO', 'El JSON de cliente no es un JSON válido');
    }
  }
  const data = json?.web ?? json?.installed;
  if (!data?.client_id || !data?.client_secret) {
    throw new GoogleError('CLIENTE_INVALIDO', 'Se espera el JSON de cliente OAuth de Google (claves "web" o "installed" con client_id y client_secret)');
  }
  return {
    clientId: data.client_id,
    clientSecret: data.client_secret,
    redirectUris: data.redirect_uris ?? [],
  };
}

function emailDeIdToken(idToken) {
  if (!idToken) return null;
  // Recibido directamente del endpoint de tokens de Google por TLS: no se re-verifica la firma.
  const payload = JSON.parse(Buffer.from(idToken.split('.')[1], 'base64url').toString('utf8'));
  return payload.email ?? null;
}

export function createAuth({ storage, mode, scopes, clientJson, logger, createOAuthClient }) {
  const fijo = clientJson ? parseClientJson(clientJson) : null;
  const nuevoOAuth = createOAuthClient ?? ((opts) => new googleAuth.OAuth2(opts));

  function userKey(userId) {
    if (mode === 'single') return SINGLE_KEY;
    return String(requerido(userId, 'userId'));
  }

  async function getClientConfig() {
    const config = fijo ?? (await storage.get('client'));
    if (!config) {
      throw new GoogleError('CLIENTE_NO_CONFIGURADO', 'No se importó el JSON de cliente de Google', 503);
    }
    return config;
  }

  async function oauth(redirectUri) {
    const { clientId, clientSecret } = await getClientConfig();
    return nuevoOAuth({ clientId, clientSecret, redirectUri });
  }

  async function importClient(input) {
    if (fijo) throw new GoogleError('CLIENTE_FIJO', 'El cliente ya está definido por la opción clientJson', 409);
    const config = parseClientJson(input);
    await storage.set('client', config);
    return { clientId: config.clientId, redirectUris: config.redirectUris };
  }

  async function getAuthUrl({ redirectUri, userId, loginHint, scopes: extra } = {}) {
    requerido(redirectUri, 'redirectUri');
    // Pedido incremental: solo los scopes indicados, sumados a los ya concedidos por include_granted_scopes.
    const incremental = extra !== undefined ? validarScopes(extra) : null;
    const key = userKey(userId);
    const client = await oauth(redirectUri);
    const state = randomBytes(32).toString('base64url');
    await storage.purgeExpired();
    await storage.set(`state:${state}`, { key, redirectUri }, Date.now() + STATE_TTL);
    const url = client.generateAuthUrl({
      access_type: 'offline',
      prompt: 'consent',
      scope: incremental ?? [...scopes],
      ...(incremental ? { include_granted_scopes: true } : {}),
      state,
      ...(loginHint ? { login_hint: loginHint } : {}),
    });
    return { url, state };
  }

  async function handleCallback({ code, state, userId } = {}) {
    requerido(code, 'code');
    requerido(state, 'state');
    const pendiente = await storage.get(`state:${state}`);
    const invalido = () => new GoogleError('STATE_INVALIDO', 'El parámetro state es inválido, ya fue usado o venció');
    if (!pendiente) throw invalido();
    if (userId !== undefined && userKey(userId) !== pendiente.key) throw invalido();
    if (!(await storage.del(`state:${state}`))) throw invalido();

    const client = await oauth(pendiente.redirectUri);
    const { tokens } = await client.getToken(code);
    const anterior = await storage.get(`tokens:${pendiente.key}`);
    const email = emailDeIdToken(tokens.id_token);
    const { id_token: _descartado, ...resto } = tokens;
    // Solo se conserva el refresh_token anterior si es de la misma cuenta de Google.
    if (!resto.refresh_token && anterior && anterior.email === email) {
      resto.refresh_token = anterior.tokens.refresh_token;
    }
    await storage.set(`tokens:${pendiente.key}`, { email, tokens: resto });
    return { userId: mode === 'single' ? null : pendiente.key, email, scopes: resto.scope?.split(' ') ?? [] };
  }

  async function getStatus(userId) {
    const sesion = await storage.get(`tokens:${userKey(userId)}`);
    if (!sesion) return { connected: false, email: null, scopes: [] };
    return { connected: true, email: sesion.email, scopes: sesion.tokens.scope?.split(' ') ?? [] };
  }

  async function logout(userId) {
    const key = `tokens:${userKey(userId)}`;
    const sesion = await storage.get(key);
    if (!sesion) return { revoked: false };
    await storage.del(key);
    try {
      const client = await oauth();
      await client.revokeToken(sesion.tokens.refresh_token ?? sesion.tokens.access_token);
      return { revoked: true };
    } catch (error) {
      // La sesión local ya se borró; se informa que Google no confirmó la revocación.
      logger.error('[greenborn-google] no se pudo revocar el token:', error.message);
      return { revoked: false };
    }
  }

  /** Ejecuta `fn(oauthClient)` y persiste los tokens renovados. */
  async function withClient(userId, fn) {
    const key = `tokens:${userKey(userId)}`;
    const sesion = await storage.get(key);
    const sinSesion = () => new GoogleError('SIN_SESION', 'No hay una sesión de Google iniciada', 401);
    if (!sesion) throw sinSesion();
    const client = await oauth();
    client.setCredentials(sesion.tokens);
    let renovados = null;
    client.on('tokens', (tokens) => { renovados = tokens; });

    async function persistir() {
      if (!renovados) return;
      const actual = await storage.get(key);
      if (!actual) return; // se cerró la sesión mientras tanto
      const { id_token: _descartado, ...resto } = renovados;
      await storage.set(key, { email: actual.email, tokens: { ...actual.tokens, ...resto } });
    }

    try {
      return await fn(client);
    } catch (error) {
      if (error.response?.data?.error === 'invalid_grant') {
        logger.error('[greenborn-google] Google rechazó el refresh token; se borra la sesión');
        await storage.del(key);
        throw sinSesion();
      }
      throw error;
    } finally {
      await persistir();
    }
  }

  return { importClient, getAuthUrl, handleCallback, getStatus, logout, withClient };
}
