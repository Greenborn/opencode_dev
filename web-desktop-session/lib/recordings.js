'use strict';

const fs = require('node:fs');
const path = require('node:path');

const { createZip } = require('./zip');

const ROOT = path.resolve(__dirname, '..');
const DEFAULT_DIRNAME = '.recordings';
const STATE_FILE = 'state.json';
const SESSION_DIR_RE = /^session-(\d+)$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const HOUR_RE = /^(?:[01]\d|2[0-3])$/;
const FILE_RE = /^(\d{2})\.json$/;
const SUFFIX = '\n  ]\n}\n';
const MAX_EVENTS_PER_BATCH = 5000;
const MAX_EVENT_BYTES = 32 * 1024;
const fileStateCache = new Map();

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function resolveDir(custom) {
  if (custom !== undefined && custom !== null && String(custom).trim() !== '') {
    const value = String(custom).trim();
    return path.isAbsolute(value) ? value : path.resolve(ROOT, value);
  }
  if (process.env.RECORDINGS_DIR) return path.resolve(process.env.RECORDINGS_DIR);
  try {
    const configPath = process.env.CONFIG
      ? path.resolve(process.env.CONFIG)
      : path.join(ROOT, 'config.json');
    const cfg = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    if (cfg && typeof cfg.recordingsDir === 'string' && cfg.recordingsDir.trim() !== '') {
      const value = cfg.recordingsDir.trim();
      return path.isAbsolute(value) ? value : path.resolve(ROOT, value);
    }
  } catch {
    /* usar directorio por defecto */
  }
  return path.join(ROOT, DEFAULT_DIRNAME);
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  try {
    fs.chmodSync(dir, 0o700);
  } catch {
    /* ignorar */
  }
}

function writeJsonAtomic(file, value, mode = 0o600) {
  const dir = path.dirname(file);
  ensureDir(dir);
  const tmp = path.join(dir, `.${path.basename(file)}.${process.pid}.${Date.now()}.tmp`);
  const data = JSON.stringify(value, null, 2) + '\n';
  const fd = fs.openSync(tmp, 'w', mode);
  try {
    fs.writeFileSync(fd, data);
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  try {
    fs.chmodSync(tmp, mode);
  } catch {
    /* ignorar */
  }
  fs.renameSync(tmp, file);
}

function writeTextAtomic(file, text, mode = 0o600) {
  const dir = path.dirname(file);
  ensureDir(dir);
  const tmp = path.join(dir, `.${path.basename(file)}.${process.pid}.${Date.now()}.tmp`);
  const fd = fs.openSync(tmp, 'w', mode);
  try {
    fs.writeFileSync(fd, text, 'utf8');
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  try {
    fs.chmodSync(tmp, mode);
  } catch {
    /* ignorar */
  }
  fs.renameSync(tmp, file);
}

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT') return fallback;
    throw err;
  }
}

function pad2(value) {
  return String(value).padStart(2, '0');
}

function validateSessionId(id) {
  const n = Number(id);
  if (!Number.isInteger(n) || n < 1) {
    throw httpError(400, `sessionId inválido: ${JSON.stringify(id)}`);
  }
  return n;
}

function sessionDir(dir, id) {
  return path.join(dir, `session-${validateSessionId(id)}`);
}

function statePath(dir) {
  return path.join(dir, STATE_FILE);
}

function readState(dir) {
  const raw = readJson(statePath(dir), null);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { lastSessionId: 0 };
  }
  const last = Number(raw.lastSessionId);
  return { lastSessionId: Number.isInteger(last) && last >= 0 ? last : 0 };
}

function sanitizeSize(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const width = Number(value.width);
  const height = Number(value.height);
  if (!Number.isFinite(width) || !Number.isFinite(height)) return null;
  return { width: Math.round(width), height: Math.round(height) };
}

