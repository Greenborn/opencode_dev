'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');

const C = require('./common');
const S = require('./state');
const profiles = require('./profiles');
const sessions = require('./sessions');

const BINDER_NODES = ['/dev/anbox-binder', '/dev/anbox-vndbinder', '/dev/anbox-hwbinder'];
const DEFAULT_WAYDROID_CFG = '/var/lib/waydroid/waydroid.cfg';

function sessionContext(meta, options = {}) {
  const runDir = sessions.sessionRunDir(meta.name);
  const runtime = path.join(runDir, 'runtime');
  const env = {
    ...process.env,
    DISPLAY: `:${meta.display}`,
    XDG_SESSION_TYPE: 'x11',
    GDK_BACKEND: 'x11',
    QT_QPA_PLATFORM: 'xcb',
    XDG_RUNTIME_DIR: runtime,
  };
  delete env.WAYLAND_DISPLAY;
  delete env.XDG_ACTIVATION_TOKEN;
  delete env.SESSION_MANAGER;
  const dbusSocket = path.join(runDir, 'dbus.sock');
  if (fs.existsSync(dbusSocket)) env.DBUS_SESSION_BUS_ADDRESS = `unix:path=${dbusSocket}`;
  else {
    delete env.DBUS_SESSION_BUS_ADDRESS;
    delete env.DBUS_STARTER_ADDRESS;
    delete env.DBUS_STARTER_BUS_TYPE;
  }
  if (options.waylandDisplay) env.WAYLAND_DISPLAY = options.waylandDisplay;
  return { env, runDir, runtime, meta };
}

function resolveSessionForLaunch(sessionName, options = {}) {
  const meta = sessions.loadSession(sessionName);
  if (sessions.sessionRunning(sessionName)) return meta;
  if (options.startSession) {
    return { ...meta, needsStart: true };
  }
  C.fail(
    `La sesión "${sessionName}" no está activa. Iniciala con ` +
      `./emuladores sesion iniciar ${sessionName} o agregá --iniciar-sesion.`
  );
}

async function ensureSessionActive(sessionName, options = {}) {
  let meta;
  try {
    meta = resolveSessionForLaunch(sessionName, options);
  } catch (err) {
    throw err;
  }
  if (meta.needsStart) {
    process.stdout.write(`Iniciando la sesión "${sessionName}"...\n`);
    await sessions.startSession(sessionName, options);
    meta = sessions.loadSession(sessionName);
  }
  return meta;
}

function spawnDetached(command, args, { env, logFile, cwd = C.ROOT, truncate = false }) {
  const full = C.which(command);
  if (!full) C.fail(`No se encontró el ejecutable "${command}".`);
  fs.mkdirSync(path.dirname(logFile), { recursive: true, mode: 0o700 });
  const fd = fs.openSync(logFile, truncate ? 'w' : 'a', 0o600);
  let child;
  try {
    child = spawn(full, args, {
      cwd,
      detached: true,
      stdio: ['ignore', fd, fd],
      env,
    });
  } finally {
    fs.closeSync(fd);
  }
  const pid = child.pid;
  if (!pid) C.fail(`No se pudo iniciar "${command}".`);
  child.unref();
  const starttime = C.readStartTime(pid);
  return { pid, starttime, command: full, args };
}

async function waitProcessAlive(pidEntry, timeoutMs) {
  const ok = await C.waitFor(() => C.pidAlive(pidEntry.pid, pidEntry.starttime), timeoutMs, 150);
  return ok;
}

function killEntry(entry, signal) {
  if (!entry) return false;
  return C.killVerified(entry.pid, entry.starttime, signal);
}

async function terminateEntries(entries) {
  for (const entry of [...entries].reverse()) killEntry(entry, 'TERM');
  const anyAlive = () => entries.some((entry) => C.pidAlive(entry.pid, entry.starttime));
  const gone = await C.waitFor(() => !anyAlive(), 4000, 150);
  if (!gone) {
    for (const entry of [...entries].reverse()) killEntry(entry, 'KILL');
    await C.waitFor(() => !anyAlive(), 2000, 100);
  }
}

function readText(file) {
  return fs.readFileSync(file, 'utf8');
}

