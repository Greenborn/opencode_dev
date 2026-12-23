#!/usr/bin/env node
'use strict';

const http = require('node:http');
const https = require('node:https');
const net = require('node:net');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFile, spawn } = require('node:child_process');

const recordings = require('./lib/recordings');

const ROOT = __dirname;
const CONFIG_PATH = process.env.CONFIG
  ? path.resolve(process.env.CONFIG)
  : path.join(ROOT, 'config.json');
const WEB_DIR = path.join(ROOT, 'web');
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const COOKIE_NAME = 'wds_session';
const COOKIE_MAX_AGE = 12 * 60 * 60;
const MAX_FRAME = 16 * 1024 * 1024;
const EXEC_BODY_LIMIT = 64 * 1024;
const EXEC_MAX_COMMAND = 4096;
const EXEC_MAX_OUTPUT = 256 * 1024;
const EXEC_DETACH_GRACE = 800;
const EXEC_TIMEOUT_MIN = 500;
const EXEC_TIMEOUT_MAX = 30000;
const EXEC_TIMEOUT_DEFAULT = 15000;
const RECORDINGS_BODY_LIMIT = 4 * 1024 * 1024;

function log(...args) {
  console.log(new Date().toISOString(), ...args);
}

function fail(message) {
  console.error('[error] ' + message);
  process.exit(1);
}

function loadConfig() {
  let raw;
  try {
    raw = fs.readFileSync(CONFIG_PATH, 'utf8');
  } catch (err) {
    fail(`No se pudo leer ${CONFIG_PATH}: ${err.message}`);
  }

  let cfg;
  try {
    cfg = JSON.parse(raw);
  } catch (err) {
    fail(`JSON inválido en ${CONFIG_PATH}: ${err.message}`);
  }
  if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg)) {
    fail('config.json debe contener un objeto JSON');
  }

  const users = [];
  if (Array.isArray(cfg.users)) {
    for (const item of cfg.users) {
      if (
        item &&
        typeof item.user === 'string' &&
        typeof item.password === 'string' &&
        item.user.trim() !== '' &&
        item.password !== ''
      ) {
        users.push({ user: item.user.trim(), password: item.password });
      }
    }
  }
  if (
    typeof cfg.user === 'string' &&
    typeof cfg.password === 'string' &&
    cfg.user.trim() !== '' &&
    cfg.password !== ''
  ) {
    users.push({ user: cfg.user.trim(), password: cfg.password });
  }
  if (users.length === 0) {
    fail('config.json necesita al menos un usuario con contraseña ("users" o "user"/"password")');
  }

  const port = Number(cfg.port ?? 8080);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    fail('"port" debe ser un puerto TCP válido');
  }
  const vncPort = Number(cfg.vncPort ?? 5971);
  if (!Number.isInteger(vncPort) || vncPort < 1 || vncPort > 65535) {
    fail('"vncPort" debe ser un puerto TCP válido');
  }

  const bind = typeof cfg.bind === 'string' && cfg.bind !== '' ? cfg.bind : '127.0.0.1';
  const tls = cfg.tls && typeof cfg.tls === 'object' ? cfg.tls : null;

  if (bind !== '127.0.0.1' && bind !== '::1' && !tls) {
    log('[aviso] Basic Auth viaja sin cifrar. Usa un proxy HTTPS o configura "tls".');
  }
  for (const u of users) {
    if (u.password.length < 8 || u.password === 'CAMBIAR_ESTA_CLAVE') {
      log(`[aviso] La contraseña de "${u.user}" es débil o de ejemplo.`);
    }
  }

  const novncDir = cfg.novncDir
    ? path.resolve(ROOT, cfg.novncDir)
    : '/usr/share/novnc';

  return {
    users,
    bind,
    port,
    display: String(cfg.display ?? 99),
    vncHost: typeof cfg.vncHost === 'string' && cfg.vncHost ? cfg.vncHost : '127.0.0.1',
    vncPort,
    novncDir,
    sessionName:
      typeof cfg.sessionName === 'string' && cfg.sessionName
        ? cfg.sessionName
        : 'Escritorio remoto',
    recordingsDir: recordings.resolveDir(cfg.recordingsDir),
    tls,
  };
}

const cfg = loadConfig();
const USERS = cfg.users;
const SESSION_SECRET = crypto.randomBytes(32);

function sha256(value) {
  return crypto.createHash('sha256').update(value).digest();
}

