'use strict';

const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const EMU_DIR = path.join(ROOT, '.emuladores');
const SESSIONS_DIR = path.join(EMU_DIR, 'sessions');
const PROFILES_DIR = path.join(EMU_DIR, 'profiles');
const STATE_DIR = path.join(EMU_DIR, 'state');
const EMU_STATE_DIR = path.join(STATE_DIR, 'emuladores');
const LAUNCHER_STATE_DIR = path.join(STATE_DIR, 'launchers');
const BASE_CONFIG = path.join(ROOT, 'config.json');
const EXAMPLE_CONFIG = path.join(ROOT, 'config.example.json');
const DEFAULT_RUN_DIR = path.join(ROOT, '.run');
const START_SCRIPT = path.join(ROOT, 'bin', 'start-session.sh');
const PROJECT_AVD_HOME = path.join(EMU_DIR, 'avd');
const PROJECT_ANDROID_HOME = path.join(EMU_DIR, 'android-user');

const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const AVD_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;

class EmuError extends Error {}

function fail(message) {
  throw new EmuError(message);
}

function isSafeName(name) {
  return typeof name === 'string' && NAME_RE.test(name) && name !== '.' && name !== '..';
}

function assertName(name, kind = 'nombre') {
  if (!isSafeName(name)) {
    fail(
      `${kind} inválido: ${JSON.stringify(name)}. Usa solo letras, números, ".", "_" o "-" ` +
        'y debe empezar con letra o número (máx. 64).'
    );
  }
  return name;
}

function assertAvdName(name) {
  if (typeof name !== 'string' || !AVD_NAME_RE.test(name)) {
    fail(`nombre de AVD inválido: ${JSON.stringify(name)}`);
  }
  return name;
}

function ensureDirs() {
  for (const dir of [
    EMU_DIR,
    SESSIONS_DIR,
    PROFILES_DIR,
    STATE_DIR,
    EMU_STATE_DIR,
    LAUNCHER_STATE_DIR,
    PROJECT_AVD_HOME,
    PROJECT_ANDROID_HOME,
  ]) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    try {
      fs.chmodSync(dir, 0o700);
    } catch {
      /* puede pertenecer a otro usuario (p. ej. datos de Waydroid) */
    }
  }
}

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT') return fallback;
    throw new EmuError(`No se pudo leer ${file}: ${err.message}`);
  }
}

function readJsonStrict(file) {
  if (!fs.existsSync(file)) fail(`No existe ${file}`);
  return readJson(file);
}

function writeJsonAtomic(file, value, mode = 0o600) {
  const dir = path.dirname(file);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const tmp = path.join(dir, `.${path.basename(file)}.${process.pid}.tmp`);
  const data = JSON.stringify(value, null, 2) + '\n';
  const fd = fs.openSync(tmp, 'w', mode);
  try {
    fs.writeFileSync(fd, data);
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.chmodSync(tmp, mode);
  fs.renameSync(tmp, file);
  try {
    fs.chmodSync(file, mode);
  } catch {
    /* ignorar */
  }
}

function removeFile(file) {
  try {
    fs.unlinkSync(file);
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
}

function timestamp() {
  return new Date().toISOString();
}

function fileTimestamp() {
  return timestamp().replace(/[:.]/g, '-');
}

function procStatFields(pid) {
  try {
    const stat = fs.readFileSync(`/proc/${pid}/stat`, 'utf8');
    const close = stat.lastIndexOf(')');
    if (close < 0) return null;
    return stat.slice(close + 2).trim().split(/\s+/);
  } catch {
    return null;
  }
}

function readStartTime(pid) {
  const fields = procStatFields(pid);
  return fields ? fields[19] || '' : '';
}

function readProcState(pid) {
  const fields = procStatFields(pid);
  return fields ? fields[0] || '' : '';
}

function pidAlive(pid, startTime) {
  if (!Number.isInteger(pid) || pid <= 0 || !startTime) return false;
  const fields = procStatFields(pid);
  if (!fields) return false;
  const state = fields[0];
  if (state === 'Z' || state === 'X' || state === 'x') return false;
  return (fields[19] || '') === String(startTime);
}

function pidEntry(pid) {
  return { pid, starttime: readStartTime(pid) };
}

function normalizeSignal(signal) {
  if (typeof signal !== 'string') return signal;
  return /^SIG/i.test(signal) ? signal.toUpperCase() : `SIG${signal.toUpperCase()}`;
}

function killVerified(pid, startTime, signal) {
  if (!pidAlive(pid, startTime)) return false;
  const sig = normalizeSignal(signal);
  try {
    process.kill(-pid, sig);
    return true;
  } catch {
    try {
      process.kill(pid, sig);
      return true;
    } catch {
      return false;
    }
  }
}

function readPidFile(file) {
  try {
    return fs
      .readFileSync(file, 'utf8')
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [label, pid, starttime] = line.split(/\s+/);
        return { label, pid: Number(pid), starttime };
      })
      .filter((entry) => Number.isInteger(entry.pid) && entry.pid > 0);
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }
}

function sessionPidsAlive(runDir) {
  return readPidFile(path.join(runDir, 'pids')).some((entry) =>
    pidAlive(entry.pid, entry.starttime)
  );
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitFor(check, timeoutMs, intervalMs = 200) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await check()) return true;
    await sleep(intervalMs);
  }
  return false;
}