function setIniValue(text, section, key, value) {
  const safeValue = String(value);
  if (!/^[A-Za-z0-9_.-]+$/.test(key)) C.fail(`Clave de configuración inválida: ${key}`);
  if (/[\r\n]/.test(safeValue)) C.fail(`Valor inválido para "${key}" (contiene saltos de línea).`);
  const lines = text.split('\n');
  let start = -1;
  let end = lines.length;
  for (let i = 0; i < lines.length; i += 1) {
    const match = /^\s*\[([^\]]+)\]\s*$/.exec(lines[i]);
    if (match && match[1].trim() === section) {
      start = i;
      for (let j = i + 1; j < lines.length; j += 1) {
        if (/^\s*\[[^\]]+\]\s*$/.test(lines[j])) {
          end = j;
          break;
        }
      }
      break;
    }
  }
  const keyRe = new RegExp(`^\\s*${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*=`);
  if (start < 0) {
    if (lines.length && lines[lines.length - 1] === '') lines.pop();
    lines.push('', `[${section}]`, `${key} = ${safeValue}`, '');
    return lines.join('\n');
  }
  for (let i = start + 1; i < end; i += 1) {
    if (keyRe.test(lines[i])) {
      lines[i] = `${key} = ${safeValue}`;
      return lines.join('\n');
    }
  }
  let insertAt = end;
  while (insertAt > start + 1 && lines[insertAt - 1].trim() === '') insertAt -= 1;
  lines.splice(insertAt, 0, `${key} = ${safeValue}`);
  return lines.join('\n');
}

function writeFilePrivileged(file, content) {
  const backup = `${file}.bak-${C.fileTimestamp()}`;
  const tmp = path.join(os.tmpdir(), `emu-cfg-${process.pid}-${Date.now()}.tmp`);
  fs.writeFileSync(tmp, content, { mode: 0o600 });
  let writable = false;
  try {
    fs.accessSync(file, fs.constants.W_OK);
    writable = true;
  } catch {
    writable = false;
  }
  try {
    if (writable) {
      fs.copyFileSync(file, backup);
      fs.chmodSync(backup, 0o644);
      fs.copyFileSync(tmp, file);
      return backup;
    }
    const backupResult = C.sudoRun(['cp', '-a', file, backup], { interactive: true, quiet: true });
    if (!backupResult.ok) C.fail(`No se pudo respaldar ${file}: ${backupResult.out}`);
    const copyResult = C.sudoRun(['cp', tmp, file], { interactive: true, quiet: true });
    if (!copyResult.ok) C.fail(`No se pudo escribir ${file}: ${copyResult.out}`);
    C.sudoRun(['chmod', '644', file], { interactive: false, quiet: true });
    return backup;
  } finally {
    C.removeFile(tmp);
  }
}

function applyWaydroidConfig(profile) {
  const cfgFile = profile.waydroidCfg || DEFAULT_WAYDROID_CFG;
  if (!fs.existsSync(cfgFile)) {
    C.fail(
      `No existe ${cfgFile}. Inicializá Waydroid primero (waydroid init) o revisá el enlace /var/lib/waydroid.`
    );
  }
  const original = readText(cfgFile);
  let content = original;
  const applied = [];
  const set = (key, value) => {
    content = setIniValue(content, 'waydroid', key, value);
    applied.push(key);
  };
  if (profile.mountOverlays !== undefined) set('mount_overlays', profile.mountOverlays ? 'True' : 'False');
  if (profile.autoAdb !== undefined) set('auto_adb', profile.autoAdb ? 'True' : 'False');
  if (profile.suspendAction) set('suspend_action', profile.suspendAction);
  if (profile.imagesPath) set('images_path', profile.imagesPath);
  const properties = profile.properties || {};
  for (const [key, value] of Object.entries(properties)) {
    if (!/^[A-Za-z0-9_.-]+$/.test(key)) C.fail(`Propiedad inválida: ${key}`);
    content = setIniValue(content, 'properties', key, value);
    applied.push(`[properties] ${key}`);
  }
  if (content === original) {
    return { cfgFile, backup: null, applied, unchanged: true };
  }
  const backup = writeFilePrivileged(cfgFile, content);
  return { cfgFile, backup, applied, unchanged: false };
}

function waydroidStatus() {
  const result = spawnSync('waydroid', ['status'], { encoding: 'utf8', timeout: 10000 });
  const text = `${result.stdout || ''}${result.stderr || ''}`;
  const match = /Session:\s*(\S+)/i.exec(text);
  return { state: match ? match[1].toUpperCase() : 'DESCONOCIDO', text: text.trim(), code: result.status };
}

