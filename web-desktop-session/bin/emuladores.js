#!/usr/bin/env node
'use strict';

const fs = require('node:fs');

const C = require('../lib/emu/common');
const sessions = require('../lib/emu/sessions');
const profiles = require('../lib/emu/profiles');
const emulators = require('../lib/emu/emulators');
const { runInteractive } = require('../lib/emu/interactive');

const HELP = `
emuladores — CLI para sesiones de escritorio virtual y emuladores Android
(perfiles Waydroid / AVD)

Uso general:
  ./emuladores <grupo> <acción> [argumentos] [opciones]

Grupos y acciones:
  interactivo               Abre el menú interactivo (también ./emuladores sin argumentos)
  perfil listar
  perfil mostrar    <perfil>
  perfil crear      <perfil> [--tipo waydroid|avd] [opciones de perfil]
  perfil editar     <perfil> [opciones de perfil]
  perfil eliminar   <perfil>

  sesion listar
  sesion mostrar    <sesión>
  sesion crear      <sesión> [--puerto N] [--vnc-puerto N] [--display N]
                             [--geometry ANCHOxALTO] [--profundidad N]
                             [--bind IP] [--vnc-host IP] [--nombre-sesion TEXTO]
                             [--usuario U --password P | --password-stdin]
                             [--app COMANDO]...
  sesion editar     <sesión> [mismas opciones que crear]
  sesion iniciar    <sesión> [--timeout SEG]
  sesion detener    <sesión>
  sesion reiniciar  <sesión> [--timeout SEG]
  sesion estado     <sesión>
  sesion logs       <sesión> [--servicio X] [--lineas N] [--seguir]
  sesion eliminar   <sesión>

  emulador iniciar  <perfil> --sesion <sesión> [--iniciar-sesion]
                             [--sin-aplicar] [--timeout SEG]
  emulador detener  <perfil> [--restaurar-config]
  emulador listar
  emulador estado

  avd listar
  avd crear <nombre> [--imagen ID] [--dispositivo DISPOSITIVO]
        Crea un AVD nuevo en .emuladores/avd (subdirectorio gitignorado)

Opciones de perfil (crear/editar):
  --tipo waydroid|avd       Tipo de perfil (solo al crear; por defecto waydroid).
  --sistema TIPO            Waydroid: VANILLA | FOSS | GAPPS (informativo;
                            cambiar la imagen requiere "waydroid init").
  --mount-overlays true|false
  --auto-adb true|false
  --suspend-action ACCIÓN   Ej. freeze, stop.
  --geometry ANCHOxALTO     Resolución (Waydroid: tamaño de weston; AVD: -skin).
  --propiedad clave=valor   Propiedad Android para [properties] (repetible).
  --borrar-propiedad clave  Elimina una propiedad del perfil (repetible).
  --weston-arg ARG          Argumento extra para weston (repetible; reemplaza lista).
  --extra-arg ARG           Argumento extra para show-full-ui / emulator (repetible).
  --imagenes-ruta RUTA      Waydroid: images_path alternativo.
  --avd-nombre NOMBRE       AVD: nombre del AVD existente (por defecto el del perfil).
  --aceleracion MODO        AVD: auto | software (-accel off) | hardware (KVM).
  --sin-aplicar-config      Waydroid: no modificar waydroid.cfg al lanzar.

Opciones comunes:
  --json                    Salida JSON (listar/mostrar/estado).
  -h, --help                Muestra esta ayuda.

Ejemplos:
  ./emuladores interactivo
  ./emuladores perfil crear trabajo --tipo waydroid --sistema GAPPS \\
      --geometry 1280x720 --propiedad persist.waydroid.width=1280 \\
      --propiedad persist.waydroid.height=720
  ./emuladores sesion crear escritorio1 --geometry 1600x900
  ./emuladores sesion iniciar escritorio1
  ./emuladores emulador iniciar trabajo --sesion escritorio1 --iniciar-sesion
  ./emuladores sesion listar
  ./emuladores sesion logs escritorio1 --servicio emulador-trabajo --lineas 100
  ./emuladores sesion detener escritorio1
  ./emuladores sesion eliminar escritorio1

Sesión "default":
  Usa config.json y .run/ como siempre. Compatible con:
    ./start-session.sh start|stop|status
  Las sesiones con nombre usan .emuladores/sessions/<nombre>/ (config 600,
  runtime, logs y PIDs propios), con display, puertos HTTP/VNC y URL únicos.

Seguridad y limpieza:
  - Nombres validados (sin path traversal); no se ejecutan comandos por shell.
  - Las credenciales se copian de config.json (o se definen al crear la sesión)
    y nunca se imprimen; los archivos de sesión se escriben con permisos 600.
  - Detener una sesión/emulador solo usa PIDs/process groups registrados y
    verificados por starttime; nunca se mata por nombre, patrón ni puerto.
  - Los perfiles Waydroid respaldan waydroid.cfg antes de aplicar cambios
    (archivo .bak-<fecha>). No se descargan imágenes automáticamente.
`;

