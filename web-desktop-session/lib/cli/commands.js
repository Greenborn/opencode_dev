'use strict';

const fs = require('node:fs');
const path = require('node:path');

const C = require('../emu/common');
const sessions = require('../emu/sessions');
const profiles = require('../emu/profiles');
const emulators = require('../emu/emulators');
const recordings = require('../recordings');
const ui = require('./ui');

const VERSION = '2.0.0';

const HELP = `
cli — sesiones de escritorio virtual y emuladores Android

USO
  ./cli                              Abre el menú interactivo (en terminal TTY)
  ./cli interactivo                  Abre el menú interactivo
  ./cli <grupo> <acción> [args]      Ejecuta una acción no interactiva
  ./cli --help                       Muestra esta ayuda
  ./cli --version                    Muestra la versión

GRUPOS Y ACCIONES
  interactivo (alias: tui, menu)

  perfil (alias: profile)
    listar                          Lista perfiles
    mostrar    <perfil>             Muestra un perfil en JSON
    crear      <perfil> [opciones]  Crea un perfil (tipo por defecto: waydroid)
    editar     <perfil> [opciones]  Edita un perfil existente
    eliminar   <perfil>             Elimina un perfil

  sesion (alias: session)
    listar                          Lista sesiones (incluye "default")
    mostrar    <sesión>             Estado y detalle de una sesión
    crear      <sesión> [opciones]  Crea una sesión con display/puertos propios
    editar     <sesión> [opciones]  Edita una sesión detenida
    iniciar    <sesión> [--timeout SEG]
    detener    <sesión>
    reiniciar  <sesión> [--timeout SEG]
    estado     <sesión>
    logs       <sesión> [--servicio X] [--lineas N] [--seguir]
    eliminar   <sesión>

  emulador (alias: emulator)
    iniciar    <perfil> --sesion <sesión> [--iniciar-sesion]
               [--sin-aplicar] [--timeout SEG]
    detener    <perfil> [--restaurar-config]
    listar                          Lista emuladores activos y detenidos
    estado                          Igual que listar

  avd (alias: avds)
    listar                          Lista AVDs (proyecto + ~/.android/avd)
    crear      <nombre> [--imagen ID] [--dispositivo DISPOSITIVO]
                                    Crea un AVD nuevo en .emuladores/avd (gitignorado)

  grabacion (alias: grabaciones, recording, recordings)
    listar     [--sesion N] [--fecha AAAA-MM-DD] [--hora HH]
               [--desde AAAA-MM-DD] [--hasta AAAA-MM-DD] [--json]
    consultar  <archivo> | --sesion N [--fecha AAAA-MM-DD] [--hora HH]
               [--resumen] [--eventos] [--json]
    copiar     <origen> <destino> | [--sesion N ...] <destino>
    descargar  <sesion> [destino] | --sesion N [destino]
               Exporta la sesión completa (eventos JSON + capturas) como ZIP
    eliminar   <archivo> | --sesion N [--fecha ...] [--hora ...] | --todo
    (las acciones aceptan --directorio RUTA para usar otro directorio de grabaciones)

OPCIONES GLOBALES
  --json          Salida JSON donde aplique (listar/mostrar/estado/iniciar)
  --no-color      Desactiva colores (también NO_COLOR=1)
  -h, --help      Ayuda
  --version       Versión

OPCIONES DE PERFIL (crear/editar)
  --tipo waydroid|avd             Tipo de perfil (solo al crear; por defecto waydroid)
  --sistema TIPO                  Waydroid: VANILLA | FOSS | GAPPS
  --mount-overlays true|false     Waydroid: montar overlays
  --auto-adb true|false           Waydroid: auto ADB
  --suspend-action ACCIÓN         Waydroid: p. ej. freeze, stop
  --geometry ANCHOxALTO           Resolución de la sesión/emulador
  --propiedad clave=valor         Waydroid: propiedad Android (repetible)
  --borrar-propiedad clave        Waydroid: elimina una propiedad (repetible)
  --weston-arg ARG                Waydroid: argumento extra para weston (repetible)
  --extra-arg ARG                 Argumento extra para emulador (repetible)
  --imagenes-ruta RUTA            Waydroid: images_path alternativo
  --avd-nombre NOMBRE             AVD: nombre del AVD existente
  --aceleracion MODO              AVD: auto | software (-accel off) | hardware (KVM)
  --sin-aplicar-config            Waydroid: no modificar waydroid.cfg al lanzar

OPCIONES DE SESIÓN (crear/editar)
  --puerto N                      Puerto HTTP (vacío = automático)
  --vnc-puerto N                  Puerto VNC (vacío = automático)
  --display N                     Display X (vacío = automático)
  --geometry ANCHOxALTO           Resolución de la sesión
  --profundidad N                 Profundidad de color (8-32)
  --bind IP                       Dirección de escucha HTTP
  --vnc-host IP                   Host de x11vnc
  --nombre-sesion TEXTO           Nombre visible de la sesión
  --usuario U --password P        Credenciales propias (o --password-stdin)
  --app COMANDO                   Comando a abrir al iniciar (repetible)

EJEMPLOS
  ./cli
  ./cli perfil crear trabajo --tipo waydroid --sistema GAPPS \\
       --geometry 1280x720 --propiedad persist.waydroid.width=1280
  ./cli sesion crear escritorio1 --geometry 1600x900
  ./cli sesion iniciar escritorio1
  ./cli emulador iniciar trabajo --sesion escritorio1 --iniciar-sesion
  ./cli sesion listar --json
  ./cli sesion logs escritorio1 --servicio server --lineas 100
  ./cli sesion detener escritorio1
  ./cli sesion eliminar escritorio1

NOTAS DE SEGURIDAD
  - Nombres validados (sin path traversal); sin comandos por shell.
  - Credenciales en archivos con permisos 600; nunca se imprimen.
  - Detener sesiones/emuladores solo usa PIDs registrados y verificados.
  - La sesión "default" usa config.json y .run/ (compatible con start-session.sh).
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

const GRABACION_SPEC = {
  sesion: { key: 'sessionId', type: 'value' },
  fecha: { key: 'date', type: 'value' },
  hora: { key: 'hour', type: 'value' },
  desde: { key: 'from', type: 'value' },
  hasta: { key: 'to', type: 'value' },
  json: { key: 'json', type: 'bool' },
  resumen: { key: 'summary', type: 'bool' },
  eventos: { key: 'events', type: 'bool' },
  todo: { key: 'all', type: 'bool' },
  directorio: { key: 'dir', type: 'value' },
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

function sessionOptionsFromCli(values) {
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
  return opts;
}

function requirePositional(positional, index, label) {
  const value = positional[index];
  if (!value) C.fail(`Falta ${label}.`);
  return value;
}

function showProfileSummary(profile) {
  const entries = [
    ['Perfil', ui.highlight(profile.name)],
    ['Tipo', profile.type],
  ];
  if (profile.type === 'waydroid') {
    entries.push(['Sistema', profile.systemType || '-']);
    entries.push(['Geometry', profile.geometry || '-']);
    entries.push(['Mount overlays', String(Boolean(profile.mountOverlays))]);
    entries.push(['Auto ADB', String(Boolean(profile.autoAdb))]);
    entries.push(['Suspend action', profile.suspendAction || '-']);
    entries.push(['Aplicar config', String(profile.applyConfig !== false)]);
    if (profile.properties && Object.keys(profile.properties).length) {
      entries.push(['Propiedades', Object.keys(profile.properties).join(', ')]);
    }
  } else {
    entries.push(['AVD', profile.avdName || profile.name]);
    entries.push(['Aceleración', profile.acceleration || 'auto']);
    entries.push(['Geometry', profile.geometry || '-']);
  }
  ui.blank();
  ui.keyValue(entries);
}

function showSessionSummary(meta, status) {
  const entries = [
    ['Sesión', ui.highlight(meta.name)],
    ['Estado', ui.badge(status && status.running ? 'activa' : 'detenida')],
    ['URL', ui.url(C.urlFor(meta.bind, meta.port))],
    ['Display', `:${meta.display}`],
    ['VNC', `${meta.vncHost || '127.0.0.1'}:${meta.vncPort}`],
    ['Geometry', `${meta.geometry} @ ${meta.depth} bits`],
    ['Bind', meta.bind],
    ['Usuarios', (status && status.users && status.users.join(', ')) || (meta.users || []).join(', ') || '(ver config)'],
  ];
  if (meta.sessionName) entries.splice(1, 0, ['Nombre', meta.sessionName]);
  ui.blank();
  ui.keyValue(entries);
}

async function cmdSesion(argv, globalJson) {
  const action = argv[0];
  if (!action || action === '-h' || action === '--help') {
    process.stdout.write(HELP);
    return;
  }
  const rest = argv.slice(1);
  if (action === 'listar' || action === 'ls' || action === 'list') {
    const { values, positional } = parseOptions(rest, { json: { key: 'json', type: 'bool' } });
    if (positional.length) C.fail(`Argumento inesperado: ${positional[0]}`);
    const list = await sessions.listSessions();
    if (values.json || globalJson) {
      C.printJson(list);
      return;
    }
    const rows = list.map((item) => {
      if (item.error) return [item.name, ui.badge('error'), '-', '-', '-', item.error];
      const emu = item.emulators && item.emulators.length
        ? item.emulators.map((e) => `${e.profile}${e.running ? '' : ' (detenido)'}`).join(', ')
        : '-';
      return [
        item.name,
        ui.badge(item.running ? 'activa' : 'detenida'),
        ui.url(item.url),
        `:${item.display}`,
        String(item.vncPort),
        emu,
      ];
    });
    ui.table(['SESIÓN', 'ESTADO', 'URL', 'DISPLAY', 'VNC', 'EMULADOR'], rows);
    return;
  }
  if (action === 'crear' || action === 'create' || action === 'editar' || action === 'edit') {
    const { values, positional } = parseOptions(rest, SESSION_SPEC);
    if (values.help) {
      process.stdout.write(HELP);
      return;
    }
    const name = requirePositional(positional, 0, 'nombre de sesión');
    const opts = sessionOptionsFromCli(values);
    const creating = action === 'crear' || action === 'create';
    const meta = creating
      ? await sessions.createSession(name, opts)
      : await sessions.editSession(name, opts);
    if (values.json || globalJson) {
      C.printJson(meta);
      return;
    }
    ui.success(`Sesión "${meta.name}" ${creating ? 'creada' : 'actualizada'}.`);
    ui.keyValue([
      ['URL', ui.url(C.urlFor(meta.bind, meta.port))],
      ['Display', `:${meta.display}`],
      ['VNC', String(meta.vncPort)],
      ['Geometry', meta.geometry],
    ]);
    ui.nextStep(`./cli sesion iniciar ${meta.name}`);
    return;
  }
  if (action === 'iniciar' || action === 'start' || action === 'reiniciar' || action === 'restart') {
    const { values, positional } = parseOptions(rest, SESSION_SPEC);
    if (values.help) {
      process.stdout.write(HELP);
      return;
    }
    const name = requirePositional(positional, 0, 'nombre de sesión');
    const timeout = values.timeout ? sessions.parsePositive(values.timeout, 'timeout', 1, 600) : undefined;
    const result =
      action === 'iniciar' || action === 'start'
        ? await sessions.startSession(name, { timeout })
        : await sessions.restartSession(name, { timeout });
    const status = result.status;
    if (values.json || globalJson) {
      C.printJson({ alreadyRunning: result.alreadyRunning, status });
      return;
    }
    if (result.alreadyRunning) ui.info(`La sesión "${name}" ya estaba activa.`);
    else ui.success(`Sesión "${name}" activa.`);
    ui.keyValue([
      ['URL', ui.url(status.url)],
      ['Display', `:${status.display}`],
      ['VNC', `${status.vncHost || '127.0.0.1'}:${status.vncPort}`],
      ['Usuarios', (status.users || []).join(', ') || 'ver config.json'],
      ['Contraseña', 'config de la sesión (no se muestra)'],
    ]);
    return;
  }
  if (action === 'detener' || action === 'stop') {
    const { positional } = parseOptions(rest, {});
    const name = requirePositional(positional, 0, 'nombre de sesión');
    const result = await sessions.stopSession(name, { verbose: true });
    if (result.wasRunning) ui.success(`Sesión "${name}" detenida.`);
    else ui.info(`La sesión "${name}" no estaba activa.`);
    return;
  }
  if (action === 'estado' || action === 'status' || action === 'mostrar' || action === 'show') {
    const { values, positional } = parseOptions(rest, { json: { key: 'json', type: 'bool' } });
    const name = requirePositional(positional, 0, 'nombre de sesión');
    const status = await sessions.sessionStatus(name);
    if (values.json || globalJson) {
      C.printJson(status);
      return;
    }
    ui.banner(
      `Sesión ${status.name}${status.legacy ? ' (default/heredada)' : ''}`,
      status.running ? 'Activa' : 'Detenida'
    );
    ui.keyValue([
      ['Estado', ui.badge(status.running ? 'activa' : 'detenida')],
      ['URL', ui.url(status.url)],
      ['Display', `:${status.display}`],
      ['VNC', `${status.vncHost}:${status.vncPort}`],
      ['Geometry', `${status.geometry} @ ${status.depth} bits`],
      ['Bind', status.bind],
      ['Users', (status.users || []).join(', ') || '(ver config)'],
      ['PIDs', `${status.runDir}/pids`],
    ]);
    if (status.pids.length) {
      ui.section('Procesos');
      ui.table(
        ['SERVICIO', 'PID'],
        status.pids.map((p) => [p.label, String(p.pid)])
      );
    }
    if (status.emulators.length) {
      ui.section('Emuladores');
      ui.table(
        ['PERFIL', 'TIPO', 'ESTADO', 'WAYLAND'],
        status.emulators.map((e) => [
          e.profile,
          e.type,
          ui.badge(e.running ? 'corriendo' : 'detenido'),
          e.waylandDisplay || '-',
        ])
      );
    }
    return;
  }
  if (action === 'logs' || action === 'log') {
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
  if (action === 'eliminar' || action === 'delete' || action === 'rm') {
    const { positional } = parseOptions(rest, {});
    const name = requirePositional(positional, 0, 'nombre de sesión');
    const meta = await sessions.deleteSession(name);
    ui.success(
      `Sesión "${name}" eliminada (display :${meta.display || '?'}, puerto ${meta.port || '?'}).`
    );
    return;
  }
  C.fail(`Acción de sesión desconocida: "${action}". Usá ./cli --help.`);
}

function cmdPerfil(argv, globalJson) {
  const action = argv[0];
  if (!action || action === '-h' || action === '--help') {
    process.stdout.write(HELP);
    return;
  }
  const rest = argv.slice(1);
  if (action === 'listar' || action === 'ls' || action === 'list') {
    const { values } = parseOptions(rest, { json: { key: 'json', type: 'bool' } });
    const list = profiles.listProfiles();
    if (values.json || globalJson) {
      C.printJson(list);
      return;
    }
    const rows = list.map((p) => {
      const detalle =
        p.type === 'waydroid'
          ? `${p.systemType || '-'} ${p.geometry || '-'}`
          : `AVD ${p.avdName || p.name} (${p.acceleration || 'auto'})${p.geometry ? ` ${p.geometry}` : ''}`;
      const estado = p.running
        ? ui.badge('corriendo') + ui.style.gray(` (${p.sessions.join(', ')})`)
        : ui.badge('detenido');
      return [ui.highlight(p.name), p.type, detalle, estado];
    });
    ui.table(['PERFIL', 'TIPO', 'DETALLE', 'ESTADO'], rows);
    return;
  }
  if (action === 'mostrar' || action === 'show') {
    const { values, positional } = parseOptions(rest, { json: { key: 'json', type: 'bool' } });
    const name = requirePositional(positional, 0, 'nombre de perfil');
    const profile = profiles.loadProfile(name);
    if (values.json || globalJson) {
      C.printJson(profile);
      return;
    }
    showProfileSummary(profile);
    ui.section('Detalle JSON');
    process.stdout.write(JSON.stringify(profile, null, 2) + '\n');
    return;
  }
  if (action === 'crear' || action === 'create') {
    const { values, positional } = parseOptions(rest, PROFILE_SPEC);
    if (values.help) {
      process.stdout.write(HELP);
      return;
    }
    const name = requirePositional(positional, 0, 'nombre de perfil');
    const opts = profileOptionsFromCli(values, true);
    const profile = profiles.createProfile(name, opts);
    if (values.json || globalJson) {
      C.printJson(profile);
      return;
    }
    ui.success(`Perfil "${profile.name}" (${profile.type}) creado.`);
    ui.nextStep(`./cli emulador iniciar ${profile.name} --sesion default --iniciar-sesion`);
    return;
  }
  if (action === 'editar' || action === 'edit') {
    const { values, positional } = parseOptions(rest, PROFILE_SPEC);
    if (values.help) {
      process.stdout.write(HELP);
      return;
    }
    const name = requirePositional(positional, 0, 'nombre de perfil');
    const opts = profileOptionsFromCli(values, false);
    if (values.type !== undefined) C.fail('No se puede cambiar --tipo al editar un perfil.');
    const profile = profiles.editProfile(name, opts);
    if (values.json || globalJson) {
      C.printJson(profile);
      return;
    }
    ui.success(`Perfil "${profile.name}" actualizado.`);
    return;
  }
  if (action === 'eliminar' || action === 'delete' || action === 'rm') {
    const { positional } = parseOptions(rest, {});
    const name = requirePositional(positional, 0, 'nombre de perfil');
    profiles.deleteProfile(name);
    ui.success(`Perfil "${name}" eliminado.`);
    return;
  }
  C.fail(`Acción de perfil desconocida: "${action}". Usá ./cli --help.`);
}

async function cmdEmulador(argv, globalJson) {
  const action = argv[0];
  if (!action || action === '-h' || action === '--help') {
    process.stdout.write(HELP);
    return;
  }
  const rest = argv.slice(1);
  if (action === 'iniciar' || action === 'start' || action === 'launch') {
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
    const url = C.urlFor(sessionMeta.bind, sessionMeta.port);
    if (values.json || globalJson) {
      C.printJson({ alreadyRunning: result.alreadyRunning, state, url });
      return;
    }
    if (result.alreadyRunning) {
      ui.info(`El perfil "${profileName}" ya estaba corriendo en la sesión "${sessionName}".`);
    } else {
      ui.success(`Emulador "${profileName}" (${state.type}) iniciado en la sesión "${sessionName}".`);
    }
    const entries = [
      ['URL', ui.url(url)],
      ['Display X', `:${sessionMeta.display}`],
    ];
    if (state.waylandDisplay) entries.push(['Socket Wayland', state.waylandDisplay]);
    if (state.cfgBackup) entries.push(['Backup config', state.cfgBackup]);
    if (state.log) entries.push(['Log', state.log]);
    if (state.systemType) entries.push(['Sistema del perfil', `${state.systemType} (informativo)`]);
    ui.keyValue(entries);
    const pids = Object.entries(state)
      .filter(([, value]) => value && typeof value === 'object' && value.pid)
      .map(([key, value]) => `${key}=${value.pid}`);
    if (pids.length) ui.info(`PIDs: ${pids.join('  ')}`);
    if (!result.alreadyRunning && state.log) {
      const tail = C.tailLines(state.log, 15);
      if (tail.length) {
        ui.section('Log de inicio');
        process.stdout.write(tail.join('\n') + '\n');
      }
    }
    ui.nextStep(`./cli emulador detener ${profileName}`);
    return;
  }
  if (action === 'detener' || action === 'stop') {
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
    if (result.wasRunning) ui.success(`Emulador "${profileName}" detenido.`);
    else ui.info(`El perfil "${profileName}" no estaba en ejecución (estado limpiado).`);
    if (values.restoreConfig && result.state && result.state.cfgBackup) {
      ui.info(`Configuración restaurada desde ${result.state.cfgBackup} (si fue posible).`);
    }
    return;
  }
  if (action === 'listar' || action === 'ls' || action === 'list' || action === 'estado' || action === 'status') {
    const { values } = parseOptions(rest, { json: { key: 'json', type: 'bool' } });
    const list = emulators.allEmulators();
    if (values.json || globalJson) {
      C.printJson(list);
      return;
    }
    if (list.length === 0) {
      ui.info('No hay emuladores registrados en ejecución o detenidos.');
      return;
    }
    const rows = list.map((e) => [
      ui.highlight(e.profile),
      e.type,
      e.session,
      ui.badge(e.running ? 'corriendo' : 'detenido'),
      e.waylandDisplay || '-',
      e.pids.map((p) => `${p.role}:${p.pid}`).join(', ') || '-',
    ]);
    ui.table(['PERFIL', 'TIPO', 'SESIÓN', 'ESTADO', 'WAYLAND', 'PIDS'], rows);
    return;
  }
  C.fail(`Acción de emulador desconocida: "${action}". Usá ./cli --help.`);
}

function formatBytes(bytes) {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes)) return '-';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
}

function grabacionDir(values) {
  if (values.dir) return path.resolve(values.dir);
  return recordings.resolveDir();
}

function grabacionFilters(values) {
  const filters = {};
  if (values.sessionId !== undefined) filters.sessionId = String(values.sessionId);
  if (values.date !== undefined) filters.date = String(values.date);
  if (values.hour !== undefined) filters.hour = String(values.hour);
  if (values.from !== undefined) filters.from = String(values.from);
  if (values.to !== undefined) filters.to = String(values.to);
  return filters;
}

function hasGrabacionFilters(filters) {
  return Object.keys(filters).length > 0;
}

function copyRecursive(source, destination) {
  const stat = fs.statSync(source);
  if (stat.isDirectory()) {
    fs.mkdirSync(destination, { recursive: true });
    for (const entry of fs.readdirSync(source)) {
      copyRecursive(path.join(source, entry), path.join(destination, entry));
    }
    return;
  }
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.copyFileSync(source, destination);
  try {
    fs.chmodSync(destination, stat.mode & 0o777);
  } catch {
    /* ignorar */
  }
}

async function cmdGrabacion(argv, globalJson) {
  const action = argv[0];
  if (!action || action === '-h' || action === '--help') {
    process.stdout.write(HELP);
    return;
  }
  const rest = argv.slice(1);
  try {
    if (action === 'listar' || action === 'ls' || action === 'list') {
      const { values, positional } = parseOptions(rest, GRABACION_SPEC);
      if (values.help) {
        process.stdout.write(HELP);
        return;
      }
      if (positional.length) C.fail(`Argumento inesperado: ${positional[0]}`);
      const dir = grabacionDir(values);
      const list = recordings.listRecordings(dir, grabacionFilters(values), { types: false });
      if (values.json || globalJson) {
        C.printJson(list);
        return;
      }
      if (list.length === 0) {
        ui.info(`No hay grabaciones en ${dir}.`);
        return;
      }
      ui.table(
        ['ARCHIVO', 'SESIÓN', 'FECHA', 'HORA', 'EVENTOS', 'TAMAÑO', 'MODIFICADO'],
        list.map((item) => [
          ui.highlight(item.file),
          String(item.sessionId),
          item.date,
          item.hour,
          item.error ? ui.badge('error') : String(item.events ?? '-'),
          formatBytes(item.size),
          item.modifiedAt || '-',
        ])
      );
      return;
    }

    if (action === 'consultar' || action === 'ver' || action === 'show' || action === 'cat') {
      const { values, positional } = parseOptions(rest, GRABACION_SPEC);
      if (values.help) {
        process.stdout.write(HELP);
        return;
      }
      if (positional.length > 1) C.fail(`Argumento inesperado: ${positional[1]}`);
      const dir = grabacionDir(values);
      let target = positional[0];
      if (!target) {
        const filters = grabacionFilters(values);
        if (!hasGrabacionFilters(filters)) {
          C.fail('Indicá un archivo de grabación o filtros (--sesion/--fecha/--hora/--desde/--hasta).');
        }
        const matches = recordings.listRecordings(dir, filters, { types: false });
        if (matches.length === 0) C.fail('No se encontraron grabaciones con esos filtros.');
        if (matches.length > 1) {
          C.fail(
            `Hay ${matches.length} grabaciones con esos filtros. Especificá <archivo> o refiná los filtros.`
          );
        }
        target = matches[0].file;
      }
      const rec = recordings.readRecording(dir, target);
      const data = rec.data;
      const events = Array.isArray(data.events) ? data.events : [];
      if (values.json || globalJson) {
        C.printJson(data);
        return;
      }
      const types = recordings.countTypes(events);
      const typeText = Object.entries(types)
        .map(([type, count]) => `${type}=${count}`)
        .join(', ');
      ui.keyValue([
        ['Archivo', ui.highlight(rec.relative)],
        ['Ruta', rec.full],
        ['Sesión', String(data.sessionId ?? '-')],
        ['Usuario', data.user || '-'],
        ['Fecha', data.date || '-'],
        ['Hora', data.hour || '-'],
        ['Eventos', String(events.length)],
        ['Tipos', typeText || '-'],
      ]);
      if (values.events) {
        ui.section('Eventos');
        for (const event of events) {
          process.stdout.write(JSON.stringify(event) + '\n');
        }
      }
      return;
    }

    if (action === 'copiar' || action === 'copy' || action === 'cp') {
      const { values, positional } = parseOptions(rest, GRABACION_SPEC);
      if (values.help) {
        process.stdout.write(HELP);
        return;
      }
      if (positional.length === 0) C.fail('Falta el destino de la copia.');
      if (positional.length > 2) C.fail(`Argumento inesperado: ${positional[2]}`);
      const dir = grabacionDir(values);
      const copied = [];
      if (positional.length === 2) {
        const resolved = recordings.resolveInside(dir, positional[0]);
        if (!fs.existsSync(resolved.full)) C.fail(`No existe la grabación ${positional[0]}.`);
        const destination = path.resolve(positional[1]);
        let target;
        if (resolved.full === resolved.base) C.fail('No se puede copiar el directorio raíz completo como origen.');
        let destIsDir = false;
        try {
          destIsDir = fs.statSync(destination).isDirectory();
        } catch {
          destIsDir = false;
        }
        if (destIsDir || positional[1].endsWith(path.sep)) {
          target = path.join(destination, path.basename(resolved.full));
        } else {
          target = destination;
        }
        copyRecursive(resolved.full, target);
        copied.push(target);
      } else {
        const filters = grabacionFilters(values);
        if (!hasGrabacionFilters(filters) && !values.all) {
          C.fail('Indicá <origen> <destino> o filtros (--sesion/--fecha/--hora) y el destino.');
        }
        if (values.all) {
          for (const key of Object.keys(filters)) delete filters[key];
        }
        const matches = recordings.listRecordings(dir, filters, { types: false });
        if (matches.length === 0) C.fail('No se encontraron grabaciones para copiar.');
        const destination = path.resolve(positional[0]);
        for (const item of matches) {
          const target = path.join(destination, item.file);
          copyRecursive(item.path, target);
          copied.push(target);
        }
      }
      if (values.json || globalJson) {
        C.printJson({ copied });
        return;
      }
      ui.success(
        copied.length === 1
          ? `Copia creada en ${copied[0]}.`
          : `${copied.length} archivos copiados.`
      );
      for (const file of copied) process.stdout.write(file + '\n');
      return;
    }

    if (
      action === 'descargar' ||
      action === 'exportar' ||
      action === 'bundle' ||
      action === 'zip'
    ) {
      const { values, positional } = parseOptions(rest, GRABACION_SPEC);
      if (values.help) {
        process.stdout.write(HELP);
        return;
      }
      let sessionArg;
      let destArg;
      if (values.sessionId !== undefined) {
        if (positional.length > 1) C.fail(`Argumento inesperado: ${positional[1]}`);
        sessionArg = values.sessionId;
        destArg = positional[0];
      } else {
        if (positional.length === 0) {
          C.fail('Falta la sesión a descargar: ./cli grabacion descargar <sesion> [destino]');
        }
        if (positional.length > 2) C.fail(`Argumento inesperado: ${positional[2]}`);
        sessionArg = positional[0];
        destArg = positional[1];
      }
      const dir = grabacionDir(values);
      const bundle = recordings.createSessionZip(dir, sessionArg);
      let destination;
      if (destArg) {
        destination = path.resolve(destArg);
        let isDir = false;
        try {
          isDir = fs.statSync(destination).isDirectory();
        } catch {
          isDir = false;
        }
        if (isDir || destArg.endsWith(path.sep)) {
          destination = path.join(destination, bundle.filename);
        }
      } else {
        destination = path.resolve(bundle.filename);
      }
      fs.mkdirSync(path.dirname(destination), { recursive: true });
      fs.writeFileSync(destination, bundle.buffer, { mode: 0o600 });
      if (values.json || globalJson) {
        C.printJson({
          sessionId: bundle.sessionId,
          file: destination,
          size: bundle.size,
          files: bundle.files,
        });
        return;
      }
      ui.success(`Sesión ${bundle.sessionId} exportada en ${destination}.`);
      ui.keyValue([
        ['Archivos', String(bundle.files.length)],
        ['Tamaño', formatBytes(bundle.size)],
      ]);
      return;
    }

    if (
      action === 'eliminar' ||
      action === 'borrar' ||
      action === 'delete' ||
      action === 'rm'
    ) {
      const { values, positional } = parseOptions(rest, GRABACION_SPEC);
      if (values.help) {
        process.stdout.write(HELP);
        return;
      }
      const dir = grabacionDir(values);
      const deleted = [];
      if (positional.length) {
        for (const target of positional) {
          const resolved = recordings.resolveInside(dir, target);
          if (resolved.full === resolved.base) {
            C.fail('Para eliminar todo usá --todo (el historial de IDs se conserva).');
          }
          if (!fs.existsSync(resolved.full)) C.fail(`No existe la grabación ${target}.`);
          fs.rmSync(resolved.full, { recursive: true, force: true });
          deleted.push(resolved.relative);
        }
      } else if (values.all) {
        let entries = [];
        try {
          entries = fs.readdirSync(dir, { withFileTypes: true });
        } catch (err) {
          if (err.code !== 'ENOENT') throw err;
        }
        for (const entry of entries) {
          if (!entry.isDirectory()) continue;
          if (!/^session-\d+$/.test(entry.name)) continue;
          fs.rmSync(path.join(dir, entry.name), { recursive: true, force: true });
          deleted.push(entry.name);
        }
      } else {
        const filters = grabacionFilters(values);
        if (!hasGrabacionFilters(filters)) {
          C.fail('Indicá un archivo, filtros (--sesion/--fecha/--hora) o --todo.');
        }
        const onlySession =
          filters.sessionId !== undefined &&
          filters.date === undefined &&
          filters.hour === undefined &&
          filters.from === undefined &&
          filters.to === undefined;
        if (onlySession) {
          const id = recordings.validateSessionId(filters.sessionId);
          const resolved = recordings.resolveInside(dir, `session-${id}`);
          if (!fs.existsSync(resolved.full)) {
            C.fail(`No existe la sesión de grabación ${id}.`);
          }
          fs.rmSync(resolved.full, { recursive: true, force: true });
          deleted.push(resolved.relative);
        } else {
          const matches = recordings.listRecordings(dir, filters, { types: false });
          if (matches.length === 0) C.fail('No se encontraron grabaciones con esos filtros.');
          for (const item of matches) {
            fs.rmSync(item.path, { force: true });
            deleted.push(item.file);
          }
        }
      }
      if (values.json || globalJson) {
        C.printJson({ deleted });
        return;
      }
      ui.success(
        deleted.length === 1
          ? `Grabación eliminada: ${deleted[0]}.`
          : `${deleted.length} grabaciones eliminadas.`
      );
      return;
    }

    C.fail(`Acción de grabación desconocida: "${action}". Usá ./cli --help.`);
  } catch (err) {
    if (err instanceof C.EmuError) throw err;
    C.fail(err && err.message ? err.message : String(err));
  }
}

function cmdAvd(argv, globalJson) {
  const action = argv[0];
  if (!action || action === '-h' || action === '--help') {
    process.stdout.write(HELP);
    return;
  }
  if (action === 'listar' || action === 'ls' || action === 'list') {
    const { values } = parseOptions(argv.slice(1), { json: { key: 'json', type: 'bool' } });
    const avds = profiles.listAvds();
    if (values.json || globalJson) {
      C.printJson(avds);
      return;
    }
    if (avds.length === 0) {
      ui.info('No se encontraron AVDs en el proyecto ni en ~/.android/avd.');
      return;
    }
    const hw = profiles.detectHardwareAcceleration();
    ui.info(
      `Aceleración por hardware: ${hw.available ? 'disponible' : 'NO disponible'} (${hw.detail})`
    );
    ui.info(`AVDs nuevos se guardan en: ${profiles.PROJECT_AVD_HOME} (gitignorado)`);
    ui.table(
      ['AVD', 'TARGET', 'ABI', 'ACELERACIÓN', 'EJECUTABLE AHORA', 'ORIGEN', 'RUTA'],
      avds.map((a) => [
        ui.highlight(a.name),
        a.target || '-',
        a.abi || '-',
        a.acceleration,
        ui.badge(a.runnableNow ? 'sí' : 'no') + (a.runnableNow ? '' : ui.style.gray(` (${a.note})`)),
        a.inProject ? 'proyecto' : 'legacy',
        a.path,
      ])
    );
    return;
  }
  if (action === 'crear' || action === 'create') {
    const { values, positional } = parseOptions(argv.slice(1), {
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
    if (values.json || globalJson) {
      C.printJson(info);
      return;
    }
    ui.success(`AVD "${info.name}" creado en ${info.path} (subdirectorio gitignorado del proyecto).`);
    ui.keyValue([
      ['ABI', info.abi || '-'],
      ['Aceleración', info.acceleration],
      ['Ejecutable ahora', info.runnableNow ? 'sí' : `no (${info.note})`],
      ['Ubicación', info.inProject ? 'proyecto (gitignorado)' : 'fuera del proyecto'],
    ]);
    ui.nextStep(`./cli perfil crear ${info.name} --tipo avd --avd-nombre ${info.name}`);
    return;
  }
  C.fail(`Acción de avd desconocida: "${action}". Usá ./cli --help.`);
}

function isInteractiveAlias(value) {
  return ['interactivo', 'interactive', 'menu', 'tui', 'consola'].includes(value);
}

async function run(argv) {
  const raw = [...argv];
  let noColor = false;
  let globalJson = false;
  const args = [];
  for (const arg of raw) {
    if (arg === '--no-color') {
      noColor = true;
      continue;
    }
    if (arg === '--json') {
      globalJson = true;
      continue;
    }
    args.push(arg);
  }
  ui.configure({ color: noColor ? false : process.env.NO_COLOR ? false : undefined });

  if (args.length === 0) {
    if (process.stdin.isTTY && process.stdout.isTTY) {
      await require('./tui').run();
    } else {
      process.stdout.write(HELP);
    }
    return;
  }

  const first = args[0];
  if (first === '-h' || first === '--help' || first === 'help' || first === 'ayuda') {
    process.stdout.write(HELP);
    return;
  }
  if (first === '--version' || first === '-v' || first === 'version') {
    process.stdout.write(`cli ${VERSION}\n`);
    return;
  }
  if (isInteractiveAlias(first)) {
    if (process.stdin.isTTY && process.stdout.isTTY) {
      await require('./tui').run();
    } else {
      C.fail('El modo interactivo requiere una terminal TTY. Usá ./cli --help para ver los subcomandos.');
    }
    return;
  }
  if (['sesion', 'sesión', 'sesiones', 'session', 'sessions'].includes(first)) {
    await cmdSesion(args.slice(1), globalJson);
    return;
  }
  if (['perfil', 'perfiles', 'profile', 'profiles'].includes(first)) {
    cmdPerfil(args.slice(1), globalJson);
    return;
  }
  if (['emulador', 'emuladores', 'emulator', 'emulators'].includes(first)) {
    await cmdEmulador(args.slice(1), globalJson);
    return;
  }
  if (['avd', 'avds'].includes(first)) {
    cmdAvd(args.slice(1), globalJson);
    return;
  }
  if (['grabacion', 'grabación', 'grabaciones', 'recording', 'recordings'].includes(first)) {
    await cmdGrabacion(args.slice(1), globalJson);
    return;
  }
  C.fail(`Comando desconocido: "${first}". Usá ./cli --help.`);
}

module.exports = {
  VERSION,
  HELP,
  run,
  cmdSesion,
  cmdPerfil,
  cmdEmulador,
  cmdAvd,
  cmdGrabacion,
};