function ensureBinder() {
  if (BINDER_NODES.every((node) => fs.existsSync(node))) return { already: true };
  process.stdout.write('Cargando binder_linux (puede pedir contraseña de sudo)...\n');
  const mod = C.sudoRun(
    ['modprobe', 'binder_linux', 'devices=anbox-binder,anbox-vndbinder,anbox-hwbinder'],
    { interactive: true, quiet: true }
  );
  if (!mod.ok) {
    C.fail(
      `No se pudo cargar binder_linux: ${mod.out || 'sudo falló'}. ` +
        'Probá: sudo modprobe binder_linux devices="anbox-binder,anbox-vndbinder,anbox-hwbinder"'
    );
  }
  C.sudoRun(['chmod', '666', ...BINDER_NODES], { interactive: true, quiet: true });
  if (!BINDER_NODES.every((node) => fs.existsSync(node))) {
    C.fail(`binder_linux se cargó pero faltan nodos: ${BINDER_NODES.join(', ')}`);
  }
  return { already: false };
}

function ensureContainer() {
  const active = spawnSync('systemctl', ['is-active', '--quiet', 'waydroid-container']);
  if (active.status === 0) return { already: true };
  const result = C.sudoRun(['systemctl', 'start', 'waydroid-container'], {
    interactive: true,
    quiet: true,
  });
  if (!result.ok) {
    process.stderr.write(
      '[aviso] No se pudo iniciar waydroid-container con systemd; ' +
        'se intentará arrancar la sesión igualmente.\n'
    );
  }
  return { already: false, ok: result.ok };
}

function imagesAvailable(profile) {
  const dir = profile.imagesPath || '/var/lib/waydroid/images';
  return fs.existsSync(path.join(dir, 'system.img')) && fs.existsSync(path.join(dir, 'vendor.img'));
}

function sanitizeSocketPart(value) {
  return String(value).replace(/[^A-Za-z0-9_.-]/g, '-').slice(0, 32);
}

function findAvdProcessPids(avdName) {
  const pids = [];
  let entries = [];
  try {
    entries = fs.readdirSync('/proc');
  } catch {
    return pids;
  }
  for (const entry of entries) {
    if (!/^\d+$/.test(entry)) continue;
    const pid = Number(entry);
    if (pid === process.pid) continue;
    try {
      const cmd = fs
        .readFileSync(`/proc/${entry}/cmdline`, 'utf8')
        .split('\0')
        .filter(Boolean);
      if (!cmd.length) continue;
      const exe = cmd[0] || '';
      if (!/qemu-system|emulator/i.test(exe)) continue;
      const idx = cmd.indexOf('-avd');
      if (idx >= 0 && cmd[idx + 1] === avdName) pids.push(pid);
    } catch {
      /* proceso desaparecido o sin permisos */
    }
  }
  return pids;
}