function allocateSession(dir, meta = {}) {
  ensureDir(dir);
  const previous = readState(dir);
  const id = previous.lastSessionId + 1;
  const startedAt = new Date().toISOString();
  const session = {
    id,
    startedAt,
    user: typeof meta.user === 'string' && meta.user ? meta.user : null,
    label:
      typeof meta.label === 'string' && meta.label.trim() !== ''
        ? meta.label.trim().slice(0, 200)
        : null,
    userAgent:
      typeof meta.userAgent === 'string' && meta.userAgent
        ? meta.userAgent.slice(0, 500)
        : null,
    viewport: sanitizeSize(meta.viewport),
    screen: sanitizeSize(meta.screen),
  };
  writeJsonAtomic(statePath(dir), { lastSessionId: id, updatedAt: startedAt }, 0o600);
  const sdir = path.join(dir, `session-${id}`);
  ensureDir(sdir);
  writeJsonAtomic(path.join(sdir, 'session.json'), session, 0o600);
  return session;
}

function readSession(dir, id) {
  const sdir = sessionDir(dir, id);
  const meta = readJson(path.join(sdir, 'session.json'), null);
  if (!meta) return null;
  return { ...meta, id: validateSessionId(id) };
}

function listScreenshots(dir, sessionId) {
  const sdir = sessionDir(dir, sessionId);
  const shotsDir = path.join(sdir, 'screenshots');
  let entries;
  try {
    entries = fs.readdirSync(shotsDir, { withFileTypes: true });
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }
  const shots = [];
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    if (entry.name.startsWith('.')) continue;
    const abs = path.join(shotsDir, entry.name);
    let stat;
    try {
      stat = fs.statSync(abs);
    } catch {
      continue;
    }
    shots.push({
      sessionId: validateSessionId(sessionId),
      name: entry.name,
      file: `session-${validateSessionId(sessionId)}/screenshots/${entry.name}`,
      size: stat.size,
      modifiedAt: stat.mtime.toISOString(),
    });
  }
  shots.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  return shots;
}

function saveScreenshot(dir, sessionId, buffer, options = {}) {
  const id = validateSessionId(sessionId);
  const session = readSession(dir, id);
  if (!session) {
    throw httpError(404, `No existe la sesión de grabación ${id}`);
  }
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw httpError(400, 'La captura está vacía');
  }
  const ext = options.ext === 'jpg' || options.ext === 'jpeg' ? 'jpg' : 'png';
  const shotsDir = path.join(sessionDir(dir, id), 'screenshots');
  ensureDir(shotsDir);
  const now = options.capturedAt ? new Date(options.capturedAt) : new Date();
  const when = Number.isNaN(now.getTime()) ? new Date() : now;
  const stamp = when.toISOString().replace(/[:.]/g, '-');
  let name = `${stamp}.${ext}`;
  let counter = 1;
  while (fs.existsSync(path.join(shotsDir, name))) {
    name = `${stamp}-${counter}.${ext}`;
    counter += 1;
  }
  const abs = path.join(shotsDir, name);
  fs.writeFileSync(abs, buffer, { mode: 0o600 });
  try {
    fs.chmodSync(abs, 0o600);
  } catch {
    /* ignorar */
  }
  return {
    sessionId: id,
    name,
    file: `session-${id}/screenshots/${name}`,
    size: buffer.length,
    capturedAt: when.toISOString(),
    trigger: typeof options.trigger === 'string' ? options.trigger.slice(0, 64) : null,
  };
}

function collectSessionFiles(root, current = root, out = []) {
  let entries;
  try {
    entries = fs.readdirSync(current, { withFileTypes: true });
  } catch {
    return out;
  }
  entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const abs = path.join(current, entry.name);
    if (entry.isDirectory()) {
      collectSessionFiles(root, abs, out);
    } else if (entry.isFile()) {
      const rel = path.relative(root, abs).split(path.sep).join('/');
      let data;
      let mtime;
      try {
        data = fs.readFileSync(abs);
        mtime = fs.statSync(abs).mtime;
      } catch {
        continue;
      }
      out.push({ name: rel, data, mtime });
    }
  }
  return out;
}

function createSessionZip(dir, sessionId) {
  const id = validateSessionId(sessionId);
  const session = readSession(dir, id);
  if (!session) {
    throw httpError(404, `No existe la sesión de grabación ${id}`);
  }
  const sdir = sessionDir(dir, id);
  const entries = collectSessionFiles(sdir);
  const buffer = createZip(entries);
  return {
    sessionId: id,
    session,
    filename: `session-${id}.zip`,
    size: buffer.length,
    files: entries.map((entry) => entry.name),
    buffer,
  };
}

