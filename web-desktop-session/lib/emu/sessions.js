'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');

const C = require('./common');
const S = require('./state');

const DEFAULT_SESSION = 'default';
const GEOMETRY_RE = /^[1-9][0-9]{1,4}x[1-9][0-9]{1,4}$/;

function sessionDir(name) {
  return path.join(C.SESSIONS_DIR, name);
}

function sessionMetaPath(name) {
  return path.join(sessionDir(name), 'session.json');
}

function sessionConfigPath(name) {
  if (name === DEFAULT_SESSION) return C.BASE_CONFIG;
  return path.join(sessionDir(name), 'config.json');
}

function sessionRunDir(name) {
  if (name === DEFAULT_SESSION) return C.DEFAULT_RUN_DIR;
  return path.join(sessionDir(name), 'run');
}

function isValidPort(value) {
  return Number.isInteger(value) && value >= 1 && value <= 65535;
}

function parsePositive(value, label, min, max) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) {
    C.fail(`${label} inválido: ${JSON.stringify(value)} (rango ${min}-${max})`);
  }
  return n;
}

function parseBool(value, label) {
  if (typeof value === 'boolean') return value;
  const text = String(value).toLowerCase();
  if (['1', 'true', 'si', 'sí', 'yes', 'on'].includes(text)) return true;
  if (['0', 'false', 'no', 'off'].includes(text)) return false;
  C.fail(`${label} debe ser true o false (recibido ${JSON.stringify(value)})`);
}

function normalizeUsers(users) {
  if (!Array.isArray(users)) return [];
  return users
    .filter((item) => item && typeof item.user === 'string' && typeof item.password === 'string')
    .map((item) => ({ user: item.user.trim(), password: item.password }))
    .filter((item) => item.user !== '' && item.password !== '');
}

function readBaseConfig() {
  if (!fs.existsSync(C.BASE_CONFIG)) {
    C.fail(
      `No existe ${C.BASE_CONFIG}. Copiá config.example.json a config.json y configurá ` +
        'usuario y contraseña antes de crear sesiones.'
    );
  }
  const cfg = C.readJsonStrict(C.BASE_CONFIG);
  if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg)) {
    C.fail('config.json debe contener un objeto JSON');
  }
  return cfg;
}

function configUsers(cfg) {
  const users = normalizeUsers(cfg.users);
  if (
    typeof cfg.user === 'string' &&
    typeof cfg.password === 'string' &&
    cfg.user.trim() !== '' &&
    cfg.password !== ''
  ) {
    users.push({ user: cfg.user.trim(), password: cfg.password });
  }
  return users;
}

function defaultSession() {
  const cfg = readBaseConfig();
  const users = configUsers(cfg);
  return {
    name: DEFAULT_SESSION,
    createdAt: null,
    updatedAt: null,
    port: Number(cfg.port ?? 8080),
    display: Number(cfg.display ?? 99),
    vncPort: Number(cfg.vncPort ?? 5971),
    vncHost: cfg.vncHost || '127.0.0.1',
    bind: cfg.bind || '127.0.0.1',
    geometry: cfg.geometry || '1600x900',
    depth: Number(cfg.depth ?? 24),
    sessionName: cfg.sessionName || 'Escritorio remoto',
    users: users.map((u) => u.user),
    startCommand: Array.isArray(cfg.startCommand) ? cfg.startCommand : ['openbox', 'xterm'],
    configPath: C.BASE_CONFIG,
    runDir: C.DEFAULT_RUN_DIR,
    legacy: true,
  };
}

function loadSession(name) {
  C.assertName(name, 'nombre de sesión');
  if (name === DEFAULT_SESSION) return defaultSession();
  const meta = C.readJson(sessionMetaPath(name), null);
  if (!meta) C.fail(`No existe la sesión "${name}". Creala con: ./emuladores sesion crear ${name}`);
  const cfgFile = sessionConfigPath(name);
  if (!fs.existsSync(cfgFile)) {
    C.fail(`La sesión "${name}" no tiene configuración (${cfgFile}).`);
  }
  const cfg = C.readJson(cfgFile, {});
  return {
    ...meta,
    users: configUsers(cfg).map((u) => u.user),
    startCommand: Array.isArray(cfg.startCommand) ? cfg.startCommand : ['openbox', 'xterm'],
    configPath: cfgFile,
    runDir: sessionRunDir(name),
  };
}