async function launchWaydroid(profile, sessionMeta, options = {}) {
  if (!C.which('waydroid')) C.fail('waydroid no está instalado. Ejecutá ./install-deps.sh.');
  if (!C.which('weston')) C.fail('weston no está instalado. Ejecutá ./install-deps.sh.');

  const existingState = S.loadEmulatorState(profile.name);
  if (existingState && S.stateAlive(existingState)) {
    if (existingState.session === sessionMeta.name) {
      return { alreadyRunning: true, state: existingState };
    }
    C.fail(
      `El perfil "${profile.name}" ya se está ejecutando en la sesión "${existingState.session}". ` +
        `Detenelo con: ./emuladores emulador detener ${profile.name}`
    );
  }
  if (existingState) S.removeEmulatorState(profile.name);

  const status = waydroidStatus();
  if (status.state === 'RUNNING') {
    const running = S.listEmulatorStates().filter(
      (state) => state.running && state.type === 'waydroid'
    );
    if (running.length) {
      C.fail(
        `Waydroid ya está en ejecución (perfil "${running[0].profile}", sesión ` +
          `"${running[0].session}"). Waydroid es instancia única; detenelo primero.`
      );
    }
    C.fail(
      'Waydroid ya está en ejecución pero fue lanzado fuera de este CLI. ' +
        'Detené esa sesión (waydroid session stop) antes de lanzar otra.'
    );
  }

  if (!imagesAvailable(profile)) {
    C.fail(
      `No hay imágenes de Waydroid en ${profile.imagesPath || '/var/lib/waydroid/images'}. ` +
        'Inicializá Waydroid con "waydroid init" (requiere descarga explícita); ' +
        'este CLI no descarga imágenes automáticamente.'
    );
  }

  const ctx = sessionContext(sessionMeta);
  fs.mkdirSync(ctx.runtime, { recursive: true, mode: 0o700 });
  const logFile = path.join(ctx.runDir, `emulador-${profile.name}.log`);
  const socketName = `wayland-${sanitizeSocketPart(sessionMeta.name)}-${sanitizeSocketPart(profile.name)}`;
  const socketPath = path.join(ctx.runtime, socketName);
  if (fs.existsSync(socketPath)) {
    C.fail(
      `Ya existe el socket Wayland ${socketPath}. Puede ser un resto de un weston inactivo; ` +
        'revisá que no haya procesos weston y eliminá el socket manualmente.'
    );
  }

  const [width, height] = (profile.geometry || sessionMeta.geometry || '1280x720')
    .split('x')
    .map((n) => Number(n));
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    C.fail(`geometry inválida en el perfil: ${profile.geometry}`);
  }

  const westonArgs = [
    '--backend=x11',
    `--socket=${socketName}`,
    `--width=${width}`,
    `--height=${height}`,
    '--idle-time=0',
    ...(profile.westonArgs || []),
  ];
  const envWeston = { ...ctx.env };
  delete envWeston.WAYLAND_DISPLAY;

  let cfgInfo = null;
  if (profile.applyConfig !== false && !options.noApply) {
    try {
      cfgInfo = applyWaydroidConfig(profile);
    } catch (err) {
      C.fail(`No se pudo aplicar la configuración de Waydroid: ${err.message}`);
    }
  }

  ensureBinder();
  ensureContainer();

  const weston = spawnDetached('weston', westonArgs, {
    env: envWeston,
    logFile,
    truncate: true,
  });
  const westonReady =
    (await waitProcessAlive(weston, 15000)) &&
    (await C.waitFor(() => fs.existsSync(socketPath), 15000, 200));
  if (!westonReady) {
    killEntry(weston, 'TERM');
    killEntry(weston, 'KILL');
    const tail = C.tailLines(logFile, 20).join('\n');
    C.fail(`weston no inició el socket ${socketName}.${tail ? `\n${tail}` : ''}`);
  }

  const envWayland = { ...ctx.env, WAYLAND_DISPLAY: socketName };
  const sessionProc = spawnDetached('waydroid', ['session', 'start'], {
    env: envWayland,
    logFile,
  });

  const running = await C.waitFor(() => waydroidStatus().state === 'RUNNING', 90000, 1000);
  if (!running) {
    await terminateEntries([sessionProc, weston]);
    const tail = C.tailLines(logFile, 30).join('\n');
    C.fail(
      `Waydroid no llegó al estado RUNNING en 90s. Revisá ${logFile}.` + (tail ? `\n${tail}` : '')
    );
  }

  let ui = null;
  try {
    ui = spawnDetached('waydroid', ['show-full-ui', ...(profile.extraArgs || [])], {
      env: envWayland,
      logFile,
    });
  } catch (err) {
    process.stderr.write(`[aviso] No se pudo lanzar la UI de Waydroid: ${err.message}\n`);
  }

  const propsApplied = [];
  for (const [key, value] of Object.entries(profile.properties || {})) {
    const result = spawnSync('waydroid', ['prop', 'set', key, String(value)], {
      env: envWayland,
      encoding: 'utf8',
      timeout: 15000,
    });
    if (result.status === 0) propsApplied.push(key);
    else
      process.stderr.write(
        `[aviso] No se pudo aplicar la propiedad ${key} en caliente: ` +
          `${(result.stderr || result.stdout || '').trim()}\n`
      );
  }

  const state = {
    profile: profile.name,
    type: 'waydroid',
    session: sessionMeta.name,
    startedAt: C.timestamp(),
    waylandDisplay: socketName,
    weston,
    sessionProc,
    ui,
    log: logFile,
    cfgFile: cfgInfo ? cfgInfo.cfgFile : null,
    cfgBackup: cfgInfo ? cfgInfo.backup : null,
    systemType: profile.systemType,
    propertiesApplied: propsApplied,
  };
  S.saveEmulatorState(state);
  return { alreadyRunning: false, state };
}