const PROFILE_SPEC = {
  tipo: { key: 'type', type: 'value' },
  sistema: { key: 'systemType', type: 'value' },
  'mount-overlays': { key: 'mountOverlays', type: 'bool' },
  'auto-adb': { key: 'autoAdb', type: 'bool' },
  'suspend-action': { key: 'suspendAction', type: 'value' },
  geometry: { key: 'geometry', type: 'value' },
  propiedad: { key: 'properties', type: 'multi' },
  'borrar-propiedad': { key: 'deleteProperties', type: 'multi' },
  'weston-arg': { key: 'westonArgs', type: 'multi' },
  'extra-arg': { key: 'extraArgs', type: 'multi' },
  'imagenes-ruta': { key: 'imagesPath', type: 'value' },
  'avd-nombre': { key: 'avdName', type: 'value' },
  aceleracion: { key: 'acceleration', type: 'value' },
  'sin-aplicar-config': { key: 'applyConfig', type: 'bool', negate: true },
  json: { key: 'json', type: 'bool' },
};

const SESSION_SPEC = {
  puerto: { key: 'port', type: 'value' },
  'vnc-puerto': { key: 'vncPort', type: 'value' },
  display: { key: 'display', type: 'value' },
  geometry: { key: 'geometry', type: 'value' },
  profundidad: { key: 'depth', type: 'value' },
  bind: { key: 'bind', type: 'value' },
  'vnc-host': { key: 'vncHost', type: 'value' },
  'nombre-sesion': { key: 'sessionName', type: 'value' },
  usuario: { key: 'user', type: 'value' },
  password: { key: 'password', type: 'value' },
  'password-stdin': { key: 'passwordStdin', type: 'bool' },
  app: { key: 'startCommand', type: 'multi' },
  timeout: { key: 'timeout', type: 'value' },
  json: { key: 'json', type: 'bool' },
};

const EMULATOR_SPEC = {
  sesion: { key: 'session', type: 'value' },
  'iniciar-sesion': { key: 'startSession', type: 'bool' },
  'sin-aplicar': { key: 'noApply', type: 'bool' },
  timeout: { key: 'timeout', type: 'value' },
  'restaurar-config': { key: 'restoreConfig', type: 'bool' },
  json: { key: 'json', type: 'bool' },
};

function parseOptions(argv, spec) {
  const values = {};
  const positional = [];
  let i = 0;
  while (i < argv.length) {
    const arg = argv[i];
    if (arg === '-h' || arg === '--help') {
      values.help = true;
      i += 1;
      continue;
    }
    if (arg === '--') {
      positional.push(...argv.slice(i + 1));
      break;
    }
    if (arg.startsWith('--')) {
      const eq = arg.indexOf('=');
      const name = eq >= 0 ? arg.slice(2, eq) : arg.slice(2);
      const def = spec[name];
      if (!def) C.fail(`Opción desconocida: --${name}`);
      if (def.type === 'bool') {
        let flag = true;
        if (eq >= 0) {
          const raw = arg.slice(eq + 1).toLowerCase();
          if (['false', '0', 'no', 'off'].includes(raw)) flag = false;
          else if (['true', '1', 'si', 'sí', 'yes', 'on'].includes(raw)) flag = true;
          else C.fail(`Valor inválido para --${name}: ${arg.slice(eq + 1)}`);
        }
        values[def.key] = def.negate ? !flag : flag;
        i += 1;
        continue;
      }
      let raw;
      if (eq >= 0) {
        raw = arg.slice(eq + 1);
        i += 1;
      } else {
        if (i + 1 >= argv.length) C.fail(`Falta el valor de --${name}`);
        raw = argv[i + 1];
        i += 2;
      }
      if (def.type === 'multi') {
        if (!Array.isArray(values[def.key])) values[def.key] = [];
        values[def.key].push(raw);
      } else {
        values[def.key] = raw;
      }
      continue;
    }
    positional.push(arg);
    i += 1;
  }
  return { values, positional };
}