function listSessionNames() {
  const names = [DEFAULT_SESSION];
  let entries = [];
  try {
    entries = fs.readdirSync(C.SESSIONS_DIR, { withFileTypes: true });
  } catch (err) {
    if (err.code === 'ENOENT') return names;
    throw err;
  }
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    if (!C.isSafeName(entry.name) || entry.name === DEFAULT_SESSION) continue;
    if (fs.existsSync(sessionMetaPath(entry.name))) names.push(entry.name);
  }
  return names;
}

function saveSessionMeta(meta) {
  C.assertName(meta.name, 'nombre de sesión');
  if (meta.name === DEFAULT_SESSION) C.fail('La sesión "default" es la sesión heredada y no se edita con este CLI.');
  meta.updatedAt = C.timestamp();
  C.writeJsonAtomic(sessionMetaPath(meta.name), meta, 0o600);
}

function writeSessionConfig(meta, users, baseCfg) {
  const cfg = {
    sessionName: meta.sessionName || `Escritorio ${meta.name}`,
    users: users.map((u) => ({ user: u.user, password: u.password })),
    bind: meta.bind,
    port: meta.port,
    display: meta.display,
    geometry: meta.geometry,
    depth: meta.depth,
    vncHost: meta.vncHost,
    vncPort: meta.vncPort,
    novncDir: baseCfg.novncDir || '/usr/share/novnc',
    startCommand:
      Array.isArray(meta.startCommand) && meta.startCommand.length
        ? meta.startCommand
        : Array.isArray(baseCfg.startCommand)
          ? baseCfg.startCommand
          : ['openbox', 'xterm'],
    openBrowser: false,
  };
  if (baseCfg.tls && typeof baseCfg.tls === 'object') cfg.tls = baseCfg.tls;
  if (typeof baseCfg.clipboardSync === 'boolean') cfg.clipboardSync = baseCfg.clipboardSync;
  if (typeof baseCfg.recordingsDir === 'string' && baseCfg.recordingsDir.trim()) {
    cfg.recordingsDir = baseCfg.recordingsDir;
  }
  C.writeJsonAtomic(sessionConfigPath(meta.name), cfg, 0o600);
  return cfg;
}

function usedResources() {
  const used = {
    ports: new Set(),
    displays: new Set(),
    vncPorts: new Set(),
  };
  for (const name of listSessionNames()) {
    let meta;
    try {
      meta = loadSession(name);
    } catch {
      continue;
    }
    if (isValidPort(meta.port)) used.ports.add(meta.port);
    if (Number.isInteger(meta.display)) used.displays.add(meta.display);
    if (isValidPort(meta.vncPort)) used.vncPorts.add(meta.vncPort);
  }
  return used;
}

async function allocatePort(kind, used, start) {
  for (let port = start; port <= 65535; port += 1) {
    if (used.ports.has(port) || used.vncPorts.has(port)) continue;
    if (await C.isPortFree('127.0.0.1', port)) return port;
  }
  C.fail(`No se encontró un puerto libre para ${kind}.`);
}

async function allocateDisplay(used) {
  for (let display = 99; display <= 999; display += 1) {
    if (used.displays.has(display)) continue;
    if (C.displayFree(display)) return display;
  }
  C.fail('No se encontró un display X libre.');
}

function validateGeometry(value) {
  if (typeof value !== 'string' || !GEOMETRY_RE.test(value)) {
    C.fail(`geometry inválida: ${JSON.stringify(value)}. Formato: ANCHOxALTO (ej. 1600x900).`);
  }
  return value;
}

