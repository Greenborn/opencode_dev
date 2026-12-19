import { Server } from 'socket.io';
import { normalizeUniqueId, tokenPreview, isSessionGone } from './utils.js';
import { ssoUserErrorResponse } from './ssoErrors.js';
import { getSocketIp } from './rateLimit.js';

/**
 * Crea una conexión WebSocket complementaria (socket.io) sobre el mismo
 * http.Server de la app Express. Autentica cada conexión con el bearer token
 * SSO (o token local) y permite transmitir mensajes genéricos con callbacks
 * por función (Pub/Sub + ACK).
 *
 * @param {object} options
 * @param {object} options.sso            Instancia de createSsoAuth()
 * @param {object} options.httpServer     http.Server de Express (app.listen(...))
 * @param {string} [options.path]         Ruta del socket, default '/socket.io'
 * @param {string|string[]} [options.corsOrigin] Origen(es) CORS permitidos
 * @param {number} [options.maxPayload]   Tamaño máx. de payload en bytes
 * @returns {object} Manager de socket con io, onFunction, onConnection, emitToUser, etc.
 */
export function createSsoSocket({
  sso,
  httpServer,
  path = '/socket.io',
  corsOrigin = '*',
  maxPayload,
} = {}) {
  if (!sso) throw new Error('createSsoSocket: la opción "sso" es obligatoria');
  if (!httpServer) throw new Error('createSsoSocket: la opción "httpServer" es obligatoria');

  const { findLocalUserByToken, verifySsoToken, resolveSsoSession, invalidateSsoSession, normalizeUniqueId, rateLimiter } = sso;
  const log = sso.logger || console;

  const serverOpts = {
    path,
    cors: { origin: corsOrigin },
  };
  if (maxPayload) serverOpts.maxHttpBufferSize = maxPayload;

  const io = new Server(httpServer, serverOpts);

  io.use(async (socket, next) => {
    const handshake = socket.handshake;
    const rechazar = (mensaje, data) => {
      const err = new Error(mensaje);
      if (data) err.data = data;
      return next(err);
    };
    const rechazarReauth = (error) => rechazar('unauthorized: reautenticación requerida', { error, require_reauth: true });
    try {
      // IP bloqueada: se rechaza el handshake aunque presente un token válido.
      if (rateLimiter?.config?.enabled) {
        const status = rateLimiter.checkSocket(handshake);
        if (status.blocked) {
          return next(new Error('unauthorized: demasiados intentos fallidos, reintente más tarde'));
        }
      }

      const token = handshake?.auth?.token;
      if (!token) {
        return rechazar('unauthorized: token requerido');
      }

      const localUser = await findLocalUserByToken(token);
      if (localUser) {
        socket.data.user = localUser;
        socket.data.token = token;
        socket.data.uniqueId = normalizeUniqueId(handshake?.auth?.unique_id);
        rateLimiter?.resetSocket(handshake);
        return next();
      }

      const uniqueId = normalizeUniqueId(handshake?.auth?.unique_id);
      if (!uniqueId) {
        rateLimiter?.recordSocketFailure(handshake);
        return rechazar('unauthorized: unique_id requerido para token SSO');
      }

      const response = await verifySsoToken(token, uniqueId);
      if (!response?.data?.success || !response?.data?.data?.valid) {
        rateLimiter?.recordSocketFailure(handshake);
        log.error(`[Socket] SSO rechazó token: ${JSON.stringify(response?.data)}`);
        return rechazar('unauthorized: token SSO inválido');
      }

      const user = await resolveSsoSession({ token, uniqueId, ssoUser: response.data.data.user });
      socket.data.user = user;
      socket.data.token = token;
      socket.data.uniqueId = uniqueId;
      rateLimiter?.resetSocket(handshake);
      return next();
    } catch (error) {
      // Token válido pero sin usuario local resoluble: no cuenta como intento fallido
      const failure = ssoUserErrorResponse(error);
      if (failure) {
        log.error(`[Socket] ${error.code}`);
        return failure.status === 401
          ? rechazarReauth(error.code)
          : rechazar(`unauthorized: ${error.message}`, { error: error.code });
      }
      const ssoBody = error.response?.data;
      const ssoStatus = error.response?.status;
      if (ssoStatus === 401 || ssoStatus === 403) {
        rateLimiter?.recordSocketFailure(handshake);
      }
      log.error(`[Socket] Error de autenticación: ${JSON.stringify(ssoBody) || error.message}`);
      if (isSessionGone(ssoBody?.error)) {
        invalidateSsoSession(handshake.auth.token);
        return rechazarReauth(ssoBody.error);
      }
      return rechazar('unauthorized: error de autenticación');
    }
  });

  const functionHandlers = new Map();
  const connectionHandlers = new Set();
  const disconnectHandlers = new Set();

  function joinUserRooms(socket) {
    const user = socket.data?.user;
    if (user?.id != null) socket.join(`user:${user.id}`);
    if (user?.email) socket.join(`user:${user.email}`);
  }

  function registerFunctionHandlers(socket) {
    for (const [name, handler] of functionHandlers.entries()) {
      socket.on(name, (payload, ack) => {
        try {
          handler({ payload, socket, ack, user: socket.data?.user });
        } catch (err) {
          log.error(`[Socket] Error en función "${name}": ${err.message}`);
          if (typeof ack === 'function') ack({ success: false, error: err.message });
        }
      });
    }
  }

  io.on('connection', (socket) => {
    const user = socket.data?.user;
    const ruta = socket.handshake?.url || 'socket';
    log.log(`[Socket] Conexión ${socket.id} — user: ${user?.id ?? 'anon'} — ${tokenPreview(socket.data?.token)} — ${ruta}`);

    // IP de origen real del cliente (respeta trustProxy del rate limit) y momento de conexión.
    socket.data.ip = getSocketIp(socket.handshake, rateLimiter?.config?.trustProxy ?? false);
    socket.data.connectedAt = new Date();

    joinUserRooms(socket);
    registerFunctionHandlers(socket);

    for (const cb of connectionHandlers) {
      try {
        cb(socket);
      } catch (err) {
        log.error(`[Socket] Error en onConnection: ${err.message}`);
      }
    }

    socket.on('disconnect', (reason) => {
      log.log(`[Socket] Desconexión ${socket.id} — ${reason}`);
      for (const cb of disconnectHandlers) {
        try {
          cb(socket, reason);
        } catch (err) {
          log.error(`[Socket] Error en onDisconnect: ${err.message}`);
        }
      }
    });
  });

  function onFunction(name, handler) {
    if (typeof name !== 'string' || typeof handler !== 'function') {
      throw new TypeError('onFunction: se requiere un nombre y un handler');
    }
    functionHandlers.set(name, handler);
    return api;
  }

  /**
   * Registra un callback que se ejecuta por cada socket autenticado al conectarse.
   * Recibe el socket, con `socket.data.user`, `socket.data.ip` y `socket.data.connectedAt`.
   */
  function onConnection(cb) {
    if (typeof cb !== 'function') throw new TypeError('onConnection: se requiere una función');
    connectionHandlers.add(cb);
    return api;
  }

  /** Registra un callback que se ejecuta al desconectarse un socket: recibe (socket, reason). */
  function onDisconnect(cb) {
    if (typeof cb !== 'function') throw new TypeError('onDisconnect: se requiere una función');
    disconnectHandlers.add(cb);
    return api;
  }

  function emitToUser(userId, name, payload, options = {}) {
    io.to(`user:${userId}`).emit(name, payload);
    return api;
  }

  function emitToRoom(room, name, payload) {
    io.to(room).emit(name, payload);
    return api;
  }

  function broadcast(name, payload) {
    io.emit(name, payload);
    return api;
  }

  function close() {
    io.close();
    return api;
  }

  const api = {
    io,
    onFunction,
    onConnection,
    onDisconnect,
    emitToUser,
    emitToRoom,
    broadcast,
    close,
  };

  return api;
}