async function launchAvd(profile, sessionMeta, options = {}) {
  const emulator = C.androidTool('emulator');
  if (!emulator) {
    C.fail(
      'No se encontró el emulador de Android. Instalá el SDK o ajustá ANDROID_SDK_ROOT ' +
        '(se busca en ~/Android/Sdk/emulator/emulator).'
    );
  }
  const avdName = C.assertAvdName(profile.avdName || profile.name);
  const avdInfo = profiles.getAvdInfo(avdName);
  if (!avdInfo) {
    C.fail(
      `No existe el AVD "${avdName}". Listá los disponibles con: ./emuladores avd listar`
    );
  }
  if (!avdInfo.compatible) {
    C.fail(
      `El AVD "${avdName}" (${avdInfo.abi || 'ABI desconocida'}) no se puede ejecutar en este host ` +
        `${avdInfo.hostArch}: ${avdInfo.note}.`
    );
  }

  const accelerationMode = profiles.validateAcceleration(profile.acceleration);
  const hw = profiles.detectHardwareAcceleration();
  if (accelerationMode === 'hardware' && !hw.available) {
    C.fail(
      `El perfil "${profile.name}" pide aceleración por hardware, pero no está disponible: ` +
        `${hw.detail}. Cambiá el perfil a aceleración por software (-accel off) o 'auto'.`
    );
  }
  const useSoftware = accelerationMode === 'software' || (accelerationMode === 'auto' && !hw.available);
  if (useSoftware) {
    process.stderr.write(
      `[aviso] Usando aceleración por software (-accel off, lento)` +
        (hw.available ? ' (forzada por el perfil).' : `: ${hw.detail}.`) +
        '\n'
    );
  }

  const existingState = S.loadEmulatorState(profile.name);
  if (existingState && S.stateAlive(existingState)) {
    if (existingState.session === sessionMeta.name) {
      return { alreadyRunning: true, state: existingState };
    }
    C.fail(
      `El perfil "${profile.name}" ya se está ejecutando en la sesión "${existingState.session}".`
    );
  }
  if (existingState) S.removeEmulatorState(profile.name);

  const busyPids = findAvdProcessPids(avdName);
  if (busyPids.length) {
    C.fail(
      `El AVD "${avdName}" ya está en uso por otro proceso del emulador ` +
        `(PID ${busyPids.join(', ')}). Detené esa instancia antes de lanzar otra; ` +
        'no se inició un segundo emulador.'
    );
  }

  const AVD_FATAL_LOG_RE =
    /requires hardware acceleration|emulation currently requires|PANIC|FATAL|Failed to start emulator|Could not start emulator|Unknown AVD|Cannot find AVD/i;

  if (avdInfo.legacy) {
    process.stderr.write(
      `[aviso] El AVD "${avdName}" es existente y vive en ~/.android/avd (fuera del proyecto); ` +
        'sus escrituras siguen en esa ruta. Para AVD nuevos usá ./cli avd crear ' +
        '(se guardan en .emuladores/avd).\n'
    );
  }

  const ctx = sessionContext(sessionMeta);
  fs.mkdirSync(ctx.runtime, { recursive: true, mode: 0o700 });
  const logFile = path.join(ctx.runDir, `emulador-${profile.name}.log`);
  const args = ['-avd', avdName];
  if (useSoftware) args.push('-accel', 'off');
  if (profile.geometry) args.push('-skin', profile.geometry);
  args.push(...(profile.extraArgs || []));
  const env = {
    ...ctx.env,
    ANDROID_AVD_HOME: avdInfo.homeDir || C.PROJECT_AVD_HOME,
    ANDROID_USER_HOME: C.PROJECT_ANDROID_HOME,
    ANDROID_EMULATOR_HOME: C.PROJECT_ANDROID_HOME,
    ...(profile.env || {}),
  };

  const emu = spawnDetached(emulator, args, { env, logFile, truncate: true });

  const readLog = () => {
    try {
      return fs.readFileSync(logFile, 'utf8');
    } catch {
      return '';
    }
  };

  const deadline = Date.now() + 5000;
  let failed = false;
  while (Date.now() < deadline) {
    if (!C.pidAlive(emu.pid, emu.starttime)) {
      failed = true;
      break;
    }
    if (AVD_FATAL_LOG_RE.test(readLog())) {
      failed = true;
      break;
    }
    await C.sleep(150);
  }

  if (!failed && !C.pidAlive(emu.pid, emu.starttime)) failed = true;
  if (!failed && AVD_FATAL_LOG_RE.test(readLog())) failed = true;

  if (failed) {
    killEntry(emu, 'TERM');
    killEntry(emu, 'KILL');
    const tail = C.tailLines(logFile, 25).join('\n');
    C.fail(
      `El emulador AVD "${avdName}" no pudo iniciarse.` +
        (tail ? `\n--- ${logFile} ---\n${tail}` : '')
    );
  }
  const state = {
    profile: profile.name,
    type: 'avd',
    session: sessionMeta.name,
    startedAt: C.timestamp(),
    avdName,
    emulator: emu,
    log: logFile,
  };
  S.saveEmulatorState(state);
  return { alreadyRunning: false, state };
}