async function createSession(name, options = {}) {
  C.ensureDirs();
  C.assertName(name, 'nombre de sesión');
  if (name === DEFAULT_SESSION) {
    C.fail('"default" ya existe (sesión heredada de config.json). Elegí otro nombre.');
  }
  if (fs.existsSync(sessionMetaPath(name))) {
    C.fail(`La sesión "${name}" ya existe.`);
  }

  const baseCfg = readBaseConfig();
  const baseUsers = configUsers(baseCfg);
  if (baseUsers.length === 0) {
    C.fail('config.json no define ningún usuario válido ("users" o "user"/"password").');
  }

  let users = baseUsers;
  if (options.user || options.password) {
    const user = options.user || baseUsers[0].user;
    if (!options.password) {
      C.fail('Si definís --usuario también debés indicar --password para la sesión.');
    }
    users = [{ user, password: options.password }];
  }

  const used = usedResources();
  const port = options.port
    ? parsePositive(options.port, 'puerto HTTP', 1, 65535)
    : await allocatePort('HTTP', used, 8080);
  const vncPort = options.vncPort
    ? parsePositive(options.vncPort, 'puerto VNC', 1, 65535)
    : await allocatePort('VNC', used, 5971);
  const display = options.display
    ? parsePositive(options.display, 'display', 1, 999)
    : await allocateDisplay(used);

  if (used.ports.has(port) || used.vncPorts.has(port)) {
    C.fail(`El puerto ${port} ya está asignado a otra sesión.`);
  }
  if (used.displays.has(display)) {
    C.fail(`El display :${display} ya está asignado a otra sesión.`);
  }

  const bind = options.bind || baseCfg.bind || '127.0.0.1';
  const vncHost = options.vncHost || baseCfg.vncHost || '127.0.0.1';
  const hostForCheck = C.checkHost(bind);
  if (!(await C.isPortFree(hostForCheck, port))) {
    C.fail(`El puerto HTTP ${port} ya está ocupado en ${hostForCheck}.`);
  }
  if (!(await C.isPortFree(C.checkHost(vncHost), vncPort))) {
    C.fail(`El puerto VNC ${vncPort} ya está ocupado en ${vncHost}.`);
  }
  if (!C.displayFree(display)) {
    C.fail(`El display :${display} ya está en uso.`);
  }

  const geometry = validateGeometry(options.geometry || baseCfg.geometry || '1600x900');
  const depth = parsePositive(options.depth ?? baseCfg.depth ?? 24, 'profundidad', 8, 32);

  const meta = {
    name,
    createdAt: C.timestamp(),
    updatedAt: C.timestamp(),
    port,
    vncPort,
    vncHost,
    bind,
    display,
    geometry,
    depth,
    sessionName: options.sessionName || `Escritorio ${name}`,
    startCommand:
      Array.isArray(options.startCommand) && options.startCommand.length
        ? options.startCommand
        : Array.isArray(baseCfg.startCommand)
          ? baseCfg.startCommand
          : ['openbox', 'xterm'],
  };

  fs.mkdirSync(sessionDir(name), { recursive: true, mode: 0o700 });
  writeSessionConfig(meta, users, baseCfg);
  saveSessionMeta(meta);
  return loadSession(name);
}

async function editSession(name, options = {}) {
  C.assertName(name, 'nombre de sesión');
  if (name === DEFAULT_SESSION) {
    C.fail('La sesión "default" se configura editando config.json (no con este subcomando).');
  }
  const meta = C.readJson(sessionMetaPath(name), null);
  if (!meta) C.fail(`No existe la sesión "${name}".`);
  const cfg = C.readJsonStrict(sessionConfigPath(name));
  if (sessionRunning(name)) {
    C.fail(`La sesión "${name}" está activa. Detenela antes de editarla.`);
  }
  const used = usedResources();
  used.ports.delete(meta.port);
  used.vncPorts.delete(meta.vncPort);
  used.displays.delete(meta.display);

  if (options.port !== undefined) {
    const port = parsePositive(options.port, 'puerto HTTP', 1, 65535);
    if (used.ports.has(port) || used.vncPorts.has(port) || !(await C.isPortFree('127.0.0.1', port))) {
      C.fail(`El puerto HTTP ${port} ya está en uso.`);
    }
    meta.port = port;
  }
  if (options.vncPort !== undefined) {
    const vncPort = parsePositive(options.vncPort, 'puerto VNC', 1, 65535);
    if (used.ports.has(vncPort) || used.vncPorts.has(vncPort) || !(await C.isPortFree('127.0.0.1', vncPort))) {
      C.fail(`El puerto VNC ${vncPort} ya está en uso.`);
    }
    meta.vncPort = vncPort;
  }
  if (options.display !== undefined) {
    const display = parsePositive(options.display, 'display', 1, 999);
    if (used.displays.has(display) || !C.displayFree(display)) {
      C.fail(`El display :${display} ya está en uso.`);
    }
    meta.display = display;
  }
  if (options.geometry !== undefined) meta.geometry = validateGeometry(options.geometry);
  if (options.depth !== undefined) meta.depth = parsePositive(options.depth, 'profundidad', 8, 32);
  if (options.bind !== undefined) meta.bind = options.bind;
  if (options.vncHost !== undefined) meta.vncHost = options.vncHost;
  if (options.sessionName !== undefined) meta.sessionName = options.sessionName;
  if (options.startCommand !== undefined) meta.startCommand = options.startCommand;

  let users = configUsers(cfg);
  if (options.user !== undefined || options.password !== undefined) {
    const current = users[0] || {};
    const user = options.user !== undefined ? options.user : current.user;
    const password = options.password !== undefined ? options.password : current.password;
    if (!user || !password) {
      C.fail('Indicá --usuario y --password para definir credenciales.');
    }
    users = [{ user, password }];
  }

  writeSessionConfig(meta, users, cfg);
  saveSessionMeta(meta);
  return loadSession(name);
}