function readPasswordStdin(values) {
  if (!values.passwordStdin) return;
  delete values.passwordStdin;
  if (values.password !== undefined) C.fail('Usá --password o --password-stdin, no ambos.');
  const input = fs.readFileSync(0, 'utf8').split(/\r?\n/)[0];
  if (!input) C.fail('No se recibió contraseña por stdin.');
  values.password = input;
}

function parseBoolOpt(values, key, label) {
  if (values[key] === undefined) return undefined;
  return sessions.parseBool(values[key], label);
}

function profileOptionsFromCli(values, creating) {
  const opts = {};
  if (values.type !== undefined) opts.type = values.type;
  if (values.systemType !== undefined) opts.systemType = values.systemType;
  if (values.mountOverlays !== undefined) {
    opts.mountOverlays = parseBoolOpt(values, 'mountOverlays', '--mount-overlays');
  }
  if (values.autoAdb !== undefined) {
    opts.autoAdb = parseBoolOpt(values, 'autoAdb', '--auto-adb');
  }
  if (values.suspendAction !== undefined) opts.suspendAction = values.suspendAction;
  if (values.geometry !== undefined) opts.geometry = values.geometry;
  if (values.properties !== undefined) opts.properties = values.properties;
  if (values.deleteProperties !== undefined) opts.deleteProperties = values.deleteProperties;
  if (values.westonArgs !== undefined) opts.westonArgs = values.westonArgs;
  if (values.extraArgs !== undefined) opts.extraArgs = values.extraArgs;
  if (values.imagesPath !== undefined) opts.imagesPath = values.imagesPath;
  if (values.avdName !== undefined) opts.avdName = values.avdName;
  if (values.acceleration !== undefined) opts.acceleration = values.acceleration;
  if (values.applyConfig !== undefined) opts.applyConfig = values.applyConfig;
  if (creating && opts.type === 'avd' && !opts.avdName) opts.avdName = undefined;
  return opts;
}

function sessionOptionsFromCli(values, creating) {
  readPasswordStdin(values);
  const opts = {};
  for (const key of [
    'port',
    'vncPort',
    'display',
    'geometry',
    'depth',
    'bind',
    'vncHost',
    'sessionName',
    'user',
    'password',
  ]) {
    if (values[key] !== undefined) opts[key] = values[key];
  }
  if (values.startCommand !== undefined) opts.startCommand = values.startCommand;
  if (values.timeout !== undefined) opts.timeout = sessions.parsePositive(values.timeout, 'timeout', 1, 600);
  if (creating) return opts;
  return opts;
}

function requirePositional(positional, index, label) {
  const value = positional[index];
  if (!value) C.fail(`Falta ${label}.`);
  return value;
}

function formatEmulatorsInline(emulatorsList) {
  if (!emulatorsList || emulatorsList.length === 0) return '-';
  // Compatibilidad con objetos de sesión y de estado global.
  return emulatorsList
    .map((emu) => (emu.running === false ? `${emu.profile}(detenido)` : `${emu.profile}${emu.running ? '' : ''}`))
    .join(',');
}