async function launchEmulator(profileName, sessionName, options = {}) {
  C.ensureDirs();
  const profile = profiles.loadProfile(profileName);
  const sessionMeta = await ensureSessionActive(sessionName || sessions.DEFAULT_SESSION, options);
  if (!sessions.sessionRunning(sessionMeta.name)) {
    C.fail(`La sesión "${sessionMeta.name}" no quedó activa.`);
  }
  if (profile.type === 'waydroid') return launchWaydroid(profile, sessionMeta, options);
  if (profile.type === 'avd') return launchAvd(profile, sessionMeta, options);
  C.fail(`Tipo de perfil no soportado: ${profile.type}`);
}

async function stopEmulator(profileName, options = {}) {
  const state = S.loadEmulatorState(profileName);
  if (!state) {
    if (!options.quiet) C.fail(`El perfil "${profileName}" no está en ejecución.`);
    return { wasRunning: false };
  }
  const wasRunning = S.stateAlive(state);
  const entries = S.stateProcesses(state).filter((entry) => C.pidAlive(entry.pid, entry.starttime));

  if (state.type === 'waydroid') {
    try {
      const ctx = sessionContext(sessions.loadSession(state.session), {
        waylandDisplay: state.waylandDisplay,
      });
      spawnSync('waydroid', ['session', 'stop'], {
        env: { ...ctx.env, WAYLAND_DISPLAY: state.waylandDisplay },
        encoding: 'utf8',
        timeout: 8000,
      });
    } catch {
      /* la sesión pudo haber sido eliminada; los PIDs exactos se matan igual */
    }
  }

  await terminateEntries(entries);
  if (state.type === 'waydroid') {
    C.sudoRun(['systemctl', 'stop', 'waydroid-container'], { interactive: false, quiet: true });
    if (options.restoreConfig && state.cfgBackup && state.cfgFile) {
      const base = path.basename(state.cfgFile);
      if (path.basename(state.cfgBackup).startsWith(`${base}.bak-`) && fs.existsSync(state.cfgBackup)) {
        const res = C.sudoRun(['cp', '-a', state.cfgBackup, state.cfgFile], {
          interactive: true,
          quiet: true,
        });
        if (!res.ok) process.stderr.write(`[aviso] No se pudo restaurar ${state.cfgFile}.\n`);
      }
    }
  }

  S.removeEmulatorState(profileName);
  return { wasRunning, state };
}

function allEmulators() {
  return S.listEmulatorStates().map((state) => ({
    profile: state.profile,
    type: state.type,
    session: state.session,
    running: state.running,
    waylandDisplay: state.waylandDisplay || null,
    startedAt: state.startedAt,
    log: state.log,
    pids: S.stateProcesses(state)
      .filter((entry) => C.pidAlive(entry.pid, entry.starttime))
      .map((entry) => ({ role: entry.role, pid: entry.pid })),
  }));
}

module.exports = {
  BINDER_NODES,
  DEFAULT_WAYDROID_CFG,
  sessionContext,
  applyWaydroidConfig,
  waydroidStatus,
  ensureBinder,
  ensureContainer,
  launchEmulator,
  stopEmulator,
  allEmulators,
};