function sessionRunning(name) {
  const runDir = sessionRunDir(name);
  return C.sessionPidsAlive(runDir);
}

function sessionPids(name) {
  return C.readPidFile(path.join(sessionRunDir(name), 'pids'))
    .filter((entry) => C.pidAlive(entry.pid, entry.starttime))
    .map((entry) => ({ label: entry.label, pid: entry.pid }));
}

async function sessionStatus(name) {
  const meta = loadSession(name);
  const running = sessionRunning(name);
  const emulators = S.statesForSession(name).map((state) => ({
    profile: state.profile,
    type: state.type,
    running: state.running,
    waylandDisplay: state.waylandDisplay || null,
    pids: S.stateProcesses(state)
      .filter((entry) => C.pidAlive(entry.pid, entry.starttime))
      .map((entry) => ({ role: entry.role, pid: entry.pid })),
  }));
  return {
    ...meta,
    running,
    url: C.urlFor(meta.bind, meta.port),
    pids: running ? sessionPids(name) : [],
    emulators,
  };
}

async function listSessions() {
  const result = [];
  for (const name of listSessionNames()) {
    try {
      result.push(await sessionStatus(name));
    } catch (err) {
      result.push({ name, error: err.message });
    }
  }
  return result;
}

function sessionStartArgs(name) {
  const args = [];
  if (name !== DEFAULT_SESSION) args.push('--session', name);
  return args;
}

async function startSession(name, options = {}) {
  C.ensureDirs();
  const meta = loadSession(name);
  const runDir = sessionRunDir(name);
  fs.mkdirSync(runDir, { recursive: true, mode: 0o700 });
  try {
    fs.chmodSync(runDir, 0o700);
  } catch {
    /* ignorar */
  }

  if (sessionRunning(name)) {
    return { alreadyRunning: true, status: await sessionStatus(name) };
  }
  if (await C.httpOk(C.checkHost(meta.bind), meta.port)) {
    return { alreadyRunning: true, status: await sessionStatus(name) };
  }

  const launcherLog = path.join(runDir, 'launcher.log');
  const fd = fs.openSync(launcherLog, 'a', 0o600);
  const args = [...sessionStartArgs(name), 'start', '--no-browser'];
  let child;
  try {
    child = spawn(C.START_SCRIPT, args, {
      cwd: C.ROOT,
      detached: true,
      stdio: ['ignore', fd, fd],
      env: process.env,
    });
  } finally {
    fs.closeSync(fd);
  }

  let starttime = C.readStartTime(child.pid);
  for (let i = 0; i < 20 && !starttime; i += 1) {
    await C.sleep(25);
    starttime = C.readStartTime(child.pid);
  }
  S.saveLauncherState({
    session: name,
    pid: child.pid,
    starttime,
    startedAt: C.timestamp(),
    log: launcherLog,
  });
  child.unref();

  const timeout = (options.timeout || 35) * 1000;
  const ready = await C.waitFor(
    () => C.httpOk(C.checkHost(meta.bind), meta.port),
    timeout,
    250
  );
  if (!ready) {
    const alive = C.pidAlive(child.pid, starttime);
    const lines = C.tailLines(launcherLog, 25);
    if (alive) {
      C.killVerified(child.pid, starttime, 'TERM');
    }
    S.removeLauncherState(name);
    const detail = lines.length ? `\n--- ${launcherLog} ---\n${lines.join('\n')}` : '';
    C.fail(`La sesión "${name}" no respondió en ${timeout / 1000}s.${detail}`);
  }

  return { alreadyRunning: false, status: await sessionStatus(name) };
}

async function stopSession(name, options = {}) {
  C.ensureDirs();
  const meta = loadSession(name);
  const wasRunning = sessionRunning(name);
  const runDir = sessionRunDir(name);

  const emulators = require('./emulators');
  for (const state of S.statesForSession(name)) {
    if (!S.stateAlive(state)) {
      S.removeEmulatorState(state.profile);
      continue;
    }
    if (options.verbose) process.stdout.write(`Deteniendo emulador "${state.profile}"...\n`);
    await emulators.stopEmulator(state.profile, { quiet: true, restoreConfig: false });
  }

  const result = spawnSync(C.START_SCRIPT, [...sessionStartArgs(name), 'stop'], {
    cwd: C.ROOT,
    encoding: 'utf8',
    env: process.env,
  });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);

  const launcher = S.loadLauncherState(name);
  if (launcher && C.pidAlive(launcher.pid, launcher.starttime)) {
    const gone = await C.waitFor(
      () => !C.pidAlive(launcher.pid, launcher.starttime),
      2500,
      150
    );
    if (!gone) {
      C.killVerified(launcher.pid, launcher.starttime, 'TERM');
      const killed = await C.waitFor(
        () => !C.pidAlive(launcher.pid, launcher.starttime),
        1500,
        100
      );
      if (!killed) C.killVerified(launcher.pid, launcher.starttime, 'KILL');
    }
  }
  S.removeLauncherState(name);

  if (result.status !== 0) {
    C.fail(`start-session.sh stop devolvió código ${result.status} para la sesión "${name}".`);
  }
  return { wasRunning, status: await sessionStatus(name), meta };
}