async function cmdSesion(argv) {
  const action = argv[0];
  if (!action || action === '-h' || action === '--help') {
    process.stdout.write(HELP);
    return;
  }
  const rest = argv.slice(1);
  if (action === 'listar') {
    const { values } = parseOptions(rest, { json: { key: 'json', type: 'bool' } });
    const list = await sessions.listSessions();
    if (values.json) {
      C.printJson(list);
      return;
    }
    const rows = list.map((item) => {
      if (item.error) return [item.name, 'error', '-', '-', '-', item.error];
      const emu = item.emulators && item.emulators.length
        ? item.emulators.map((e) => `${e.profile}${e.running ? '' : '(detenido)'}`).join(',')
        : '-';
      return [
        item.name,
        item.running ? 'activa' : 'detenida',
        item.url,
        `:${item.display}`,
        item.vncPort,
        emu,
      ];
    });
    printTable(['SESIÓN', 'ESTADO', 'URL', 'DISPLAY', 'VNC', 'EMULADOR'], rows);
    return;
  }
  if (action === 'crear' || action === 'editar') {
    const { values, positional } = parseOptions(rest, SESSION_SPEC);
    if (values.help) {
      process.stdout.write(HELP);
      return;
    }
    const name = requirePositional(positional, 0, 'nombre de sesión');
    const opts = sessionOptionsFromCli(values, action === 'crear');
    const meta = action === 'crear'
      ? await sessions.createSession(name, opts)
      : await sessions.editSession(name, opts);
    process.stdout.write(
      `Sesión "${meta.name}" ${action === 'crear' ? 'creada' : 'actualizada'}: ` +
        `URL ${C.urlFor(meta.bind, meta.port)} | display :${meta.display} | VNC ${meta.vncPort}\n`
    );
    return;
  }
  if (action === 'iniciar' || action === 'reiniciar') {
    const { values, positional } = parseOptions(rest, SESSION_SPEC);
    if (values.help) {
      process.stdout.write(HELP);
      return;
    }
    const name = requirePositional(positional, 0, 'nombre de sesión');
    const timeout = values.timeout ? sessions.parsePositive(values.timeout, 'timeout', 1, 600) : undefined;
    const result =
      action === 'iniciar'
        ? await sessions.startSession(name, { timeout })
        : await sessions.restartSession(name, { timeout });
    const status = result.status;
    if (result.alreadyRunning) {
      process.stdout.write(`La sesión "${name}" ya estaba activa.\n`);
    } else {
      process.stdout.write(`Sesión "${name}" activa.\n`);
    }
    process.stdout.write(
      `URL: ${status.url}\nDisplay: :${status.display}  VNC: ${status.vncPort}\n` +
        `Usuario: ${(status.users || []).join(', ') || 'ver config.json'}  (contraseña: config de la sesión)\n`
    );
    return;
  }
  if (action === 'detener') {
    const { positional } = parseOptions(rest, {});
    const name = requirePositional(positional, 0, 'nombre de sesión');
    const result = await sessions.stopSession(name, { verbose: true });
    process.stdout.write(
      result.wasRunning ? `Sesión "${name}" detenida.\n` : `La sesión "${name}" no estaba activa.\n`
    );
    return;
  }
  if (action === 'estado' || action === 'mostrar') {
    const { values, positional } = parseOptions(rest, { json: { key: 'json', type: 'bool' } });
    const name = requirePositional(positional, 0, 'nombre de sesión');
    const status = await sessions.sessionStatus(name);
    if (values.json) {
      C.printJson(status);
      return;
    }
    process.stdout.write(
      `Sesión: ${status.name}${status.legacy ? ' (default/heredada)' : ''}\n` +
        `Estado: ${status.running ? 'activa' : 'detenida'}\n` +
        `URL: ${status.url}\n` +
        `Display: :${status.display}   VNC: ${status.vncHost}:${status.vncPort}\n` +
        `Geometry: ${status.geometry}   Profundidad: ${status.depth}\n` +
        `Bind: ${status.bind}\n` +
        `Usuarios: ${(status.users || []).join(', ') || '(ver config)'}\n` +
        `PID file: ${status.runDir}/pids\n`
    );
    if (status.pids.length) {
      process.stdout.write('Procesos:\n');
      for (const p of status.pids) process.stdout.write(`  ${p.label.padEnd(10)} pid ${p.pid}\n`);
    }
    if (status.emulators.length) {
      process.stdout.write('Emuladores:\n');
      for (const e of status.emulators) {
        process.stdout.write(
          `  ${e.profile} (${e.type}) ${e.running ? 'corriendo' : 'detenido'}` +
            `${e.waylandDisplay ? ` [${e.waylandDisplay}]` : ''}\n`
        );
      }
    }
    return;
  }
  if (action === 'logs') {
    const { values, positional } = parseOptions(rest, {
      servicio: { key: 'service', type: 'value' },
      lineas: { key: 'lines', type: 'value' },
      seguir: { key: 'follow', type: 'bool' },
    });
    if (values.help) {
      process.stdout.write(HELP);
      return;
    }
    const name = requirePositional(positional, 0, 'nombre de sesión');
    await sessions.showLogs(name, {
      service: values.service,
      lines: values.lines,
      follow: values.follow,
    });
    return;
  }
  if (action === 'eliminar') {
    const { positional } = parseOptions(rest, {});
    const name = requirePositional(positional, 0, 'nombre de sesión');
    const meta = await sessions.deleteSession(name);
    process.stdout.write(
      `Sesión "${name}" eliminada (display :${meta.display || '?'}, puerto ${meta.port || '?'}).\n`
    );
    return;
  }
  C.fail(`Acción de sesión desconocida: "${action}". Usá ./emuladores --help.`);
}