function listSessions(dir) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }
  const sessions = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const match = SESSION_DIR_RE.exec(entry.name);
    if (!match) continue;
    const id = Number(match[1]);
    if (!Number.isInteger(id) || id < 1) continue;
    const sdir = path.join(dir, entry.name);
    let meta = readJson(path.join(sdir, 'session.json'), null);
    if (!meta || typeof meta !== 'object') {
      let startedAt = null;
      try {
        startedAt = fs.statSync(sdir).mtime.toISOString();
      } catch {
        /* ignorar */
      }
      meta = { id, startedAt };
    }
    sessions.push({ ...meta, id });
  }
  sessions.sort((a, b) => a.id - b.id);
  for (const session of sessions) {
    try {
      session.screenshotCount = listScreenshots(dir, session.id).length;
    } catch {
      session.screenshotCount = 0;
    }
  }
  return sessions;
}

function readHours(dir, sessionId, date, hour) {
  const file = path.join(sessionDir(dir, sessionId), date, `${hour}.json`);
  const raw = fs.readFileSync(file, 'utf8');
  const data = JSON.parse(raw);
  if (!data || typeof data !== 'object' || !Array.isArray(data.events)) {
    throw new Error(`Formato inválido en ${file}`);
  }
  return { data, raw };
}

function countTypes(events) {
  const counts = {};
  for (const event of events) {
    const type = event && typeof event.type === 'string' ? event.type : 'unknown';
    counts[type] = (counts[type] || 0) + 1;
  }
  return counts;
}

function summarizeFile(dir, absFile, meta, includeTypes) {
  const summary = {
    sessionId: meta.sessionId,
    date: meta.date,
    hour: meta.hour,
    file: meta.file,
    path: absFile,
    size: meta.size,
    modifiedAt: meta.modifiedAt,
    events: null,
    firstT: null,
    lastT: null,
  };
  try {
    const { data } = readHours(dir, meta.sessionId, meta.date, meta.hour);
    const events = data.events;
    summary.events = events.length;
    summary.user = data.user ?? null;
    if (events.length > 0) {
      const first = events[0].t ?? events[0].ts ?? null;
      const last = events[events.length - 1].t ?? events[events.length - 1].ts ?? null;
      summary.firstT = first;
      summary.lastT = last;
      if (includeTypes) summary.types = countTypes(events);
    }
  } catch (err) {
    summary.error = err.message;
  }
  return summary;
}

