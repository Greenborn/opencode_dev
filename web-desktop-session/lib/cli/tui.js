'use strict';

const fs = require('node:fs');

const C = require('../emu/common');
const sessions = require('../emu/sessions');
const profiles = require('../emu/profiles');
const emulators = require('../emu/emulators');
const ui = require('./ui');
const T = require('./term');

function baseConfig() {
  try {
    return C.readJson(C.BASE_CONFIG, {}) || {};
  } catch {
    return {};
  }
}

function splitList(text) {
  return String(text || '')
    .split(/[,\n]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function checkGeometry(value) {
  if (!value) return null;
  try {
    sessions.validateGeometry(value);
    return null;
  } catch (err) {
    return err.message;
  }
}

function checkPort(value) {
  if (!value) return null;
  try {
    sessions.parsePositive(value, 'puerto', 1, 65535);
    return null;
  } catch (err) {
    return err.message;
  }
}

function checkDisplay(value) {
  if (!value) return null;
  try {
    sessions.parsePositive(value, 'display', 1, 999);
    return null;
  } catch (err) {
    return err.message;
  }
}

function checkDepth(value) {
  if (!value) return null;
  try {
    sessions.parsePositive(value, 'profundidad', 8, 32);
    return null;
  } catch (err) {
    return err.message;
  }
}

function checkNewSessionName(value) {
  try {
    C.assertName(value, 'nombre de sesión');
  } catch (err) {
    return err.message;
  }
  if (value === sessions.DEFAULT_SESSION) return 'Ese nombre está reservado para la sesión heredada.';
  if (fs.existsSync(sessions.sessionMetaPath(value))) return 'Ya existe una sesión con ese nombre.';
  return null;
}

function checkNewProfileName(value) {
  try {
    C.assertName(value, 'nombre de perfil');
  } catch (err) {
    return err.message;
  }
  if (fs.existsSync(profiles.profilePath(value))) return 'Ya existe un perfil con ese nombre.';
  return null;
}

async function pause(message = 'Presioná Enter para volver') {
  await T.pressEnter({ message });
}

async function guard(fn) {
  try {
    await fn();
  } catch (err) {
    if (err instanceof T.Abort) throw err;
    const message = err instanceof C.EmuError ? err.message : (err && err.message) || String(err);
    ui.error(message);
    await pause('Presioná Enter para volver al menú');
  }
}

async function showSessionsTable() {
  const list = await sessions.listSessions();
  const rows = list.map((item) => {
    if (item.error) return [item.name, ui.badge('error'), '-', '-', '-', item.error];
    const emu = item.emulators && item.emulators.length
      ? item.emulators.map((e) => `${e.profile}${e.running ? '' : ' (detenido)'}`).join(', ')
      : '-';
    return [
      ui.highlight(item.name),
      ui.badge(item.running ? 'activa' : 'detenida'),
      ui.url(item.url),
      `:${item.display}`,
      String(item.vncPort),
      emu,
    ];
  });
  ui.section('Sesiones virtuales');
  ui.table(['SESIÓN', 'ESTADO', 'URL', 'DISPLAY', 'VNC', 'EMULADOR'], rows);
}

function showProfilesTable() {
  const list = profiles.listProfiles();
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
  ui.section('Perfiles de emulador');
  ui.table(['PERFIL', 'TIPO', 'DETALLE', 'ESTADO'], rows);
}

function showEmulatorsTable() {
  const list = emulators.allEmulators();
  if (!list.length) {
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
}

function showAvdsTable() {
  const avds = profiles.listAvds();
  const hw = profiles.detectHardwareAcceleration();
  ui.info(
    `Aceleración por hardware: ${hw.available ? 'disponible' : 'NO disponible'} (${hw.detail})`
  );
  ui.info(`AVDs nuevos se guardan en: ${profiles.PROJECT_AVD_HOME} (gitignorado)`);
  if (!avds.length) {
    ui.info('No se encontraron AVDs en el proyecto ni en ~/.android/avd.');
    return;
  }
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
}

async function pickSession(title, options = {}) {
  const list = (await sessions.listSessions()).filter((item) => !item.error);
  const filtered = options.filter ? list.filter(options.filter) : list;
  if (!filtered.length) {
    ui.info(options.empty || 'No hay sesiones disponibles.');
    await pause();
    return null;
  }
  const value = await T.select({
    title,
    subtitle: options.subtitle,
    items: filtered.map((item) => ({
      value: item.name,
      label: item.name,
      hint: `${item.running ? '● activa' : '○ detenida'}   ${item.url}   display :${item.display}`,
    })),
  });
  return value === null ? null : value;
}

async function pickProfile(title, options = {}) {
  const list = profiles.listProfiles();
  const filtered = options.filter ? list.filter(options.filter) : list;
  if (!filtered.length) {
    ui.info(options.empty || 'No hay perfiles. Creá uno en "Perfiles de emulador".');
    await pause();
    return null;
  }
  const value = await T.select({
    title,
    items: filtered.map((profile) => ({
      value: profile.name,
      label: profile.name,
      hint: `${profile.type}${profile.running ? `   ● corriendo en ${profile.sessions.join(', ')}` : '   ○ detenido'}`,
    })),
  });
  return value === null ? null : value;
}

async function formCreateSession() {
  const name = await T.text({
    title: 'Nueva sesión virtual',
    label: 'Nombre de la sesión',
    hint: 'Letras, números, ".", "_" o "-". Ejemplo: escritorio1',
    validate: checkNewSessionName,
  });
  if (name === undefined) return;

  const base = baseConfig();
  const geometry = await T.text({
    title: `Nueva sesión · ${name}`,
    label: 'Geometry',
    default: base.geometry || '1600x900',
    hint: 'Formato ANCHOxALTO.',
    validate: checkGeometry,
  });
  if (geometry === undefined) return;

  const port = await T.text({
    title: `Nueva sesión · ${name}`,
    label: 'Puerto HTTP (vacío = automático)',
    allowEmpty: true,
    validate: checkPort,
  });
  if (port === undefined) return;

  const vncPort = await T.text({
    title: `Nueva sesión · ${name}`,
    label: 'Puerto VNC (vacío = automático)',
    allowEmpty: true,
    validate: checkPort,
  });
  if (vncPort === undefined) return;

  const display = await T.text({
    title: `Nueva sesión · ${name}`,
    label: 'Display X (vacío = automático)',
    allowEmpty: true,
    validate: checkDisplay,
  });
  if (display === undefined) return;

  const sessionName = await T.text({
    title: `Nueva sesión · ${name}`,
    label: 'Nombre visible',
    default: `Escritorio ${name}`,
    allowEmpty: true,
  });
  if (sessionName === undefined) return;

  const apps = await T.text({
    title: `Nueva sesión · ${name}`,
    label: 'Apps al iniciar (separadas por coma)',
    default: (base.startCommand || ['openbox', 'xterm']).join(', '),
    allowEmpty: true,
    hint: 'Ejemplo: openbox, xterm',
  });
  if (apps === undefined) return;

  const opts = { geometry };
  if (port) opts.port = port;
  if (vncPort) opts.vncPort = vncPort;
  if (display) opts.display = display;
  if (sessionName) opts.sessionName = sessionName;
  const commands = splitList(apps);
  if (commands.length) opts.startCommand = commands;

  const meta = await sessions.createSession(name, opts);
  ui.success(`Sesión "${meta.name}" creada.`);
  ui.keyValue([
    ['URL', ui.url(C.urlFor(meta.bind, meta.port))],
    ['Display', `:${meta.display}`],
    ['VNC', String(meta.vncPort)],
    ['Geometry', meta.geometry],
  ]);
  ui.info('Las credenciales se toman de config.json y no se muestran.');
  await pause();
}

async function formEditSession() {
  const name = await pickSession('¿Qué sesión editar?', {
    filter: (item) => item.name !== sessions.DEFAULT_SESSION,
    empty: 'No hay sesiones editables (la sesión "default" se edita en config.json).',
  });
  if (!name) return;
  if (sessions.sessionRunning(name)) {
    throw new C.EmuError(`La sesión "${name}" está activa. Detenela antes de editarla.`);
  }
  const current = sessions.loadSession(name);

  const geometry = await T.text({
    title: `Editar sesión · ${name}`,
    label: 'Geometry',
    default: current.geometry,
    validate: checkGeometry,
  });
  if (geometry === undefined) return;

  const port = await T.text({
    title: `Editar sesión · ${name}`,
    label: 'Puerto HTTP',
    default: String(current.port),
    validate: checkPort,
  });
  if (port === undefined) return;

  const vncPort = await T.text({
    title: `Editar sesión · ${name}`,
    label: 'Puerto VNC',
    default: String(current.vncPort),
    validate: checkPort,
  });
  if (vncPort === undefined) return;

  const display = await T.text({
    title: `Editar sesión · ${name}`,
    label: 'Display X',
    default: String(current.display),
    validate: checkDisplay,
  });
  if (display === undefined) return;

  const depth = await T.text({
    title: `Editar sesión · ${name}`,
    label: 'Profundidad de color',
    default: String(current.depth),
    validate: checkDepth,
  });
  if (depth === undefined) return;

  const sessionName = await T.text({
    title: `Editar sesión · ${name}`,
    label: 'Nombre visible',
    default: current.sessionName || `Escritorio ${name}`,
    allowEmpty: true,
  });
  if (sessionName === undefined) return;

  const apps = await T.text({
    title: `Editar sesión · ${name}`,
    label: 'Apps al iniciar (separadas por coma)',
    default: (current.startCommand || []).join(', '),
    allowEmpty: true,
  });
  if (apps === undefined) return;

  const opts = {
    geometry,
    port,
    vncPort,
    display,
    depth,
    sessionName,
    startCommand: splitList(apps),
  };
  const meta = await sessions.editSession(name, opts);
  ui.success(`Sesión "${meta.name}" actualizada.`);
  ui.keyValue([
    ['URL', ui.url(C.urlFor(meta.bind, meta.port))],
    ['Display', `:${meta.display}`],
    ['VNC', String(meta.vncPort)],
  ]);
  await pause();
}

async function formCreateProfile() {
  const name = await T.text({
    title: 'Nuevo perfil de emulador',
    label: 'Nombre del perfil',
    hint: 'Letras, números, ".", "_" o "-".',
    validate: checkNewProfileName,
  });
  if (name === undefined) return;

  const type = await T.select({
    title: `Nuevo perfil · ${name}`,
    subtitle: 'Elegí el tipo de emulador',
    items: [
      { value: 'waydroid', label: 'Waydroid', hint: 'Android en contenedor (recomendado)' },
      { value: 'avd', label: 'AVD', hint: 'Android Emulator del SDK' },
    ],
  });
  if (type === null) return;

  const opts = { type };
  if (type === 'waydroid') {
    const systemType = await T.select({
      title: `Nuevo perfil · ${name}`,
      subtitle: 'Imagen del sistema (informativo; cambiarla requiere waydroid init)',
      items: [
        { value: 'GAPPS', label: 'GAPPS', hint: 'con Google Play' },
        { value: 'FOSS', label: 'FOSS', hint: 'solo software libre' },
        { value: 'VANILLA', label: 'VANILLA', hint: 'sin extras' },
      ],
    });
    if (systemType === null) return;
    opts.systemType = systemType;

    const geometry = await T.text({
      title: `Nuevo perfil · ${name}`,
      label: 'Geometry',
      default: '1280x720',
      validate: checkGeometry,
    });
    if (geometry === undefined) return;
    opts.geometry = geometry;

    const mountOverlays = await T.confirm({
      title: `Nuevo perfil · ${name}`,
      subtitle: '¿Montar overlays de Waydroid?',
      default: true,
    });
    if (mountOverlays === undefined) return;
    opts.mountOverlays = mountOverlays;

    const autoAdb = await T.confirm({
      title: `Nuevo perfil · ${name}`,
      subtitle: '¿Habilitar auto ADB?',
      default: false,
    });
    if (autoAdb === undefined) return;
    opts.autoAdb = autoAdb;

    const suspendAction = await T.text({
      title: `Nuevo perfil · ${name}`,
      label: 'Suspend action',
      default: 'freeze',
      allowEmpty: true,
    });
    if (suspendAction === undefined) return;
    if (suspendAction) opts.suspendAction = suspendAction;

    const properties = await T.text({
      title: `Nuevo perfil · ${name}`,
      label: 'Propiedades Android (clave=valor, separadas por coma)',
      allowEmpty: true,
      hint: 'Opcional. Ejemplo: persist.waydroid.width=1280',
    });
    if (properties === undefined) return;
    if (properties) opts.properties = splitList(properties);

    const westonArgs = await T.text({
      title: `Nuevo perfil · ${name}`,
      label: 'Argumentos extra para weston (separados por coma)',
      allowEmpty: true,
    });
    if (westonArgs === undefined) return;
    if (westonArgs) opts.westonArgs = splitList(westonArgs);
  } else {
    const hw = profiles.detectHardwareAcceleration();
    const allAvds = profiles.listAvds();
    const compatible = allAvds.filter((avd) => avd.compatible);
    const compatibleImages = profiles
      .listSystemImages()
      .filter((image) => image.compatible);
    if (!compatible.length && !compatibleImages.length) {
      const incompatibleList = allAvds.length
        ? ` AVDs detectados no ejecutables: ${allAvds
            .map((avd) => `${avd.name} (${avd.abi || '?'}: ${avd.note})`)
            .join('; ')}.`
        : ' No se detectaron AVDs en ~/.android/avd ni en el proyecto.';
      ui.warn(
        `No hay AVDs ejecutables en este host (${process.arch}) ` +
          `con la aceleración disponible.${incompatibleList}`
      );
      ui.info(
        hw.available
          ? 'Aceleración por hardware disponible.'
          : `Aceleración por hardware NO disponible: ${hw.detail}. Los AVD compatibles pueden ejecutarse con aceleración por software (-accel off, lento).`
      );
      await pause();
      return;
    }
    const subtitle = hw.available
      ? `Hardware: disponible (${hw.detail}). AVDs nuevos se crean en .emuladores/avd (gitignorado, en el proyecto).`
      : `Hardware: NO disponible (${hw.detail}). Solo AVDs compatibles (software -accel off, lento). AVDs nuevos en .emuladores/avd (gitignorado).`;
    const items = [
      ...(compatibleImages.length
        ? [
            {
              value: '__nuevo__',
              label: 'Crear AVD nuevo (en el proyecto)…',
              hint: 'se guarda en .emuladores/avd (gitignorado, sin escrituras al SSD)',
            },
          ]
        : []),
      ...compatible.map((avd) => ({
        value: avd.name,
        label: avd.name,
        hint:
          `${avd.abi || '-'} · ` +
          (avd.hardwareAccel
            ? 'hardware (KVM) o software (-accel off)'
            : 'software (-accel off, lento)') +
          (avd.inProject ? ' · proyecto' : ' · legacy ~/.android/avd'),
      })),
      { value: '__manual__', label: 'Escribir otro nombre…' },
    ];
    const choice = await T.select({
      title: `Nuevo perfil · ${name}`,
      subtitle,
      items,
    });
    if (choice === null) return;
    let avdName;
    if (choice === '__nuevo__') {
      const newName = await T.text({
        title: `Nuevo AVD · ${name}`,
        label: 'Nombre del AVD nuevo',
        default: name,
        hint: 'Se creará dentro de .emuladores/avd (subdirectorio gitignorado del proyecto).',
        validate: (value) => {
          try {
            C.assertAvdName(value);
            if (profiles.listAvds().some((avd) => avd.name === value)) {
              return 'Ya existe un AVD con ese nombre.';
            }
            return null;
          } catch (err) {
            return err.message;
          }
        },
      });
      if (newName === undefined) return;
      const imageChoice = await T.select({
        title: `Nuevo AVD · ${newName}`,
        subtitle: `Aceleración por hardware: ${hw.available ? 'disponible' : `NO disponible (${hw.detail})`}`,
        items: compatibleImages.map((image) => ({
          value: image.packageId,
          label: image.packageId,
          hint: `${image.abi} · ${image.acceleration}`,
        })),
      });
      if (imageChoice === null) return;
      ui.info(`Creando AVD "${newName}" en ${profiles.PROJECT_AVD_HOME}… puede tardar.`);
      const created = profiles.createAvd(newName, { image: imageChoice });
      avdName = created.name;
      ui.success(`AVD "${created.name}" creado en ${created.path}`);
    } else if (choice === '__manual__') {
      avdName = await T.text({
        title: `Nuevo perfil · ${name}`,
        label: 'Nombre del AVD',
        default: name,
        hint: `Solo AVD ejecutables: ${compatible.map((a) => a.name).join(', ') || '(ninguno)'}`,
        validate: (value) => {
          try {
            C.assertAvdName(value);
            profiles.validateAvdSelection(value, 'auto');
            return null;
          } catch (err) {
            return err.message;
          }
        },
      });
    } else {
      avdName = choice;
    }
    if (avdName === undefined) return;
    opts.avdName = avdName;

    if (hw.available) {
      const useHw = await T.confirm({
        title: `Nuevo perfil · ${name}`,
        subtitle: '¿Habilitar aceleración por hardware (KVM)? Si no, se usará software (-accel off, lento).',
        default: true,
      });
      if (useHw === undefined) return;
      opts.acceleration = useHw ? 'hardware' : 'software';
    } else {
      opts.acceleration = 'software';
    }

    const geometry = await T.text({
      title: `Nuevo perfil · ${name}`,
      label: 'Geometry (opcional)',
      allowEmpty: true,
      validate: checkGeometry,
    });
    if (geometry === undefined) return;
    if (geometry) opts.geometry = geometry;
  }

  const profile = profiles.createProfile(name, opts);
  ui.success(`Perfil "${profile.name}" (${profile.type}) creado.`);
  await pause();
}

async function formEditProfile() {
  const name = await pickProfile('¿Qué perfil editar?');
  if (!name) return;
  const current = profiles.loadProfile(name);
  if (current.running) {
    throw new C.EmuError(`El perfil "${name}" está en ejecución. Detenelo antes de editarlo.`);
  }

  const opts = {};
  if (current.type === 'waydroid') {
    const systemTypes = ['VANILLA', 'FOSS', 'GAPPS'];
    const index = Math.max(0, systemTypes.indexOf(String(current.systemType || 'GAPPS').toUpperCase()));
    const systemType = await T.select({
      title: `Editar perfil · ${name}`,
      subtitle: 'Imagen del sistema',
      items: systemTypes.map((value) => ({ value, label: value })),
      initialIndex: index,
    });
    if (systemType === null) return;
    opts.systemType = systemType;

    const geometry = await T.text({
      title: `Editar perfil · ${name}`,
      label: 'Geometry',
      default: current.geometry || '1280x720',
      validate: checkGeometry,
    });
    if (geometry === undefined) return;
    opts.geometry = geometry;

    const mountOverlays = await T.confirm({
      title: `Editar perfil · ${name}`,
      subtitle: '¿Montar overlays de Waydroid?',
      default: Boolean(current.mountOverlays),
    });
    if (mountOverlays === undefined) return;
    opts.mountOverlays = mountOverlays;

    const autoAdb = await T.confirm({
      title: `Editar perfil · ${name}`,
      subtitle: '¿Habilitar auto ADB?',
      default: Boolean(current.autoAdb),
    });
    if (autoAdb === undefined) return;
    opts.autoAdb = autoAdb;

    const suspendAction = await T.text({
      title: `Editar perfil · ${name}`,
      label: 'Suspend action',
      default: current.suspendAction || 'freeze',
      allowEmpty: true,
    });
    if (suspendAction === undefined) return;
    if (suspendAction) opts.suspendAction = suspendAction;

    const applyConfig = await T.confirm({
      title: `Editar perfil · ${name}`,
      subtitle: '¿Aplicar el perfil a waydroid.cfg al lanzar?',
      default: current.applyConfig !== false,
    });
    if (applyConfig === undefined) return;
    opts.applyConfig = applyConfig;

    const westonArgs = await T.text({
      title: `Editar perfil · ${name}`,
      label: 'Argumentos extra para weston (separados por coma)',
      default: (current.westonArgs || []).join(', '),
      allowEmpty: true,
    });
    if (westonArgs === undefined) return;
    opts.westonArgs = splitList(westonArgs);

    const properties = await T.text({
      title: `Editar perfil · ${name}`,
      label: 'Agregar propiedades (clave=valor, separadas por coma)',
      allowEmpty: true,
      hint: 'Opcional. Las propiedades existentes se conservan.',
    });
    if (properties === undefined) return;
    if (properties) opts.properties = splitList(properties);
  } else {
    const hw = profiles.detectHardwareAcceleration();
    const avdName = await T.text({
      title: `Editar perfil · ${name}`,
      label: 'Nombre del AVD',
      default: current.avdName || name,
      validate: (value) => {
        try {
          C.assertAvdName(value);
          profiles.validateAvdSelection(value, 'auto');
          return null;
        } catch (err) {
          return err.message;
        }
      },
    });
    if (avdName === undefined) return;
    opts.avdName = avdName;

    const useHw = await T.confirm({
      title: `Editar perfil · ${name}`,
      subtitle: hw.available
        ? `¿Aceleración por hardware (KVM)? No = software (-accel off, lento). Estado actual: ${current.acceleration || 'auto'}`
        : `Hardware NO disponible (${hw.detail}). Se usará aceleración por software (-accel off, lento).`,
      default: hw.available && current.acceleration !== 'software',
    });
    if (useHw === undefined) return;
    opts.acceleration = hw.available && useHw ? 'hardware' : 'software';

    const geometry = await T.text({
      title: `Editar perfil · ${name}`,
      label: 'Geometry (opcional)',
      default: current.geometry || '',
      allowEmpty: true,
      validate: checkGeometry,
    });
    if (geometry === undefined) return;
    if (geometry) opts.geometry = geometry;
  }

  const profile = profiles.editProfile(name, opts);
  ui.success(`Perfil "${profile.name}" actualizado.`);
  await pause();
}

async function menuSessions() {
  for (;;) {
    const action = await T.select({
      title: 'Sesiones virtuales',
      subtitle: 'Escritorios Xvfb accesibles por noVNC',
      items: [
        { value: 'list', label: 'Listar sesiones', hint: 'estado, URL, display y VNC' },
        { value: 'create', label: 'Crear sesión', hint: 'display y puertos propios' },
        { value: 'start', label: 'Iniciar sesión' },
        { value: 'stop', label: 'Detener sesión' },
        { value: 'restart', label: 'Reiniciar sesión' },
        { value: 'status', label: 'Ver estado', hint: 'procesos y emuladores' },
        { value: 'logs', label: 'Ver logs', hint: 'server, apps, xvfb, x11vnc…' },
        { value: 'edit', label: 'Editar sesión' },
        { value: 'delete', label: 'Eliminar sesión', hint: 'pide confirmación' },
        { value: 'back', label: '← Volver', hint: 'Esc' },
      ],
    });
    if (action === 'back' || action === null) return;

    await guard(async () => {
      if (action === 'list') {
        await showSessionsTable();
        await pause();
        return;
      }
      if (action === 'create') {
        await formCreateSession();
        return;
      }
      if (action === 'edit') {
        await formEditSession();
        return;
      }
      if (action === 'start' || action === 'restart') {
        const name = await pickSession(action === 'start' ? '¿Qué sesión iniciar?' : '¿Qué sesión reiniciar?');
        if (!name) return;
        const result = action === 'start'
          ? await sessions.startSession(name)
          : await sessions.restartSession(name, { verbose: true });
        const status = result.status;
        if (result.alreadyRunning) ui.info(`La sesión "${name}" ya estaba activa.`);
        else ui.success(`Sesión "${name}" ${action === 'start' ? 'activa' : 'reiniciada'}.`);
        ui.keyValue([
          ['URL', ui.url(status.url)],
          ['Display', `:${status.display}`],
          ['VNC', `${status.vncHost || '127.0.0.1'}:${status.vncPort}`],
          ['Usuarios', (status.users || []).join(', ') || 'ver config.json'],
        ]);
        await pause();
        return;
      }
      if (action === 'stop') {
        const name = await pickSession('¿Qué sesión detener?', {
          filter: (item) => item.running,
          empty: 'No hay sesiones activas.',
        });
        if (!name) return;
        const result = await sessions.stopSession(name, { verbose: true });
        if (result.wasRunning) ui.success(`Sesión "${name}" detenida.`);
        else ui.info(`La sesión "${name}" no estaba activa.`);
        await pause();
        return;
      }
      if (action === 'status') {
        const name = await pickSession('¿Qué sesión consultar?');
        if (!name) return;
        const status = await sessions.sessionStatus(name);
        ui.section(`Sesión ${status.name}${status.legacy ? ' (default/heredada)' : ''}`);
        ui.keyValue([
          ['Estado', ui.badge(status.running ? 'activa' : 'detenida')],
          ['URL', ui.url(status.url)],
          ['Display', `:${status.display}`],
          ['VNC', `${status.vncHost}:${status.vncPort}`],
          ['Geometry', `${status.geometry} @ ${status.depth} bits`],
          ['Usuarios', (status.users || []).join(', ') || '(ver config)'],
        ]);
        if (status.pids.length) {
          ui.section('Procesos');
          ui.table(['SERVICIO', 'PID'], status.pids.map((p) => [p.label, String(p.pid)]));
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
        await pause();
        return;
      }
      if (action === 'logs') {
        const name = await pickSession('¿Logs de qué sesión?');
        if (!name) return;
        const services = [
          { value: 'server', label: 'server', hint: 'servidor web noVNC/proxy' },
          { value: 'launcher', label: 'launcher', hint: 'salida de start-session.sh' },
          { value: 'apps', label: 'apps', hint: 'aplicaciones del escritorio' },
          { value: 'xvfb', label: 'xvfb', hint: 'servidor X virtual' },
          { value: 'x11vnc', label: 'x11vnc', hint: 'servidor VNC' },
        ];
        const status = await sessions.sessionStatus(name);
        for (const emu of status.emulators) {
          services.push({ value: `emulador-${emu.profile}`, label: `emulador-${emu.profile}`, hint: emu.type });
        }
        const service = await T.select({
          title: `Logs de ${name}`,
          subtitle: 'Elegí el servicio (vista en vivo)',
          items: services,
        });
        if (service === null) return;
        const file = sessions.logFilePath(name, service);
        await T.logView({
          title: `Log ${service} · ${name}`,
          subtitle: 'Actualización en vivo · Esc/q para volver sin detener nada',
          file,
        });
        return;
      }
      if (action === 'delete') {
        const name = await pickSession('¿Qué sesión eliminar?', {
          filter: (item) => item.name !== sessions.DEFAULT_SESSION,
          empty: 'No hay sesiones eliminables (la sesión "default" no se elimina).',
        });
        if (!name) return;
        const ok = await T.confirm({
          title: 'Eliminar sesión',
          subtitle: `¿Eliminar definitivamente la sesión "${name}"?`,
          default: false,
        });
        if (ok === undefined) return;
        if (!ok) {
          ui.info('Cancelado.');
          await pause();
          return;
        }
        const meta = await sessions.deleteSession(name);
        ui.success(`Sesión "${name}" eliminada (display :${meta.display || '?'}, puerto ${meta.port || '?'}).`);
        await pause();
        return;
      }
    });
  }
}

async function menuProfiles() {
  for (;;) {
    const action = await T.select({
      title: 'Perfiles de emulador',
      subtitle: 'Waydroid y AVD',
      items: [
        { value: 'list', label: 'Listar perfiles' },
        { value: 'show', label: 'Mostrar perfil', hint: 'detalle JSON' },
        { value: 'create', label: 'Crear perfil' },
        { value: 'edit', label: 'Editar perfil' },
        { value: 'delete', label: 'Eliminar perfil', hint: 'pide confirmación' },
        { value: 'back', label: '← Volver', hint: 'Esc' },
      ],
    });
    if (action === 'back' || action === null) return;

    await guard(async () => {
      if (action === 'list') {
        showProfilesTable();
        await pause();
        return;
      }
      if (action === 'show') {
        const name = await pickProfile('¿Qué perfil mostrar?');
        if (!name) return;
        const profile = profiles.loadProfile(name);
        ui.section(`Perfil ${profile.name}`);
        ui.keyValue([
          ['Tipo', profile.type],
          ['Sistema', profile.systemType || '-'],
          ['Geometry', profile.geometry || '-'],
          ['AVD', profile.avdName || '-'],
          ['Aceleración', profile.type === 'avd' ? profile.acceleration || 'auto' : '-'],
        ]);
        process.stdout.write(JSON.stringify(profile, null, 2) + '\n');
        await pause();
        return;
      }
      if (action === 'create') {
        await formCreateProfile();
        return;
      }
      if (action === 'edit') {
        await formEditProfile();
        return;
      }
      if (action === 'delete') {
        const name = await pickProfile('¿Qué perfil eliminar?');
        if (!name) return;
        const ok = await T.confirm({
          title: 'Eliminar perfil',
          subtitle: `¿Eliminar definitivamente el perfil "${name}"?`,
          default: false,
        });
        if (ok === undefined) return;
        if (!ok) {
          ui.info('Cancelado.');
          await pause();
          return;
        }
        profiles.deleteProfile(name);
        ui.success(`Perfil "${name}" eliminado.`);
        await pause();
        return;
      }
    });
  }
}

async function menuLaunch() {
  await guard(async () => {
    const profileName = await pickProfile('¿Qué emulador lanzar?');
    if (!profileName) return;
    const profile = profiles.loadProfile(profileName);

    const sessionName = await pickSession('¿En qué sesión virtual lanzarlo?');
    if (!sessionName) return;
    const sessionItem = (await sessions.listSessions()).find((item) => item.name === sessionName);
    const isRunning = Boolean(sessionItem && sessionItem.running);

    let startSession = false;
    if (!isRunning) {
      const ok = await T.confirm({
        title: 'Lanzar emulador',
        subtitle: `La sesión "${sessionName}" está detenida. ¿Iniciarla ahora?`,
        default: true,
      });
      if (ok === undefined) return;
      if (!ok) {
        ui.info('Cancelado.');
        await pause();
        return;
      }
      startSession = true;
    }

    let noApply = false;
    if (profile.type === 'waydroid') {
      const apply = await T.confirm({
        title: 'Lanzar emulador',
        subtitle: '¿Aplicar la configuración del perfil a waydroid.cfg?',
        default: true,
      });
      if (apply === undefined) return;
      noApply = !apply;
      ui.warn('Waydroid puede pedir la contraseña de sudo para preparar el contenedor.');
    }

    ui.info(`Lanzando "${profileName}" en la sesión "${sessionName}"…`);
    const result = await emulators.launchEmulator(profileName, sessionName, { startSession, noApply });
    const sessionMeta = sessions.loadSession(sessionName);
    const state = result.state;
    if (result.alreadyRunning) {
      ui.info(`El perfil "${profileName}" ya estaba corriendo en la sesión "${sessionName}".`);
    } else {
      ui.success(`Emulador "${profileName}" (${state.type}) iniciado en la sesión "${sessionName}".`);
    }
    ui.keyValue([
      ['URL', ui.url(C.urlFor(sessionMeta.bind, sessionMeta.port))],
      ['Abrir en el navegador', ui.url(C.urlFor(sessionMeta.bind, sessionMeta.port))],
      ['Display X', `:${sessionMeta.display}`],
      state.waylandDisplay ? ['Socket Wayland', state.waylandDisplay] : null,
      state.log ? ['Log', state.log] : null,
    ].filter(Boolean));
    if (state.log) {
      await T.logView({
        title: `Log de inicio · ${profileName}`,
        subtitle: 'Salida del emulador en vivo · Esc/q para volver sin detener nada',
        file: state.log,
      });
    } else {
      await pause();
    }
  });
}

async function menuStopEmulator() {
  await guard(async () => {
    const running = emulators.allEmulators().filter((e) => e.running);
    if (!running.length) {
      ui.info('No hay emuladores en ejecución.');
      await pause();
      return;
    }
    const chosen = await T.select({
      title: '¿Qué emulador detener?',
      items: running.map((e) => ({
        value: e.profile,
        label: e.profile,
        hint: `${e.type}   sesión ${e.session}`,
      })),
    });
    if (chosen === null) return;
    const emu = running.find((e) => e.profile === chosen);
    let restoreConfig = false;
    if (emu && emu.type === 'waydroid') {
      const ok = await T.confirm({
        title: 'Detener emulador',
        subtitle: '¿Restaurar waydroid.cfg desde el backup?',
        default: false,
      });
      if (ok === undefined) return;
      restoreConfig = ok;
    }
    const result = await emulators.stopEmulator(chosen, { quiet: true, restoreConfig });
    if (result.wasRunning) ui.success(`Emulador "${chosen}" detenido.`);
    else ui.info(`El perfil "${chosen}" no estaba en ejecución (estado limpiado).`);
    await pause();
  });
}

async function showHelp() {
  const { HELP } = require('./commands');
  T.clear();
  process.stdout.write(HELP);
  await pause();
}

function summaryHeader() {
  let activeSessions = 0;
  let totalSessions = 0;
  let activeEmus = 0;
  try {
    const list = sessions.listSessionNames();
    totalSessions = list.length;
    for (const name of list) {
      try {
        if (sessions.sessionRunning(name)) activeSessions += 1;
      } catch {
        /* ignorar */
      }
    }
  } catch {
    /* ignorar */
  }
  try {
    activeEmus = emulators.allEmulators().filter((e) => e.running).length;
  } catch {
    /* ignorar */
  }
  return [
    ui.style.dim('  Sesiones activas: ') +
      ui.style.bold(String(activeSessions)) +
      ui.style.dim('/' + totalSessions) +
      ui.style.dim('    Emuladores activos: ') +
      ui.style.bold(String(activeEmus)),
  ];
}

async function activeCounts() {
  let activeSessions = 0;
  let activeEmus = 0;
  try {
    const list = await sessions.listSessions();
    activeSessions = list.filter((item) => item.running).length;
  } catch {
    /* ignorar */
  }
  try {
    activeEmus = emulators.allEmulators().filter((e) => e.running).length;
  } catch {
    /* ignorar */
  }
  return { activeSessions, activeEmus };
}

async function askExitAction() {
  const { activeSessions, activeEmus } = await activeCounts();
  const subtitle =
    activeSessions || activeEmus
      ? `Hay ${activeSessions} sesión(es) y ${activeEmus} emulador(es) activos.`
      : 'No hay sesiones ni emuladores activos.';
  const choice = await T.select({
    title: 'Salir del CLI',
    subtitle,
    items: [
      {
        value: 'leave',
        label: 'Salir dejando todo activo',
        hint: 'las sesiones siguen accesibles en el navegador',
      },
      {
        value: 'close-all',
        label: 'Cerrar todo y salir',
        hint: 'detiene emuladores y todas las sesiones activas',
      },
      { value: 'cancel', label: 'Cancelar', hint: 'volver al menú' },
    ],
  });
  if (choice === null) return 'cancel';
  return choice;
}

async function stopAllActive() {
  const result = { emulators: [], sessions: [], errors: [] };
  for (const emu of emulators.allEmulators().filter((e) => e.running)) {
    try {
      await emulators.stopEmulator(emu.profile, { quiet: true, restoreConfig: false });
      result.emulators.push(emu.profile);
    } catch (err) {
      result.errors.push(`emulador ${emu.profile}: ${(err && err.message) || err}`);
    }
  }
  const list = await sessions.listSessions();
  for (const item of list) {
    if (item.error || !item.running) continue;
    try {
      await sessions.stopSession(item.name, { verbose: false });
      result.sessions.push(item.name);
    } catch (err) {
      result.errors.push(`sesión ${item.name}: ${(err && err.message) || err}`);
    }
  }
  return result;
}

async function run() {
  if (!T.supportsRaw()) {
    const { runInteractive } = require('../emu/interactive');
    await runInteractive();
    return;
  }
  C.ensureDirs();
  T.start();
  let exitMode = 'leave';
  try {
    for (;;) {
      const choice = await T.select({
        title: 'Escritorio virtual y emuladores',
        subtitle: 'Sesiones Xvfb + noVNC y Android (Waydroid / AVD)',
        header: summaryHeader(),
        items: [
          { value: 'sessions', label: 'Sesiones virtuales', hint: 'crear, iniciar, detener, logs' },
          { value: 'profiles', label: 'Perfiles de emulador', hint: 'Waydroid y AVD' },
          { value: 'launch', label: 'Lanzar emulador', hint: 'elegir perfil y sesión' },
          { value: 'stop', label: 'Detener emulador' },
          { value: 'emulators', label: 'Emuladores activos', hint: 'estado y PIDs' },
          { value: 'avds', label: 'AVDs del SDK' },
          { value: 'help', label: 'Ayuda' },
          { value: 'exit', label: 'Salir', hint: 'q / Esc' },
        ],
      });
      if (choice === null || choice === 'exit') {
        const action = await askExitAction();
        if (action === 'cancel') continue;
        exitMode = action;
        break;
      }
      await guard(async () => {
        if (choice === 'sessions') await menuSessions();
        else if (choice === 'profiles') await menuProfiles();
        else if (choice === 'launch') await menuLaunch();
        else if (choice === 'stop') await menuStopEmulator();
        else if (choice === 'emulators') {
          showEmulatorsTable();
          await pause();
        } else if (choice === 'avds') {
          showAvdsTable();
          await pause();
        } else if (choice === 'help') {
          await showHelp();
        }
      });
    }
  } catch (err) {
    if (!(err instanceof T.Abort)) throw err;
    try {
      exitMode = await askExitAction();
    } catch {
      exitMode = 'leave';
    }
    if (exitMode === 'cancel') exitMode = 'leave';
  } finally {
    T.stop();
  }
  if (exitMode === 'close-all') {
    const result = await stopAllActive();
    if (result.emulators.length || result.sessions.length) {
      ui.success(
        `Todo cerrado: ${result.emulators.length} emulador(es) y ${result.sessions.length} sesión(es) detenidos.`
      );
    } else {
      ui.info('No había sesiones ni emuladores activos para cerrar.');
    }
    for (const error of result.errors) ui.error(error);
  }
}

module.exports = { run };