function cmdPerfil(argv) {
  const action = argv[0];
  if (!action || action === '-h' || action === '--help') {
    process.stdout.write(HELP);
    return;
  }
  const rest = argv.slice(1);
  if (action === 'listar') {
    const { values } = parseOptions(rest, { json: { key: 'json', type: 'bool' } });
    const list = profiles.listProfiles();
    if (values.json) {
      C.printJson(list);
      return;
    }
    const rows = list.map((p) => {
      const detalle =
        p.type === 'waydroid'
          ? `${p.systemType || '-'} ${p.geometry || '-'}`
          : `AVD ${p.avdName || p.name} (${p.acceleration || 'auto'})${p.geometry ? ` ${p.geometry}` : ''}`;
      return [
        p.name,
        p.type,
        detalle,
        p.running ? `corriendo (${p.sessions.join(',')})` : 'detenido',
      ];
    });
    printTable(['PERFIL', 'TIPO', 'DETALLE', 'ESTADO'], rows);
    return;
  }
  if (action === 'mostrar') {
    const { values, positional } = parseOptions(rest, { json: { key: 'json', type: 'bool' } });
    const name = requirePositional(positional, 0, 'nombre de perfil');
    const profile = profiles.loadProfile(name);
    if (values.json) {
      C.printJson(profile);
      return;
    }
    C.printJson(profile);
    return;
  }
  if (action === 'crear') {
    const { values, positional } = parseOptions(rest, PROFILE_SPEC);
    if (values.help) {
      process.stdout.write(HELP);
      return;
    }
    const name = requirePositional(positional, 0, 'nombre de perfil');
    const opts = profileOptionsFromCli(values, true);
    const profile = profiles.createProfile(name, opts);
    process.stdout.write(`Perfil "${profile.name}" (${profile.type}) creado.\n`);
    return;
  }
  if (action === 'editar') {
    const { values, positional } = parseOptions(rest, PROFILE_SPEC);
    if (values.help) {
      process.stdout.write(HELP);
      return;
    }
    const name = requirePositional(positional, 0, 'nombre de perfil');
    const opts = profileOptionsFromCli(values, false);
    if (values.type !== undefined) C.fail('No se puede cambiar --tipo al editar un perfil.');
    const profile = profiles.editProfile(name, opts);
    process.stdout.write(`Perfil "${profile.name}" actualizado.\n`);
    return;
  }
  if (action === 'eliminar') {
    const { positional } = parseOptions(rest, {});
    const name = requirePositional(positional, 0, 'nombre de perfil');
    profiles.deleteProfile(name);
    process.stdout.write(`Perfil "${name}" eliminado.\n`);
    return;
  }
  C.fail(`Acción de perfil desconocida: "${action}". Usá ./emuladores --help.`);
}