function safeEqual(a, b) {
  const bufA = Buffer.from(String(a), 'utf8');
  const bufB = Buffer.from(String(b), 'utf8');
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

function findUserByName(name) {
  return USERS.find((u) => safeEqual(u.user, name)) || null;
}

function checkBasic(headerValue) {
  if (!headerValue) return null;
  const match = /^Basic\s+(.+)$/i.exec(headerValue);
  if (!match) return null;
  let decoded;
  try {
    decoded = Buffer.from(match[1], 'base64').toString('utf8');
  } catch {
    return null;
  }
  const sep = decoded.indexOf(':');
  if (sep < 0) return null;
  const user = decoded.slice(0, sep);
  const password = decoded.slice(sep + 1);
  const candidate = findUserByName(user);
  if (!candidate) return null;
  return safeEqual(sha256(password), sha256(candidate.password)) ? candidate.user : null;
}

function signUser(user) {
  return crypto.createHmac('sha256', SESSION_SECRET).update(user).digest('base64url');
}

function makeSessionToken(user) {
  const encoded = Buffer.from(user, 'utf8').toString('base64url');
  return `${encoded}.${signUser(user)}`;
}

function parseCookies(headerValue) {
  const out = {};
  if (!headerValue) return out;
  for (const part of headerValue.split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (key) out[key] = value;
  }
  return out;
}

function userFromCookie(headerValue) {
  const token = parseCookies(headerValue)[COOKIE_NAME];
  if (!token) return null;
  const dot = token.lastIndexOf('.');
  if (dot <= 0) return null;
  let user;
  try {
    user = Buffer.from(token.slice(0, dot), 'base64url').toString('utf8');
  } catch {
    return null;
  }
  if (!findUserByName(user)) return null;
  return safeEqual(token.slice(dot + 1), signUser(user)) ? user : null;
}

function authenticate(req) {
  return checkBasic(req.headers.authorization) || userFromCookie(req.headers.cookie);
}

function sessionCookie(user) {
  const parts = [
    `${COOKIE_NAME}=${makeSessionToken(user)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    `Max-Age=${COOKIE_MAX_AGE}`,
  ];
  if (cfg.tls) parts.push('Secure');
  return parts.join('; ');
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8',
};

function securityHeaders() {
  return {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'SAMEORIGIN',
    'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data:",
      "font-src 'self'",
      "connect-src 'self' ws: wss:",
      "frame-ancestors 'self'",
    ].join('; '),
  };
}

function sendText(res, status, body) {
  const headers = {
    ...securityHeaders(),
    'Content-Type': 'text/plain; charset=utf-8',
    'Cache-Control': 'no-store',
  };
  res.writeHead(status, headers);
  res.end(body + '\n');
}

function sendJson(res, status, value) {
  const body = JSON.stringify(value);
  res.writeHead(status, {
    ...securityHeaders(),
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function resolveInside(root, relative) {
  const normalizedRoot = path.resolve(root);
  const full = path.resolve(normalizedRoot, relative);
  if (full !== normalizedRoot && !full.startsWith(normalizedRoot + path.sep)) {
    return null;
  }
  return full;
}

function sendFile(res, file, cacheControl) {
  fs.stat(file, (err, stat) => {
    if (err || !stat.isFile()) {
      sendText(res, 404, 'No encontrado');
      return;
    }
    const type = MIME_TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream';
    res.writeHead(200, {
      ...securityHeaders(),
      'Content-Type': type,
      'Content-Length': stat.size,
      'Cache-Control': cacheControl,
    });
    const stream = fs.createReadStream(file);
    stream.on('error', () => res.destroy());
    stream.pipe(res);
  });
}

function x11Env() {
  const env = { ...process.env };
  if (!env.DISPLAY) env.DISPLAY = ':' + cfg.display;
  return env;
}

function detectElements() {
  return new Promise((resolve, reject) => {
    execFile(
      'python3',
      [path.join(ROOT, 'lib', 'detect.py')],
      { env: x11Env(), timeout: 5000, maxBuffer: 4 * 1024 * 1024 },
      (err, stdout) => {
        if (stdout) {
          try {
            resolve(JSON.parse(stdout));
            return;
          } catch {
            /* salida no JSON */
          }
        }
        reject(new Error(err ? err.message : 'detección sin respuesta'));
      }
    );
  });
}

function captureScreenshot({ format, quality }) {
  const isJpeg = format === 'jpg' || format === 'jpeg';
  const normalizedFormat = isJpeg ? 'jpeg' : 'png';
  const args = ['-silent', '-window', 'root'];
  if (isJpeg) {
    args.push('-quality', String(quality));
    args.push('jpg:-');
  } else {
    args.push('png:-');
  }
  return new Promise((resolve, reject) => {
    execFile(
      'import',
      args,
      { env: x11Env(), timeout: 10000, encoding: 'buffer', maxBuffer: 64 * 1024 * 1024 },
      (err, stdout, stderr) => {
        if (err) {
          const detail = stderr && stderr.length ? stderr.toString('utf8').trim() : '';
          reject(new Error(detail || err.message || 'no se pudo capturar la pantalla'));
          return;
        }
        if (!stdout || stdout.length === 0) {
          reject(new Error('captura vacía'));
          return;
        }
        resolve({ buffer: stdout, mime: isJpeg ? 'image/jpeg' : 'image/png', ext: isJpeg ? 'jpg' : 'png' });
      }
    );
  });
}

function sessionEnv() {
  const env = { ...process.env };
  if (!env.DISPLAY) env.DISPLAY = ':' + cfg.display;
  env.GDK_BACKEND = 'x11';
  env.QT_QPA_PLATFORM = 'xcb';
  env.NO_AT_BRIDGE = '0';
  env.QT_ACCESSIBILITY = '1';
  env.QT_LINUX_ACCESSIBILITY_ALWAYS_ON = '1';
  return env;
}

function readJsonBody(req, limit, allowEmpty = false) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let done = false;
    const failWith = (status, message) => {
      if (done) return;
      done = true;
      const err = new Error(message);
      err.status = status;
      reject(err);
    };
    req.on('data', (chunk) => {
      if (done) return;
      size += chunk.length;
      if (size > limit) {
        failWith(413, 'Cuerpo JSON demasiado grande');
        req.resume();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (done) return;
      done = true;
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw.trim()) {
        if (allowEmpty) {
          resolve({});
          return;
        }
        const err = new Error('Cuerpo JSON requerido');
        err.status = 400;
        reject(err);
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        const err = new Error('JSON inválido');
        err.status = 400;
        reject(err);
      }
    });
    req.on('error', (err) => {
      if (done) return;
      done = true;
      reject(err);
    });
    req.on('aborted', () => failWith(400, 'Solicitud abortada'));
  });
}

function killProcessGroup(child) {
  try {
    process.kill(-child.pid, 'SIGKILL');
  } catch {
    try {
      child.kill('SIGKILL');
    } catch {
      /* proceso ya terminado */
    }
  }
}

function execSessionCommand({ command, cwd, timeout, detached }) {
  return new Promise((resolve) => {
    let child;
    try {
      child = spawn('bash', ['-lc', command], {
        cwd,
        env: sessionEnv(),
        detached: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (err) {
      resolve({ status: 500, body: { ok: false, error: err.message } });
      return;
    }

    const outChunks = [];
    const errChunks = [];
    let outSize = 0;
    let errSize = 0;
    let truncated = false;
    let timedOut = false;
    let settled = false;
    let graceTimer = null;
    let timeoutTimer = null;

    const append = (chunks, chunk, isOut) => {
      const current = isOut ? outSize : errSize;
      if (current >= EXEC_MAX_OUTPUT) {
        truncated = true;
        return;
      }
      const remaining = EXEC_MAX_OUTPUT - current;
      const piece = chunk.length > remaining ? chunk.subarray(0, remaining) : chunk;
      if (piece.length < chunk.length) truncated = true;
      chunks.push(piece);
      if (isOut) outSize += piece.length;
      else errSize += piece.length;
    };

    const snapshot = () => ({
      stdout: Buffer.concat(outChunks).toString('utf8'),
      stderr: Buffer.concat(errChunks).toString('utf8'),
    });

    const finish = (status, body) => {
      if (settled) return;
      settled = true;
      if (graceTimer) clearTimeout(graceTimer);
      if (timeoutTimer) clearTimeout(timeoutTimer);
      if (truncated) body.truncated = true;
      resolve({ status, body });
    };

    child.stdout.on('data', (chunk) => append(outChunks, chunk, true));
    child.stderr.on('data', (chunk) => append(errChunks, chunk, false));

    child.on('error', (err) => {
      finish(500, { ok: false, error: err.message || 'no se pudo ejecutar el comando' });
    });

    child.on('spawn', () => {
      if (detached) {
        child.unref();
        finish(200, {
          ok: true,
          running: true,
          detached: true,
          pid: child.pid,
          stdout: '',
          stderr: '',
        });
        return;
      }
      if (timeout > EXEC_DETACH_GRACE) {
        graceTimer = setTimeout(() => {
          if (settled) return;
          const out = snapshot();
          child.unref();
          finish(200, {
            ok: true,
            running: true,
            detached: true,
            pid: child.pid,
            stdout: out.stdout,
            stderr: out.stderr,
            exitCode: null,
          });
        }, EXEC_DETACH_GRACE);
      }
      timeoutTimer = setTimeout(() => {
        if (settled) return;
        timedOut = true;
        killProcessGroup(child);
        const fallback = setTimeout(() => {
          if (settled) return;
          const out = snapshot();
          finish(200, {
            ok: true,
            running: false,
            exitCode: null,
            signal: 'SIGKILL',
            stdout: out.stdout,
            stderr: out.stderr,
            timedOut: true,
          });
        }, 1000);
        fallback.unref();
      }, timeout);
    });

    child.on('close', (code, signal) => {
      if (settled) return;
      const out = snapshot();
      finish(200, {
        ok: true,
        running: false,
        exitCode: code,
        signal: signal || null,
        stdout: out.stdout,
        stderr: out.stderr,
        timedOut,
      });
    });
  });
}

function handleExec(req, res) {
  readJsonBody(req, EXEC_BODY_LIMIT)
    .then((body) => {
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        sendJson(res, 400, { ok: false, error: 'El cuerpo debe ser un objeto JSON' });
        return;
      }
      const command = typeof body.command === 'string' ? body.command.trim() : '';
      if (!command) {
        sendJson(res, 400, { ok: false, error: 'command es obligatorio y no puede estar vacío' });
        return;
      }
      if (command.length > EXEC_MAX_COMMAND) {
        sendJson(res, 400, {
          ok: false,
          error: `command supera el máximo de ${EXEC_MAX_COMMAND} caracteres`,
        });
        return;
      }
      let cwd;
      if (body.cwd !== undefined && body.cwd !== null) {
        if (typeof body.cwd !== 'string' || body.cwd.trim() === '') {
          sendJson(res, 400, { ok: false, error: 'cwd debe ser una ruta de directorio válida' });
          return;
        }
        const candidate = path.resolve(body.cwd);
        try {
          if (!fs.statSync(candidate).isDirectory()) {
            sendJson(res, 400, { ok: false, error: 'cwd no es un directorio existente' });
            return;
          }
        } catch {
          sendJson(res, 400, { ok: false, error: 'cwd no es un directorio existente' });
          return;
        }
        cwd = candidate;
      }
      let timeout = EXEC_TIMEOUT_DEFAULT;
      if (typeof body.timeout === 'number' && Number.isFinite(body.timeout)) {
        timeout = Math.min(EXEC_TIMEOUT_MAX, Math.max(EXEC_TIMEOUT_MIN, Math.round(body.timeout)));
      }
      const detached = body.detached === true;
      execSessionCommand({ command, cwd, timeout, detached })
        .then(({ status, body: result }) => sendJson(res, status, result))
        .catch((err) => sendJson(res, 500, { ok: false, error: err.message }));
    })
    .catch((err) => {
      const status = err.status || 400;
      if (!res.headersSent && !res.writableEnded) {
        sendJson(res, status, { ok: false, error: err.message });
      }
    });
}

const RECORDING_MIME_TYPES = {
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.zip': 'application/zip',
};

function sendRecordingFile(req, res, file, download) {
  const stat = fs.statSync(file);
  const headers = {
    ...securityHeaders(),
    'Content-Type':
      RECORDING_MIME_TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream',
    'Content-Length': stat.size,
    'Cache-Control': 'no-store',
  };
  if (download) {
    headers['Content-Disposition'] = `attachment; filename="${path.basename(file)}"`;
  } else {
    headers['Content-Disposition'] = 'inline';
  }
  res.writeHead(200, headers);
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  const stream = fs.createReadStream(file);
  stream.on('error', () => res.destroy());
  stream.pipe(res);
}

function handleRecordings(req, res, method, pathname, searchParams, user) {
  try {
    if (pathname === '/api/recordings') {
      if (method !== 'GET' && method !== 'HEAD') {
        sendJson(res, 405, { ok: false, error: 'Método no permitido' });
        return;
      }
      const filters = {
        sessionId: searchParams.get('session') ?? searchParams.get('sesion'),
        date: searchParams.get('date') ?? searchParams.get('fecha'),
        hour: searchParams.get('hour') ?? searchParams.get('hora'),
        from: searchParams.get('from') ?? searchParams.get('desde'),
        to: searchParams.get('to') ?? searchParams.get('hasta'),
      };
      for (const key of Object.keys(filters)) {
        if (filters[key] === null || filters[key] === '') delete filters[key];
      }
      const includeTypes =
        searchParams.get('types') === '1' || searchParams.get('tipos') === '1';
      const dir = cfg.recordingsDir;
      sendJson(res, 200, {
        ok: true,
        recordings: recordings.listRecordings(dir, filters, { types: includeTypes }),
        sessions: recordings.listSessions(dir),
      });
      return;
    }

    if (pathname === '/api/recordings/sessions') {
      if (method !== 'GET' && method !== 'HEAD') {
        sendJson(res, 405, { ok: false, error: 'Método no permitido' });
        return;
      }
      sendJson(res, 200, { ok: true, sessions: recordings.listSessions(cfg.recordingsDir) });
      return;
    }

    if (pathname === '/api/recordings/session') {
      if (method !== 'POST') {
        sendJson(res, 405, { ok: false, error: 'Método no permitido' });
        return;
      }
      readJsonBody(req, RECORDINGS_BODY_LIMIT, true)
        .then((body) => {
          if (!body || typeof body !== 'object' || Array.isArray(body)) {
            sendJson(res, 400, { ok: false, error: 'El cuerpo debe ser un objeto JSON' });
            return;
          }
          const session = recordings.allocateSession(cfg.recordingsDir, {
            ...body,
            user: user || body.user,
          });
          sendJson(res, 200, { ok: true, sessionId: session.id, session });
        })
        .catch((err) => {
          const status = err.status || 400;
          if (!res.headersSent && !res.writableEnded) {
            sendJson(res, status, { ok: false, error: err.message });
          }
        });
      return;
    }

    const shotsMatch = /^\/api\/recordings\/session\/(\d+)\/screenshots$/.exec(pathname);
    if (shotsMatch) {
      if (method !== 'GET' && method !== 'HEAD') {
        sendJson(res, 405, { ok: false, error: 'Método no permitido' });
        return;
      }
      const id = recordings.validateSessionId(shotsMatch[1]);
      const session = recordings.readSession(cfg.recordingsDir, id);
      if (!session) {
        sendJson(res, 404, { ok: false, error: 'Sesión de grabación no encontrada' });
        return;
      }
      sendJson(res, 200, {
        ok: true,
        sessionId: id,
        screenshots: recordings.listScreenshots(cfg.recordingsDir, id),
      });
      return;
    }

    const bundleMatch = /^\/api\/recordings\/session\/(\d+)\/(?:bundle|download|zip)$/.exec(
      pathname
    );
    if (bundleMatch) {
      if (method !== 'GET' && method !== 'HEAD') {
        sendJson(res, 405, { ok: false, error: 'Método no permitido' });
        return;
      }
      const bundle = recordings.createSessionZip(cfg.recordingsDir, bundleMatch[1]);
      res.writeHead(200, {
        ...securityHeaders(),
        'Content-Type': 'application/zip',
        'Content-Length': bundle.size,
        'Content-Disposition': `attachment; filename="${bundle.filename}"`,
        'Cache-Control': 'no-store',
      });
      res.end(method === 'HEAD' ? undefined : bundle.buffer);
      return;
    }

    if (pathname === '/api/recordings/screenshot') {
      if (method !== 'POST') {
        sendJson(res, 405, { ok: false, error: 'Método no permitido' });
        return;
      }
      readJsonBody(req, RECORDINGS_BODY_LIMIT)
        .then(async (body) => {
          if (!body || typeof body !== 'object' || Array.isArray(body)) {
            sendJson(res, 400, { ok: false, error: 'El cuerpo debe ser un objeto JSON' });
            return;
          }
          const id = recordings.validateSessionId(body.sessionId);
          const session = recordings.readSession(cfg.recordingsDir, id);
          if (!session) {
            sendJson(res, 404, { ok: false, error: `No existe la sesión de grabación ${id}` });
            return;
          }
          let format = typeof body.format === 'string' ? body.format.toLowerCase() : 'png';
          if (format !== 'png' && format !== 'jpg' && format !== 'jpeg') format = 'png';
          let quality = Number(body.quality ?? 90);
          if (!Number.isFinite(quality)) quality = 90;
          quality = Math.min(100, Math.max(1, Math.round(quality)));
          const trigger =
            typeof body.trigger === 'string' && body.trigger.trim()
              ? body.trigger.trim().slice(0, 64)
              : 'manual';
          try {
            const shot = await captureScreenshot({ format, quality });
            const saved = recordings.saveScreenshot(cfg.recordingsDir, id, shot.buffer, {
              ext: shot.ext,
              trigger,
            });
            recordings.appendEvents(
              cfg.recordingsDir,
              id,
              [
                {
                  type: 'screenshot',
                  t: saved.capturedAt,
                  ts: saved.capturedAt,
                  trigger,
                  file: saved.file,
                  size: saved.size,
                  mime: shot.mime,
                },
              ],
              { user }
            );
            sendJson(res, 200, { ok: true, ...saved, mime: shot.mime });
          } catch (err) {
            const status = err.status || 500;
            if (!res.headersSent && !res.writableEnded) {
              sendJson(res, status, { ok: false, error: err.message });
            }
          }
        })
        .catch((err) => {
          const status = err.status || 400;
          if (!res.headersSent && !res.writableEnded) {
            sendJson(res, status, { ok: false, error: err.message });
          }
        });
      return;
    }

    const sessionMatch = /^\/api\/recordings\/session\/(\d+)$/.exec(pathname);
    if (sessionMatch) {
      if (method !== 'GET' && method !== 'HEAD') {
        sendJson(res, 405, { ok: false, error: 'Método no permitido' });
        return;
      }
      const session = recordings.readSession(cfg.recordingsDir, sessionMatch[1]);
      if (!session) {
        sendJson(res, 404, { ok: false, error: 'Sesión de grabación no encontrada' });
        return;
      }
      sendJson(res, 200, { ok: true, session });
      return;
    }

    if (pathname === '/api/recordings/events') {
      if (method !== 'POST') {
        sendJson(res, 405, { ok: false, error: 'Método no permitido' });
        return;
      }
      readJsonBody(req, RECORDINGS_BODY_LIMIT)
        .then((body) => {
          if (!body || typeof body !== 'object' || Array.isArray(body)) {
            sendJson(res, 400, { ok: false, error: 'El cuerpo debe ser un objeto JSON' });
            return;
          }
          const result = recordings.appendEvents(
            cfg.recordingsDir,
            body.sessionId,
            body.events,
            { user }
          );
          sendJson(res, 200, { ok: true, ...result });
        })
        .catch((err) => {
          const status = err.status || 400;
          if (!res.headersSent && !res.writableEnded) {
            sendJson(res, status, { ok: false, error: err.message });
          }
        });
      return;
    }

    if (pathname === '/api/recordings/file') {
      const target =
        searchParams.get('path') ?? searchParams.get('ruta') ?? searchParams.get('file');
      if (method === 'GET' || method === 'HEAD') {
        const resolved = recordings.resolveRecordingFile(cfg.recordingsDir, target);
        const download = searchParams.has('download');
        sendRecordingFile(req, res, resolved.full, download);
        return;
      }
      if (method === 'DELETE') {
        const resolved = recordings.resolveInside(cfg.recordingsDir, target);
        if (resolved.full === resolved.base) {
          sendJson(res, 400, { ok: false, error: 'Se requiere la ruta de una grabación' });
          return;
        }
        let stat;
        try {
          stat = fs.statSync(resolved.full);
        } catch {
          sendJson(res, 404, { ok: false, error: 'Grabación no encontrada' });
          return;
        }
        if (!stat.isFile()) {
          sendJson(res, 400, { ok: false, error: 'La ruta no es un archivo de grabación' });
          return;
        }
        fs.unlinkSync(resolved.full);
        sendJson(res, 200, { ok: true, deleted: resolved.relative });
        return;
      }
      sendJson(res, 405, { ok: false, error: 'Método no permitido' });
      return;
    }

    sendJson(res, 404, { ok: false, error: 'No encontrado' });
  } catch (err) {
    const status = err.status || 500;
    if (!res.headersSent && !res.writableEnded) {
      sendJson(res, status, { ok: false, error: err.message });
    }
  }
}

function handleRequest(req, res) {
  let pathname;
  let searchParams;
  try {
    const url = new URL(req.url, 'http://localhost');
    pathname = decodeURIComponent(url.pathname);
    searchParams = url.searchParams;
  } catch {
    sendText(res, 400, 'Solicitud inválida');
    return;
  }

  const method = req.method;
  const isRecordingsPath =
    pathname === '/api/recordings' || pathname.startsWith('/api/recordings/');
  if (method !== 'GET' && method !== 'HEAD' && method !== 'POST' && method !== 'DELETE') {
    sendText(res, 405, 'Método no permitido');
    return;
  }
  if (
    (method === 'POST' || method === 'DELETE') &&
    pathname !== '/api/exec' &&
    !isRecordingsPath
  ) {
    sendText(res, 405, 'Método no permitido');
    return;
  }

  if (pathname === '/healthz') {
    sendText(res, 200, 'ok');
    return;
  }

  const user = authenticate(req);
  if (!user) {
    res.writeHead(401, {
      ...securityHeaders(),
      'WWW-Authenticate': 'Basic realm="Escritorio web", charset="UTF-8"',
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    res.end('Autenticación requerida\n');
    return;
  }

  if (req.headers.authorization) {
    res.setHeader('Set-Cookie', sessionCookie(user));
  }

  if (pathname === '/api/exec') {
    if (method !== 'POST') {
      sendText(res, 405, 'Método no permitido');
      return;
    }
    handleExec(req, res);
    return;
  }

  if (isRecordingsPath) {
    handleRecordings(req, res, method, pathname, searchParams, user);
    return;
  }

  if (pathname === '/') {
    sendFile(res, path.join(WEB_DIR, 'index.html'), 'no-store');
    return;
  }

  if (pathname === '/api/info') {
    sendJson(res, 200, {
      sessionName: cfg.sessionName,
      secure: Boolean(cfg.tls) || req.socket.encrypted === true,
    });
    return;
  }

  if (pathname === '/api/detect') {
    detectElements()
      .then((result) => sendJson(res, 200, result))
      .catch((err) => sendJson(res, 500, { ok: false, error: err.message }));
    return;
  }

  if (pathname === '/api/screenshot') {
    const rawFormat = (searchParams.get('format') || 'png').toLowerCase();
    if (rawFormat !== 'png' && rawFormat !== 'jpg' && rawFormat !== 'jpeg') {
      sendJson(res, 400, { ok: false, error: 'format debe ser png, jpg o jpeg' });
      return;
    }
    let quality = Number(searchParams.get('quality') ?? 90);
    if (!Number.isFinite(quality)) quality = 90;
    quality = Math.min(100, Math.max(1, Math.round(quality)));
    const download = searchParams.has('download');
    captureScreenshot({ format: rawFormat, quality })
      .then(({ buffer, mime, ext }) => {
        const headers = {
          ...securityHeaders(),
          'Content-Type': mime,
          'Content-Length': buffer.length,
          'Cache-Control': 'no-store',
        };
        if (download) {
          const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
          headers['Content-Disposition'] = `attachment; filename="captura-${stamp}.${ext}"`;
        } else {
          headers['Content-Disposition'] = 'inline';
        }
        res.writeHead(200, headers);
        res.end(req.method === 'HEAD' ? undefined : buffer);
      })
      .catch((err) => sendJson(res, 500, { ok: false, error: err.message }));
    return;
  }

  if (pathname.startsWith('/novnc/')) {
    const relative = pathname.slice('/novnc/'.length);
    if (!relative || relative.includes('\0')) {
      sendText(res, 404, 'No encontrado');
      return;
    }
    const file = resolveInside(cfg.novncDir, relative);
    if (!file) {
      sendText(res, 403, 'Prohibido');
      return;
    }
    sendFile(res, file, 'public, max-age=300');
    return;
  }

  sendText(res, 404, 'No encontrado');
}

function rejectUpgrade(socket, status, extraHeaders = {}) {
  const reason = http.STATUS_CODES[status] || 'Error';
  const lines = [`HTTP/1.1 ${status} ${reason}`, 'Connection: close', 'Content-Length: 0'];
  for (const [key, value] of Object.entries(extraHeaders)) {
    lines.push(`${key}: ${value}`);
  }
  socket.end(lines.join('\r\n') + '\r\n\r\n');
}

function wsFrame(opcode, payload) {
  const data = payload || Buffer.alloc(0);
  const len = data.length;
  let header;
  if (len < 126) {
    header = Buffer.from([0x80 | opcode, len]);
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, data]);
}

function parseFrame(buffer) {
  if (buffer.length < 2) return null;
  const b0 = buffer[0];
  const b1 = buffer[1];
  const fin = (b0 & 0x80) !== 0;
  const opcode = b0 & 0x0f;
  const masked = (b1 & 0x80) !== 0;
  let length = b1 & 0x7f;
  let offset = 2;

  if (length === 126) {
    if (buffer.length < 4) return null;
    length = buffer.readUInt16BE(2);
    offset = 4;
  } else if (length === 127) {
    if (buffer.length < 10) return null;
    const big = buffer.readBigUInt64BE(2);
    if (big > BigInt(MAX_FRAME)) throw new Error('trama demasiado grande');
    length = Number(big);
    offset = 10;
  }
  if (length > MAX_FRAME) throw new Error('trama demasiado grande');
  if (!masked) throw new Error('trama de cliente sin máscara');
  if (buffer.length < offset + 4 + length) return null;

  const mask = buffer.subarray(offset, offset + 4);
  const payload = Buffer.allocUnsafe(length);
  for (let i = 0; i < length; i += 1) {
    payload[i] = buffer[offset + 4 + i] ^ mask[i & 3];
  }

  return {
    fin,
    opcode,
    payload,
    consumed: offset + 4 + length,
  };
}

function attachWebSocket(socket, head, handlers) {
  let buffer = head && head.length ? Buffer.from(head) : Buffer.alloc(0);
  let closed = false;
  let fragments = null;
  let alive = true;

  function send(opcode, payload) {
    if (closed || socket.destroyed) return;
    socket.write(wsFrame(opcode, payload));
  }

  function close(code, reason) {
    if (closed) return;
    closed = true;
    const text = Buffer.from(reason || '', 'utf8');
    const payload = Buffer.alloc(2 + text.length);
    payload.writeUInt16BE(code, 0);
    text.copy(payload, 2);
    try {
      socket.write(wsFrame(0x8, payload));
    } catch {
      /* socket ya cerrado */
    }
    socket.end();
    handlers.closed();
  }

  function processBuffer() {
    while (!closed) {
      let frame;
      try {
        frame = parseFrame(buffer);
      } catch (err) {
        close(1002, err.message);
        return;
      }
      if (!frame) return;
      buffer = buffer.subarray(frame.consumed);

      if (frame.opcode >= 0x8) {
        if (!frame.fin || frame.payload.length > 125) {
          close(1002, 'trama de control inválida');
          return;
        }
        if (frame.opcode === 0x8) {
          close(1000, '');
          return;
        }
        if (frame.opcode === 0x9) {
          send(0xa, frame.payload);
        } else if (frame.opcode === 0xa) {
          alive = true;
        }
        continue;
      }

      if (frame.opcode === 0x0) {
        if (!fragments) {
          close(1002, 'continuación inesperada');
          return;
        }
        fragments.push(frame.payload);
        if (frame.fin) {
          const complete = Buffer.concat(fragments);
          fragments = null;
          handlers.data(complete);
        }
        continue;
      }

      if (frame.opcode === 0x1 || frame.opcode === 0x2) {
        if (fragments) {
          close(1002, 'fragmentación inválida');
          return;
        }
        if (frame.fin) {
          handlers.data(frame.payload);
        } else {
          fragments = [frame.payload];
        }
        continue;
      }

      close(1003, 'opcode no soportado');
      return;
    }
  }

  socket.setNoDelay(true);
  socket.on('data', (chunk) => {
    if (closed) return;
    buffer = buffer.length ? Buffer.concat([buffer, chunk]) : chunk;
    processBuffer();
  });
  socket.on('error', () => {
    closed = true;
    handlers.closed();
  });
  socket.on('close', () => {
    closed = true;
    handlers.closed();
  });

  const heartbeat = setInterval(() => {
    if (closed) {
      clearInterval(heartbeat);
      return;
    }
    if (!alive) {
      clearInterval(heartbeat);
      socket.destroy();
      handlers.closed();
      return;
    }
    alive = false;
    send(0x9, Buffer.alloc(0));
  }, 30000);
  heartbeat.unref();

  processBuffer();

  return {
    sendBinary: (buf) => send(0x2, buf),
    close,
  };
}

function handleUpgrade(req, socket, head) {
  socket.on('error', () => socket.destroy());

  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch {
    rejectUpgrade(socket, 400);
    return;
  }
  if (pathname !== '/websockify') {
    rejectUpgrade(socket, 404);
    return;
  }

  const key = req.headers['sec-websocket-key'];
  const version = req.headers['sec-websocket-version'];
  const upgrade = (req.headers.upgrade || '').toLowerCase();
  if (upgrade !== 'websocket' || !key || version !== '13') {
    rejectUpgrade(socket, 400);
    return;
  }
  if (!authenticate(req)) {
    rejectUpgrade(socket, 401, {
      'WWW-Authenticate': 'Basic realm="Escritorio web", charset="UTF-8"',
    });
    return;
  }

  const accept = crypto
    .createHash('sha1')
    .update(key + WS_GUID)
    .digest('base64');
  const protocols = (req.headers['sec-websocket-protocol'] || '')
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);

  const responseHeaders = [
    'HTTP/1.1 101 Switching Protocols',
    'Upgrade: websocket',
    'Connection: Upgrade',
    `Sec-WebSocket-Accept: ${accept}`,
  ];
  if (protocols.length > 0) {
    responseHeaders.push(`Sec-WebSocket-Protocol: ${protocols[0]}`);
  }
  socket.write(responseHeaders.join('\r\n') + '\r\n\r\n');

  const vnc = net.connect({ host: cfg.vncHost, port: cfg.vncPort });
  vnc.setNoDelay(true);
  let vncReady = false;
  const pending = [];

  const ws = attachWebSocket(socket, head, {
    data(chunk) {
      if (vncReady) {
        vnc.write(chunk);
      } else {
        pending.push(chunk);
      }
    },
    closed() {
      vnc.destroy();
    },
  });

  vnc.on('connect', () => {
    vncReady = true;
    for (const chunk of pending) vnc.write(chunk);
    pending.length = 0;
  });
  vnc.on('data', (chunk) => ws.sendBinary(chunk));
  vnc.on('error', (err) => {
    log(`VNC ${cfg.vncHost}:${cfg.vncPort} no disponible: ${err.message}`);
    ws.close(1011, 'VNC no disponible');
  });
  vnc.on('close', () => ws.close(1000, 'VNC cerrado'));
}

let server;
if (cfg.tls) {
  let tlsOptions;
  try {
    tlsOptions = {
      key: fs.readFileSync(path.resolve(ROOT, cfg.tls.key)),
      cert: fs.readFileSync(path.resolve(ROOT, cfg.tls.cert)),
    };
  } catch (err) {
    fail('No se pudieron leer los certificados TLS: ' + err.message);
  }
  server = https.createServer(tlsOptions, handleRequest);
} else {
  server = http.createServer(handleRequest);
}

server.on('upgrade', handleUpgrade);
server.on('clientError', (err, socket) => {
  if (socket.writable) socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
});

server.on('error', (err) => fail(`No se pudo iniciar el servidor: ${err.message}`));

server.listen(cfg.port, cfg.bind, () => {
  const scheme = cfg.tls ? 'https' : 'http';
  log(`Escuchando en ${scheme}://${cfg.bind}:${cfg.port}/`);
  log(`Proxy WebSocket -> VNC ${cfg.vncHost}:${cfg.vncPort}`);
  log(`NoVNC: ${cfg.novncDir}`);
  if (!fs.existsSync(path.join(cfg.novncDir, 'core', 'rfb.js'))) {
    log('[aviso] No se encontró noVNC en esa ruta. Instala el paquete "novnc" o ajusta "novncDir".');
  }
});

function shutdown() {
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 2000).unref();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