async function restartSession(name, options = {}) {
  await stopSession(name, { verbose: options.verbose });
  return startSession(name, options);
}

function cleanupDisplayLeftovers(display) {
  const socket = `/tmp/.X11-unix/X${display}`;
  const lock = `/tmp/.X${display}-lock`;
  try {
    const stat = fs.lstatSync(socket);
    if (!stat.isSocket()) return;
    if (stat.uid !== process.getuid()) return;
    const probe = spawnSync(
      process.execPath,
      [
        '-e',
        'const net=require("node:net");const s=net.connect(process.argv[1]);' +
          's.on("connect",()=>process.exit(0));s.on("error",()=>process.exit(1));' +
          'setTimeout(()=>process.exit(1),500);',
        socket,
      ],
      { encoding: 'utf8' }
    );
    if (probe.status !== 0) {
      fs.unlinkSync(socket);
      try {
        if (fs.lstatSync(lock).uid === process.getuid()) fs.unlinkSync(lock);
      } catch {
        /* ignorar */
      }
    }
  } catch {
    /* sin restos */
  }
}

async function deleteSession(name) {
  C.assertName(name, 'nombre de sesión');
  if (name === DEFAULT_SESSION) {
    C.fail('La sesión "default" no se puede eliminar; usa ./start-session.sh stop.');
  }
  if (!fs.existsSync(sessionMetaPath(name))) {
    C.fail(`No existe la sesión "${name}".`);
  }
  if (sessionRunning(name)) {
    C.fail(`La sesión "${name}" está activa. Detenela primero: ./emuladores sesion detener ${name}`);
  }
  const meta = C.readJson(sessionMetaPath(name), {});
  for (const state of S.statesForSession(name)) {
    if (S.stateAlive(state)) {
      C.fail(
        `El emulador "${state.profile}" sigue activo en la sesión "${name}". Detenelo primero.`
      );
    }
    S.removeEmulatorState(state.profile);
  }
  S.removeLauncherState(name);
  fs.rmSync(sessionDir(name), { recursive: true, force: true });
  if (meta.display) cleanupDisplayLeftovers(meta.display);
  return meta;
}

const LOG_SERVICES = {
  launcher: 'launcher.log',
  xvfb: 'xvfb.log',
  x11vnc: 'x11vnc.log',
  apps: 'apps.log',
  server: 'server.log',
};

function logFilePath(name, service) {
  const runDir = sessionRunDir(name);
  if (service.startsWith('emulador-')) {
    return path.join(runDir, `${service}.log`);
  }
  if (LOG_SERVICES[service]) {
    return path.join(runDir, LOG_SERVICES[service]);
  }
  C.fail(
    `Servicio de log desconocido: "${service}". Usá: ${Object.keys(LOG_SERVICES)
      .concat('emulador-<perfil>')
      .join(', ')}.`
  );
}

async function showLogs(name, options = {}) {
  const lines = options.lines ? parsePositive(options.lines, 'líneas', 1, 100000) : 80;
  const service = options.service || 'server';
  const file = logFilePath(name, service);
  if (!fs.existsSync(file)) C.fail(`No existe el log ${file}`);
  if (options.follow) {
    const child = spawn('tail', ['-n', String(lines), '-F', file], { stdio: 'inherit' });
    await new Promise((resolve) => child.on('exit', resolve));
    return;
  }
  const tail = C.tailLines(file, lines);
  if (tail.length) process.stdout.write(tail.join('\n') + '\n');
}

module.exports = {
  DEFAULT_SESSION,
  sessionDir,
  sessionMetaPath,
  sessionConfigPath,
  sessionRunDir,
  createSession,
  editSession,
  loadSession,
  listSessionNames,
  listSessions,
  sessionStatus,
  sessionRunning,
  startSession,
  stopSession,
  restartSession,
  deleteSession,
  showLogs,
  logFilePath,
  parseBool,
  parsePositive,
  validateGeometry,
  configUsers,
  usedResources,
};
