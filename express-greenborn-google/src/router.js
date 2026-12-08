import express from 'express';
import { GoogleError } from './errors.js';

const COOKIE = 'gb_google_state';

function leerCookie(req, nombre) {
  const par = req.headers.cookie?.split(';').map((c) => c.trim()).find((c) => c.startsWith(`${nombre}=`));
  return par ? par.slice(nombre.length + 1) : null;
}

export function createAuthRouter({ auth, mode, logger }, options = {}) {
  const { authMiddleware, adminMiddleware, getUserId = (req) => req.user?.id, redirectUri, successRedirect, failureRedirect } = options;
  if (typeof authMiddleware !== 'function') throw new Error('createRouter requiere authMiddleware');
  if (mode === 'single' && typeof adminMiddleware !== 'function') {
    throw new Error('createRouter requiere adminMiddleware en modo single');
  }

  const router = express.Router();
  const json = express.json({ limit: '64kb' });
  // En modo single la cuenta es compartida: solo un administrador puede conectarla o desconectarla.
  const gestion = mode === 'single' ? [authMiddleware, adminMiddleware] : [authMiddleware];

  function usuario(req) {
    if (mode === 'single') return undefined;
    const id = getUserId(req);
    if (id === undefined || id === null || id === '') {
      throw new GoogleError('SIN_USUARIO', 'No se pudo identificar al usuario', 401);
    }
    return id;
  }

  const responderError = (res, error) => {
    logger.error('[greenborn-google]', error.code, error.message);
    if (error instanceof GoogleError) return res.status(error.status).json({ error: error.code, message: error.message });
    return res.status(502).json({ error: 'ERROR_GOOGLE', message: 'Falló la comunicación con Google' });
  };
  const ruta = (fn) => async (req, res) => {
    try {
      await fn(req, res);
    } catch (error) {
      responderError(res, error);
    }
  };

  if (adminMiddleware) {
    router.post('/client', authMiddleware, adminMiddleware, json, ruta(async (req, res) => {
      res.json(await auth.importClient(req.body));
    }));
  }

  router.get('/auth-url', ...gestion, ruta(async (req, res) => {
    const destino = redirectUri ?? req.query.redirectUri;
    const { url, state } = await auth.getAuthUrl({ redirectUri: destino, userId: usuario(req) });
    res.cookie(COOKIE, state, {
      httpOnly: true,
      sameSite: 'lax',
      secure: destino.startsWith('https:'),
      maxAge: 10 * 60 * 1000,
      path: req.baseUrl === '' ? '/' : req.baseUrl,
    });
    res.json({ url });
  }));

  // Regreso directo desde Google. La cookie asegura que sea el mismo navegador que pidió la URL.
  router.get('/callback', async (req, res) => {
    try {
      const { code, state, error } = req.query;
      if (error) throw new GoogleError('ACCESO_DENEGADO', `Google devolvió: ${error}`);
      if (!state || leerCookie(req, COOKIE) !== state) {
        throw new GoogleError('STATE_INVALIDO', 'El callback no corresponde a este navegador');
      }
      const resultado = await auth.handleCallback({ code, state });
      res.clearCookie(COOKIE, { path: req.baseUrl === '' ? '/' : req.baseUrl });
      if (successRedirect) return res.redirect(successRedirect);
      return res.json({ connected: true, email: resultado.email });
    } catch (error) {
      if (!failureRedirect) return responderError(res, error);
      logger.error('[greenborn-google]', error.code, error.message);
      const url = new URL(failureRedirect, 'http://relativa.invalid');
      url.searchParams.set('error', error instanceof GoogleError ? error.code : 'ERROR_GOOGLE');
      return res.redirect(url.host === 'relativa.invalid' ? `${url.pathname}${url.search}` : url.href);
    }
  });

  // Para cuando la redirect_uri apunta al frontend, que reenvía code y state ya autenticado.
  router.post('/callback', ...gestion, json, ruta(async (req, res) => {
    const resultado = await auth.handleCallback({
      code: req.body?.code,
      state: req.body?.state,
      userId: mode === 'single' ? undefined : usuario(req),
    });
    res.json({ connected: true, email: resultado.email });
  }));

  router.get('/status', authMiddleware, ruta(async (req, res) => {
    res.json(await auth.getStatus(usuario(req)));
  }));

  router.post('/logout', ...gestion, ruta(async (req, res) => {
    res.json(await auth.logout(usuario(req)));
  }));

  return router;
}