function isPortFree(host, port, timeoutMs = 400) {
  return new Promise((resolve) => {
    const server = net.createServer();
    const done = (result) => {
      try {
        server.close();
      } catch {
        /* ignorar */
      }
      resolve(result);
    };
    server.once('error', () => done(false));
    server.once('listening', () => done(true));
    try {
      server.listen({ host, port, exclusive: true });
    } catch {
      done(false);
    }
    setTimeout(() => done(false), timeoutMs).unref();
  });
}

function portOpen(host, port, timeoutMs = 500) {
  return new Promise((resolve) => {
    const socket = net.connect({ host, port });
    const done = (result) => {
      socket.destroy();
      resolve(result);
    };
    socket.once('connect', () => done(true));
    socket.once('error', () => done(false));
    socket.setTimeout(timeoutMs, () => done(false));
  });
}

function httpOk(host, port, timeoutMs = 1000) {
  return new Promise((resolve) => {
    const http = require('node:http');
    const req = http.get({ host, port, path: '/healthz', timeout: timeoutMs }, (res) => {
      res.resume();
      resolve(res.statusCode === 200);
    });
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
    req.on('error', () => resolve(false));
  });
}

function displayFree(display) {
  return (
    !fs.existsSync(`/tmp/.X${display}-lock`) && !fs.existsSync(`/tmp/.X11-unix/X${display}`)
  );
}

function which(cmd) {
  if (!cmd) return '';
  if (cmd.includes('/')) {
    return fs.existsSync(cmd) && (fs.statSync(cmd).mode & 0o111) ? cmd : '';
  }
  const dirs = (process.env.PATH || '').split(path.delimiter).filter(Boolean);
  for (const dir of dirs) {
    const candidate = path.join(dir, cmd);
    try {
      const stat = fs.statSync(candidate);
      if (stat.isFile() && stat.mode & 0o111) return candidate;
    } catch {
      /* seguir */
    }
  }
  return '';
}

function androidSdkDir() {
  const candidates = [
    process.env.ANDROID_SDK_ROOT,
    process.env.ANDROID_HOME,
    path.join(os.homedir(), 'Android', 'Sdk'),
  ].filter(Boolean);
  for (const dir of candidates) {
    if (fs.existsSync(dir)) return dir;
  }
  return '';
}

function androidTool(name) {
  const sdk = androidSdkDir();
  if (sdk) {
    const sub = name === 'emulator' ? 'emulator' : 'cmdline-tools/latest/bin';
    const candidate = path.join(sdk, sub, name);
    if (fs.existsSync(candidate)) return candidate;
    const alt = path.join(sdk, 'tools', 'bin', name);
    if (fs.existsSync(alt)) return alt;
  }
  return which(name);
}

function run(cmd, args, options = {}) {
  const result = spawnSync(cmd, args, {
    encoding: 'utf8',
    ...options,
  });
  return result;
}

function sudoRun(args, { interactive = true, quiet = false } = {}) {
  const nonInteractive = spawnSync('sudo', ['-n', ...args], {
    encoding: 'utf8',
    stdio: quiet ? ['ignore', 'pipe', 'pipe'] : 'inherit',
  });
  if (nonInteractive.status === 0) return { ok: true, out: nonInteractive.stdout || '' };
  if (!interactive) {
    return {
      ok: false,
      out: (nonInteractive.stderr || '').trim() || 'sudo no está disponible sin contraseña',
    };
  }
  const result = spawnSync('sudo', args, { encoding: 'utf8', stdio: 'inherit' });
  return { ok: result.status === 0, out: '' };
}

function urlFor(bind, port) {
  let host = bind || '127.0.0.1';
  if (host === '0.0.0.0') host = '127.0.0.1';
  else if (host === '::' || host === '[::]') host = '[::1]';
  return `http://${host}:${port}/`;
}

function checkHost(bind) {
  if (bind === '0.0.0.0') return '127.0.0.1';
  if (bind === '::') return '::1';
  return bind || '127.0.0.1';
}

function tailLines(file, count) {
  try {
    const data = fs.readFileSync(file, 'utf8');
    const lines = data.split('\n');
    if (lines.length && lines[lines.length - 1] === '') lines.pop();
    return lines.slice(-count);
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }
}

function printJson(value) {
  process.stdout.write(JSON.stringify(value, null, 2) + '\n');
}

function formatPid(pid) {
  return pid ? String(pid) : '-';
}

module.exports = {
  ROOT,
  EMU_DIR,
  SESSIONS_DIR,
  PROFILES_DIR,
  STATE_DIR,
  EMU_STATE_DIR,
  LAUNCHER_STATE_DIR,
  BASE_CONFIG,
  EXAMPLE_CONFIG,
  DEFAULT_RUN_DIR,
  START_SCRIPT,
  PROJECT_AVD_HOME,
  PROJECT_ANDROID_HOME,
  EmuError,
  fail,
  isSafeName,
  assertName,
  assertAvdName,
  ensureDirs,
  readJson,
  readJsonStrict,
  writeJsonAtomic,
  removeFile,
  timestamp,
  fileTimestamp,
  readStartTime,
  readProcState,
  pidAlive,
  pidEntry,
  killVerified,
  readPidFile,
  sessionPidsAlive,
  sleep,
  waitFor,
  isPortFree,
  portOpen,
  httpOk,
  displayFree,
  which,
  androidSdkDir,
  androidTool,
  run,
  sudoRun,
  urlFor,
  checkHost,
  tailLines,
  printJson,
  formatPid,
};