async function cmdEmulador(argv) {
  const action = argv[0];
  if (!action || action === '-h' || action === '--help') {
    process.stdout.write(HELP);
    return;
  }
  const rest = argv.slice(1);
  if (action === 'iniciar') {
    const { values, positional } = parseOptions(rest, EMULATOR_SPEC);
    if (values.help) {
      process.stdout.write(HELP);
      return;
    }
    const profileName = requirePositional(positional, 0, 'nombre de perfil');
    const sessionName = values.session || sessions.DEFAULT_SESSION;
    const timeout = values.timeout ? sessions.parsePositive(values.timeout, 'timeout', 1, 600) : undefined;
    const result = await emulators.launchEmulator(profileName, sessionName, {
      startSession: Boolean(values.startSession),
      noApply: Boolean(values.noApply),
      timeout,
    });
    const sessionMeta = sessions.loadSession(sessionName);
    const state = result.state;
    if (values.json) {
      C.printJson({ alreadyRunning: result.alreadyRunning, state, url: C.urlFor(sessionMeta.bind, sessionMeta.port) });
      return;
    }
    if (result.alreadyRunning) {
      process.stdout.write(`El perfil "${profileName}" ya estaba corriendo en la sesión "${sessionName}".\n`);
    } else {
      process.stdout.write(`Emulador "${profileName}" (${state.type}) iniciado en la sesión "${sessionName}".\n`);
    }
    process.stdout.write(`URL de la sesión: ${C.urlFor(sessionMeta.bind, sessionMeta.port)}\n`);
    process.stdout.write(`Display X: :${sessionMeta.display}\n`);
    if (state.waylandDisplay) process.stdout.write(`Socket Wayland: ${state.waylandDisplay}\n`);
    if (state.cfgBackup) process.stdout.write(`Backup waydroid.cfg: ${state.cfgBackup}\n`);
    if (state.log) process.stdout.write(`Log: ${state.log}\n`);
    if (state.systemType) process.stdout.write(`systemType del perfil: ${state.systemType} (informativo)\n`);
    const pids = Object.entries(state)
      .filter(([key, value]) => value && typeof value === 'object' && value.pid)
      .map(([key, value]) => `${key}=${value.pid}`);
    if (pids.length) process.stdout.write(`PIDs: ${pids.join(' ')}\n`);
    if (!result.alreadyRunning && state.log) {
      const tail = C.tailLines(state.log, 15);
      if (tail.length) {
        process.stdout.write(`--- Log de inicio (${state.log}) ---\n${tail.join('\n')}\n`);
      }
    }
    process.stdout.write(`Para detenerlo: ./emuladores emulador detener ${profileName}\n`);
    return;
  }
  if (action === 'detener') {
    const { values, positional } = parseOptions(rest, EMULATOR_SPEC);
    if (values.help) {
      process.stdout.write(HELP);
      return;
    }
    const profileName = requirePositional(positional, 0, 'nombre de perfil');
    const result = await emulators.stopEmulator(profileName, {
      quiet: true,
      restoreConfig: Boolean(values.restoreConfig),
    });
    if (result.wasRunning) process.stdout.write(`Emulador "${profileName}" detenido.\n`);
    else process.stdout.write(`El perfil "${profileName}" no estaba en ejecución (estado limpiado).\n`);
    if (values.restoreConfig && result.state && result.state.cfgBackup) {
      process.stdout.write(`Configuración restaurada desde ${result.state.cfgBackup} (si fue posible).\n`);
    }
    return;
  }
  if (action === 'listar' || action === 'estado') {
    const { values } = parseOptions(rest, { json: { key: 'json', type: 'bool' } });
    const list = emulators.allEmulators();
    if (values.json) {
      C.printJson(list);
      return;
    }
    if (list.length === 0) {
      process.stdout.write('No hay emuladores registrados en ejecución o detenidos.\n');
      return;
    }
    const rows = list.map((e) => [
      e.profile,
      e.type,
      e.session,
      e.running ? 'corriendo' : 'detenido',
      e.waylandDisplay || '-',
      e.pids.map((p) => `${p.role}:${p.pid}`).join(',') || '-',
    ]);
    printTable(['PERFIL', 'TIPO', 'SESIÓN', 'ESTADO', 'WAYLAND', 'PIDS'], rows);
    return;
  }
  C.fail(`Acción de emulador desconocida: "${action}". Usá ./emuladores --help.`);
}