function listRecordings(dir, filters = {}, options = {}) {
  const wantTypes = options.types === true;
  let sessionEntries;
  try {
    sessionEntries = fs.readdirSync(dir, { withFileTypes: true });
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }
  const filterSession =
    filters.sessionId !== undefined && filters.sessionId !== null && filters.sessionId !== ''
      ? validateSessionId(filters.sessionId)
      : null;
  const filterDate =
    typeof filters.date === 'string' && filters.date !== '' ? filters.date : null;
  if (filterDate && !DATE_RE.test(filterDate)) {
    throw httpError(400, `fecha inválida: ${JSON.stringify(filterDate)} (use YYYY-MM-DD)`);
  }
  const filterHour =
    filters.hour !== undefined && filters.hour !== null && String(filters.hour) !== ''
      ? String(filters.hour).padStart(2, '0')
      : null;
  if (filterHour && !HOUR_RE.test(filterHour)) {
    throw httpError(400, `hora inválida: ${JSON.stringify(filters.hour)} (use 00-23)`);
  }
  const from = typeof filters.from === 'string' && filters.from ? filters.from : null;
  const to = typeof filters.to === 'string' && filters.to ? filters.to : null;
  if (from && !DATE_RE.test(from)) throw httpError(400, 'desde inválido (use YYYY-MM-DD)');
  if (to && !DATE_RE.test(to)) throw httpError(400, 'hasta inválido (use YYYY-MM-DD)');

  const out = [];
  for (const sessionEntry of sessionEntries) {
    if (!sessionEntry.isDirectory()) continue;
    const match = SESSION_DIR_RE.exec(sessionEntry.name);
    if (!match) continue;
    const sessionId = Number(match[1]);
    if (!Number.isInteger(sessionId) || sessionId < 1) continue;
    if (filterSession !== null && sessionId !== filterSession) continue;
    const sdir = path.join(dir, sessionEntry.name);
    let dateEntries;
    try {
      dateEntries = fs.readdirSync(sdir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const dateEntry of dateEntries) {
      if (!dateEntry.isDirectory() || !DATE_RE.test(dateEntry.name)) continue;
      const date = dateEntry.name;
      if (filterDate && date !== filterDate) continue;
      if (from && date < from) continue;
      if (to && date > to) continue;
      const ddir = path.join(sdir, date);
      let hourEntries;
      try {
        hourEntries = fs.readdirSync(ddir, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const hourEntry of hourEntries) {
        if (!hourEntry.isFile()) continue;
        const fileMatch = FILE_RE.exec(hourEntry.name);
        if (!fileMatch) continue;
        const hour = fileMatch[1];
        if (!HOUR_RE.test(hour)) continue;
        if (filterHour && hour !== filterHour) continue;
        const absFile = path.join(ddir, hourEntry.name);
        let stat;
        try {
          stat = fs.statSync(absFile);
        } catch {
          continue;
        }
        const meta = {
          sessionId,
          date,
          hour,
          file: `session-${sessionId}/${date}/${hour}.json`,
          size: stat.size,
          modifiedAt: stat.mtime.toISOString(),
        };
        out.push(summarizeFile(dir, absFile, meta, wantTypes));
      }
    }
  }
  out.sort((a, b) => {
    if (a.sessionId !== b.sessionId) return a.sessionId - b.sessionId;
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    return a.hour < b.hour ? -1 : a.hour > b.hour ? 1 : 0;
  });
  return out;
}

function formatEventDate(event) {
  if (event.ts !== undefined && event.ts !== null) {
    const parsed = new Date(event.ts);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  if (typeof event.t === 'number' && Number.isFinite(event.t)) {
    const parsed = new Date(event.t);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  if (typeof event.t === 'string' && event.t !== '') {
    const parsed = new Date(event.t);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return new Date();
}

function localDateParts(date) {
  return {
    date: `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`,
    hour: pad2(date.getHours()),
  };
}

function hourFileText(sessionId, user, date, hour, lines) {
  return (
    [
      '{',
      '  "version": 1,',
      `  "sessionId": ${sessionId},`,
      `  "user": ${JSON.stringify(user || null)},`,
      `  "date": ${JSON.stringify(date)},`,
      `  "hour": ${JSON.stringify(hour)},`,
      '  "events": [',
    ].join('\n') +
    '\n' +
    lines.join(',\n') +
    SUFFIX
  );
}

function writeHourFile(file, sessionId, user, date, hour, events) {
  const lines = events.map((event) => '    ' + JSON.stringify(event));
  const text = hourFileText(sessionId, user, date, hour, lines);
  writeTextAtomic(file, text, 0o600);
}

function appendToHourFile(dir, sessionId, date, hour, events, session) {
  const sdir = sessionDir(dir, sessionId);
  const ddir = path.join(sdir, date);
  ensureDir(ddir);
  const file = path.join(ddir, `${hour}.json`);
  const rel = `session-${sessionId}/${date}/${hour}.json`;
  const lines = events.map((event) => '    ' + JSON.stringify(event));
  let cache = fileStateCache.get(file);
  const exists = fs.existsSync(file);

  if (!cache) {
    if (exists) {
      try {
        const { data, raw } = readHours(dir, sessionId, date, hour);
        if (raw.endsWith(SUFFIX)) {
          cache = { count: data.events.length };
          fileStateCache.set(file, cache);
        } else {
          const merged = data.events.concat(events);
          writeHourFile(file, sessionId, session.user, date, hour, merged);
          cache = { count: merged.length };
          fileStateCache.set(file, cache);
          return { file: rel, date, hour, events: events.length };
        }
      } catch {
        writeHourFile(file, sessionId, session.user, date, hour, events);
        cache = { count: events.length };
        fileStateCache.set(file, cache);
        return { file: rel, date, hour, events: events.length };
      }
    } else {
      writeHourFile(file, sessionId, session.user, date, hour, events);
      cache = { count: events.length };
      fileStateCache.set(file, cache);
      return { file: rel, date, hour, events: events.length };
    }
  }

  if (!exists || cache.count === 0) {
    writeHourFile(file, sessionId, session.user, date, hour, events);
    cache.count = events.length;
    fileStateCache.set(file, cache);
    return { file: rel, date, hour, events: events.length };
  }

  const size = fs.statSync(file).size;
  if (size < SUFFIX.length) {
    const { data } = readHours(dir, sessionId, date, hour);
    const merged = data.events.concat(events);
    writeHourFile(file, sessionId, session.user, date, hour, merged);
    cache.count = merged.length;
    fileStateCache.set(file, cache);
    return { file: rel, date, hour, events: events.length };
  }
  const position = size - SUFFIX.length;
  const addition = ',\n' + lines.join(',\n') + SUFFIX;
  const fd = fs.openSync(file, 'r+');
  try {
    fs.writeSync(fd, addition, position, 'utf8');
  } finally {
    fs.closeSync(fd);
  }
  cache.count += events.length;
  return { file: rel, date, hour, events: events.length };
}

function appendEvents(dir, sessionId, rawEvents, options = {}) {
  const id = validateSessionId(sessionId);
  const session = readSession(dir, id);
  if (!session) {
    throw httpError(404, `No existe la sesión de grabación ${id}; creala con POST /api/recordings/session`);
  }
  if (!Array.isArray(rawEvents) || rawEvents.length === 0) {
    throw httpError(400, 'events debe ser un array no vacío');
  }
  if (rawEvents.length > MAX_EVENTS_PER_BATCH) {
    throw httpError(413, `events supera el máximo de ${MAX_EVENTS_PER_BATCH} por lote`);
  }
  const groups = new Map();
  for (const raw of rawEvents) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      throw httpError(400, 'cada evento debe ser un objeto JSON');
    }
    const event = { ...raw };
    const when = formatEventDate(event);
    event.ts = when.toISOString();
    event.t = when.getTime();
    event.sessionId = id;
    const serialized = JSON.stringify(event);
    if (Buffer.byteLength(serialized, 'utf8') > MAX_EVENT_BYTES) {
      throw httpError(413, `un evento supera el máximo de ${MAX_EVENT_BYTES} bytes`);
    }
    const parts = localDateParts(when);
    const key = `${parts.date}|${parts.hour}`;
    let group = groups.get(key);
    if (!group) {
      group = { date: parts.date, hour: parts.hour, events: [] };
      groups.set(key, group);
    }
    group.events.push(event);
  }

  const files = [];
  for (const group of groups.values()) {
    files.push(
      appendToHourFile(dir, id, group.date, group.hour, group.events, {
        ...session,
        user: options.user || session.user,
      })
    );
  }
  return { sessionId: id, written: rawEvents.length, files };
}

function resolveInside(dir, target) {
  if (typeof target !== 'string' || target.trim() === '') {
    throw httpError(400, 'ruta de grabación requerida');
  }
  const base = path.resolve(dir);
  const candidate = path.isAbsolute(target)
    ? path.resolve(target)
    : path.resolve(base, target);
  if (candidate !== base && !candidate.startsWith(base + path.sep)) {
    throw httpError(403, 'ruta fuera del directorio de grabaciones');
  }
  return { base, full: candidate, relative: path.relative(base, candidate).split(path.sep).join('/') };
}

function resolveRecordingFile(dir, target) {
  const resolved = resolveInside(dir, target);
  if (resolved.full === resolved.base) {
    throw httpError(400, 'se requiere la ruta de un archivo de grabación');
  }
  let stat;
  try {
    stat = fs.statSync(resolved.full);
  } catch {
    throw httpError(404, `No existe la grabación ${target}`);
  }
  if (!stat.isFile()) throw httpError(400, `${target} no es un archivo de grabación`);
  return resolved;
}

function readRecording(dir, target) {
  const resolved = resolveRecordingFile(dir, target);
  const data = JSON.parse(fs.readFileSync(resolved.full, 'utf8'));
  return { ...resolved, data };
}

module.exports = {
  ROOT,
  DEFAULT_DIRNAME,
  MAX_EVENTS_PER_BATCH,
  MAX_EVENT_BYTES,
  SUFFIX,
  resolveDir,
  ensureDir,
  allocateSession,
  readSession,
  listSessions,
  listScreenshots,
  saveScreenshot,
  createSessionZip,
  listRecordings,
  appendEvents,
  resolveInside,
  resolveRecordingFile,
  readRecording,
  countTypes,
  validateSessionId,
};