function cmdAvd(argv) {
  const action = argv[0];
  if (!action || action === '-h' || action === '--help') {
    process.stdout.write(HELP);
    return;
  }
  if (action === 'listar') {
    const avds = profiles.listAvds();
    if (avds.length === 0) {
      process.stdout.write('No se encontraron AVDs en el proyecto ni en ~/.android/avd.\n');
      return;
    }
    const hw = profiles.detectHardwareAcceleration();
    process.stdout.write(
      `Aceleración por hardware: ${hw.available ? 'disponible' : 'NO disponible'} (${hw.detail})\n`
    );
    process.stdout.write(`AVDs nuevos se guardan en: ${profiles.PROJECT_AVD_HOME} (gitignorado)\n`);
    printTable(
      ['AVD', 'TARGET', 'ABI', 'ACELERACIÓN', 'EJECUTABLE AHORA', 'ORIGEN', 'RUTA'],
      avds.map((a) => [
        a.name,
        a.target || '-',
        a.abi || '-',
        a.acceleration,
        a.runnableNow ? 'sí' : `no (${a.note})`,
        a.inProject ? 'proyecto' : 'legacy',
        a.path,
      ])
    );
    return;
  }
  if (action === 'crear') {
    const { values, positional } = parseOptions(rest, {
      imagen: { key: 'image', type: 'value' },
      dispositivo: { key: 'device', type: 'value' },
      json: { key: 'json', type: 'bool' },
    });
    if (values.help) {
      process.stdout.write(HELP);
      return;
    }
    const name = requirePositional(positional, 0, 'nombre del AVD');
    const info = profiles.createAvd(name, { image: values.image, device: values.device });
    if (values.json) {
      C.printJson(info);
      return;
    }
    process.stdout.write(
      `AVD "${info.name}" creado en ${info.path} (subdirectorio gitignorado del proyecto).\n` +
        `ABI: ${info.abi || '-'} | Aceleración: ${info.acceleration}\n`
    );
    return;
  }
  C.fail(`Acción de avd desconocida: "${action}". Usá ./emuladores --help.`);
}

function printTable(headers, rows) {
  const widths = headers.map((header, i) =>
    Math.max(header.length, ...rows.map((row) => String(row[i] ?? '').length))
  );
  const line = (cells) =>
    cells.map((cell, i) => String(cell ?? '').padEnd(widths[i])).join('  ').replace(/\s+$/, '');
  process.stdout.write(line(headers) + '\n');
  process.stdout.write(line(widths.map((width) => '-'.repeat(width))) + '\n');
  for (const row of rows) process.stdout.write(line(row) + '\n');
}

async function main() {
  const argv = process.argv.slice(2);
  if (argv.length === 0) {
    if (process.stdin.isTTY && process.stdout.isTTY) {
      await runInteractive();
    } else {
      process.stdout.write(HELP);
    }
    return;
  }
  const first = argv[0];
  if (first === '-h' || first === '--help' || first === 'help' || first === 'ayuda') {
    process.stdout.write(HELP);
    return;
  }
  if (first === '--version' || first === 'version') {
    process.stdout.write('emuladores 1.1.0\n');
    return;
  }
  if (first === 'interactivo' || first === 'interactive' || first === 'menu' || first === 'tui' || first === 'consola') {
    await runInteractive();
    return;
  }
  if (first === 'sesion' || first === 'sesión' || first === 'sesiones') {
    await cmdSesion(argv.slice(1));
    return;
  }
  if (first === 'perfil' || first === 'perfiles') {
    cmdPerfil(argv.slice(1));
    return;
  }
  if (first === 'emulador' || first === 'emuladores') {
    await cmdEmulador(argv.slice(1));
    return;
  }
  if (first === 'avd') {
    cmdAvd(argv.slice(1));
    return;
  }
  C.fail(`Comando desconocido: "${first}". Usá ./emuladores --help.`);
}

main().catch((err) => {
  if (err instanceof C.EmuError) {
    process.stderr.write(`error: ${err.message}\n`);
  } else {
    process.stderr.write(`error inesperado: ${err && err.stack ? err.stack : err}\n`);
  }
  process.exitCode = 1;
});
