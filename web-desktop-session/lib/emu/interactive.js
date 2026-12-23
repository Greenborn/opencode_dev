'use strict';

const readline = require('node:readline');

const C = require('./common');
const sessions = require('./sessions');
const profiles = require('./profiles');
const emulators = require('./emulators');

function out(text = '') {
  process.stdout.write(text + '\n');
}

function printTable(headers, rows) {
  if (!rows.length) {
    out('(sin resultados)');
    return;
  }
  const widths = headers.map((header, i) =>
    Math.max(header.length, ...rows.map((row) => String(row[i] ?? '').length))
  );
  const line = (cells) =>
    cells.map((cell, i) => String(cell ?? '').padEnd(widths[i])).join('  ').replace(/\s+$/, '');
  out(line(headers));
  out(line(widths.map((width) => '-'.repeat(width))));
  for (const row of rows) out(line(row));
}

function parseBoolInput(raw, fallback) {
  const text = String(raw || '').trim().toLowerCase();
  if (text === '') return fallback;
  if (['s', 'si', 'sí', 'y', 'yes', '1', 'true', 'on'].includes(text)) return true;
  if (['n', 'no', '0', 'false', 'off'].includes(text)) return false;
  throw new C.EmuError('Respondé s o n.');
}

function sessionEmulatorsText(item) {
  if (!item.emulators || item.emulators.length === 0) return '-';
  return item.emulators
    .map((e) => `${e.profile}${e.running ? '' : '(detenido)'}`)
    .join(',');
}

async function runInteractive() {
  C.ensureDirs();
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    terminal: Boolean(process.stdin.isTTY),
  });
  let closed = false;
  let pendingReject = null;
  rl.on('close', () => {
    closed = true;
    if (pendingReject) {
      const reject = pendingReject;
      pendingReject = null;
      reject(new C.EmuError('Entrada cerrada.'));
    }
  });
  rl.on('SIGINT', () => {
    out('\nSaliendo.');
    rl.close();
    process.exitCode = 0;
  });

  const ask = (label) => {
    if (closed) return Promise.reject(new C.EmuError('Entrada cerrada.'));
    return new Promise((resolve, reject) => {
      pendingReject = reject;
      rl.question(label, (answer) => {
        pendingReject = null;
        resolve(answer === undefined || answer === null ? '' : String(answer));
      });
    });
  };

  const askRequired = async (label, def) => {
    while (true) {
      const raw = (await ask(def ? `${label} [${def}]: ` : `${label}: `)).trim();
      if (raw) return raw;
      if (def !== undefined && def !== null && String(def) !== '') return String(def);
      out('Este valor es obligatorio.');
    }
  };

  const askOptional = async (label, def) => {
    const raw = (await ask(def !== undefined && def !== null && String(def) !== '' ? `${label} [${def}]: ` : `${label}: `)).trim();
    return raw === '' ? undefined : raw;
  };

  const confirm = async (label, def = false) => {
    const raw = await ask(`${label} [${def ? 'S/n' : 's/N'}]: `);
    return parseBoolInput(raw, def);
  };

  const pause = async () => {
    await ask('\nPresioná Enter para continuar...');
  };

  const chooseItem = async (items, labelFn, title) => {
    if (!items.length) {
      out('No hay elementos disponibles.');
      return null;
    }
    out(`\n${title}`);
    items.forEach((item, i) => out(`  ${i + 1}) ${labelFn(item)}`));
    out('  0) Cancelar');
    while (true) {
      const raw = (await ask('Elegí un número o nombre: ')).trim();
      if (raw === '' || raw === '0') return null;
      const n = Number(raw);
      if (Number.isInteger(n) && n >= 1 && n <= items.length) return items[n - 1];
      const byName = items.find((item) => item.name === raw || item.profile === raw || item.avdName === raw);
      if (byName) return byName;
      out('Opción inválida.');
    }
  };

  const guard = async (fn) => {
    try {
      await fn();
    } catch (err) {
      if (closed) return;
      if (err instanceof C.EmuError) out(`\nError: ${err.message}`);
      else out(`\nError inesperado: ${err && err.message ? err.message : err}`);
    }
  };

  const showSessionState = (status) => {
    out(`\nSesión: ${status.name}${status.legacy ? ' (default/heredada)' : ''}`);
    out(`Estado: ${status.running ? 'activa' : 'detenida'}`);
    out(`URL: ${status.url}`);
    out(`Display: :${status.display}   VNC: ${status.vncHost}:${status.vncPort}`);
    out(`Geometry: ${status.geometry}   Profundidad: ${status.depth}`);
    out(`Bind: ${status.bind}`);
    out(`Usuarios: ${(status.users || []).join(', ') || '(ver config)'}`);
    out(`PID file: ${status.runDir}/pids`);
    if (status.pids.length) {
      out('Procesos:');
      for (const p of status.pids) out(`  ${p.label.padEnd(10)} pid ${p.pid}`);
    }
    if (status.emulators.length) {
      out('Emuladores:');
      for (const e of status.emulators) {
        out(
          `  ${e.profile} (${e.type}) ${e.running ? 'corriendo' : 'detenido'}` +
            `${e.waylandDisplay ? ` [${e.waylandDisplay}]` : ''}`
        );
      }
    }
  };

  async function menuSesiones() {
    while (!closed) {
      out('\n=== Sesiones virtuales ===');
      out('  1) Listar sesiones');
      out('  2) Crear sesión');
      out('  3) Editar sesión');
      out('  4) Iniciar sesión');
      out('  5) Detener sesión');
      out('  6) Reiniciar sesión');
      out('  7) Ver estado');
      out('  8) Ver logs');
      out('  9) Eliminar sesión');
      out('  0) Volver');
      const op = (await ask('Opción: ')).trim();
      if (op === '0' || op === '' || op === 'q') return;

      await guard(async () => {
        if (op === '1') {
          const list = await sessions.listSessions();
          const rows = list.map((item) =>
            item.error
              ? [item.name, 'error', '-', '-', '-', item.error]
              : [
                  item.name,
                  item.running ? 'activa' : 'detenida',
                  item.url,
                  `:${item.display}`,
                  item.vncPort,
                  sessionEmulatorsText(item),
                ]
          );
          printTable(['SESIÓN', 'ESTADO', 'URL', 'DISPLAY', 'VNC', 'EMULADOR'], rows);
        } else if (op === '2') {
          const name = await askRequired('Nombre de la nueva sesión');
          const opts = {};
          const geometry = await askOptional('Geometry (ANCHOxALTO)');
          if (geometry) opts.geometry = geometry;
          const port = await askOptional('Puerto HTTP (vacío = automático)');
          if (port) opts.port = port;
          const vncPort = await askOptional('Puerto VNC (vacío = automático)');
          if (vncPort) opts.vncPort = vncPort;
          const display = await askOptional('Display X (vacío = automático)');
          if (display) opts.display = display;
          const sessionName = await askOptional('Nombre visible');
          if (sessionName) opts.sessionName = sessionName;
          const apps = await askOptional('Apps a abrir separadas por coma (vacío = openbox,xterm)');
          if (apps) opts.startCommand = apps.split(',').map((s) => s.trim()).filter(Boolean);
          out('Las credenciales se toman de config.json (para cambiarlas usá el modo no interactivo).');
          const meta = await sessions.createSession(name, opts);
          out(
            `\nSesión "${meta.name}" creada: ${C.urlFor(meta.bind, meta.port)} | ` +
              `display :${meta.display} | VNC ${meta.vncPort}`
          );
        } else if (op === '3') {
          const list = await sessions.listSessions();
          const chosen = await chooseItem(
            list.filter((item) => !item.error),
            (item) => `${item.name} (${item.running ? 'activa' : 'detenida'}, ${item.url})`,
            '¿Qué sesión editar?'
          );
          if (!chosen) return;
          if (chosen.name === sessions.DEFAULT_SESSION) {
            throw new C.EmuError('La sesión "default" se edita modificando config.json.');
          }
          if (chosen.running) {
            throw new C.EmuError(`La sesión "${chosen.name}" está activa. Detenela antes de editarla.`);
          }
          out(`Editando "${chosen.name}" (dejá vacío para mantener el valor actual).`);
          const opts = {};
          const geometry = await askOptional('Geometry', chosen.geometry);
          if (geometry) opts.geometry = geometry;
          const port = await askOptional('Puerto HTTP', chosen.port);
          if (port) opts.port = port;
          const vncPort = await askOptional('Puerto VNC', chosen.vncPort);
          if (vncPort) opts.vncPort = vncPort;
          const display = await askOptional('Display X', chosen.display);
          if (display) opts.display = display;
          const sessionName = await askOptional('Nombre visible', chosen.sessionName);
          if (sessionName) opts.sessionName = sessionName;
          const apps = await askOptional('Apps separadas por coma', (chosen.startCommand || []).join(','));
          if (apps) opts.startCommand = apps.split(',').map((s) => s.trim()).filter(Boolean);
          const meta = await sessions.editSession(chosen.name, opts);
          out(
            `\nSesión "${meta.name}" actualizada: ${C.urlFor(meta.bind, meta.port)} | ` +
              `display :${meta.display} | VNC ${meta.vncPort}`
          );
        } else if (op === '4' || op === '6') {
          const list = await sessions.listSessions();
          const chosen = await chooseItem(
            list.filter((item) => !item.error),
            (item) => `${item.name} (${item.running ? 'activa' : 'detenida'}, ${item.url})`,
            op === '4' ? '¿Qué sesión iniciar?' : '¿Qué sesión reiniciar?'
          );
          if (!chosen) return;
          const result =
            op === '4'
              ? await sessions.startSession(chosen.name)
              : await sessions.restartSession(chosen.name, { verbose: true });
          const status = result.status;
          out(
            result.alreadyRunning
              ? `\nLa sesión "${chosen.name}" ya estaba activa.`
              : `\nSesión "${chosen.name}" ${op === '4' ? 'activa' : 'reiniciada'}.`
          );
          out(`URL: ${status.url}`);
          out(`Display: :${status.display}   VNC: ${status.vncPort}`);
          out(`Usuario: ${(status.users || []).join(', ') || 'ver config.json'}  (contraseña: config de la sesión)`);
        } else if (op === '5') {
          const list = await sessions.listSessions();
          const chosen = await chooseItem(
            list.filter((item) => !item.error),
            (item) => `${item.name} (${item.running ? 'activa' : 'detenida'})`,
            '¿Qué sesión detener?'
          );
          if (!chosen) return;
          const result = await sessions.stopSession(chosen.name, { verbose: true });
          out(result.wasRunning ? `\nSesión "${chosen.name}" detenida.` : `\nLa sesión "${chosen.name}" no estaba activa.`);
        } else if (op === '7') {
          const list = await sessions.listSessions();
          const chosen = await chooseItem(
            list.filter((item) => !item.error),
            (item) => `${item.name} (${item.running ? 'activa' : 'detenida'})`,
            '¿Qué sesión consultar?'
          );
          if (!chosen) return;
          const status = await sessions.sessionStatus(chosen.name);
          showSessionState(status);
        } else if (op === '8') {
          const list = await sessions.listSessions();
          const chosen = await chooseItem(
            list.filter((item) => !item.error),
            (item) => `${item.name} (${item.running ? 'activa' : 'detenida'})`,
            '¿Logs de qué sesión?'
          );
          if (!chosen) return;
          const service = (await askOptional('Servicio (launcher, xvfb, x11vnc, apps, server, emulador-<perfil>)', 'server')) || 'server';
          const lines = await askOptional('Líneas', '80');
          await sessions.showLogs(chosen.name, { service, lines });
        } else if (op === '9') {
          const list = await sessions.listSessions();
          const chosen = await chooseItem(
            list.filter((item) => !item.error && item.name !== sessions.DEFAULT_SESSION),
            (item) => `${item.name} (${item.running ? 'activa' : 'detenida'})`,
            '¿Qué sesión eliminar?'
          );
          if (!chosen) return;
          if (!(await confirm(`¿Eliminar la sesión "${chosen.name}"?`, false))) {
            out('Cancelado.');
            return;
          }
          const meta = await sessions.deleteSession(chosen.name);
          out(`\nSesión "${chosen.name}" eliminada (display :${meta.display || '?'}, puerto ${meta.port || '?'}).`);
        } else {
          out('Opción inválida.');
        }
      });
    }
  }

  async function menuPerfiles() {
    while (!closed) {
      out('\n=== Perfiles de emulador ===');
      out('  1) Listar perfiles');
      out('  2) Mostrar perfil');
      out('  3) Crear perfil');
      out('  4) Editar perfil');
      out('  5) Eliminar perfil');
      out('  0) Volver');
      const op = (await ask('Opción: ')).trim();
      if (op === '0' || op === '' || op === 'q') return;

      await guard(async () => {
        if (op === '1') {
          const list = profiles.listProfiles();
          const rows = list.map((p) => [
            p.name,
            p.type,
            p.type === 'waydroid'
              ? `${p.systemType || '-'} ${p.geometry || '-'}`
              : `AVD ${p.avdName || p.name}${p.geometry ? ` ${p.geometry}` : ''}`,
            p.running ? `corriendo (${p.sessions.join(',')})` : 'detenido',
          ]);
          printTable(['PERFIL', 'TIPO', 'DETALLE', 'ESTADO'], rows);
        } else if (op === '2') {
          const list = profiles.listProfiles();
          const chosen = await chooseItem(list, (p) => `${p.name} (${p.type})`, '¿Qué perfil mostrar?');
          if (!chosen) return;
          out(JSON.stringify(profiles.loadProfile(chosen.name), null, 2));
        } else if (op === '3') {
          const name = await askRequired('Nombre del perfil');
          const type = (await askOptional('Tipo (waydroid/avd)', 'waydroid')).toLowerCase();
          const opts = { type };
          if (type === 'avd') {
            const hw = profiles.detectHardwareAcceleration();
            const avds = profiles.listAvds();
            const compatible = avds.filter((a) => a.compatible);
            out(
              `Aceleración por hardware: ${hw.available ? 'disponible' : 'NO disponible'} (${hw.detail})`
            );
            if (!compatible.length) {
              out('No hay AVDs ejecutables en este host con la aceleración disponible.');
              if (avds.length) {
                for (const a of avds) out(`  - ${a.name} (${a.abi || '?'}): ${a.note}`);
              }
              out('No se creó el perfil.');
              return;
            }
            out('AVDs ejecutables ahora:');
            for (const a of compatible) {
              out(
                `  - ${a.name} [${a.abi || '-'}] ${a.inProject ? 'proyecto' : 'legacy'} · aceleración: ` +
                  (a.hardwareAccel ? 'hardware (KVM) o software (-accel off)' : 'software (-accel off, lento)')
              );
            }
            let avdName = await askRequired(
              'Nombre del AVD existente (o "nuevo" para crearlo en el proyecto)',
              compatible[0].name
            );
            if (avdName === 'nuevo' || !profiles.getAvdInfo(avdName)) {
              const newName = await askRequired('Nombre del AVD nuevo', name);
              const images = profiles.listSystemImages().filter((img) => img.compatible);
              if (!images.length) {
                throw new C.EmuError('No hay imágenes de sistema compatibles instaladas para crear un AVD.');
              }
              out('Imágenes de sistema ejecutables:');
              images.forEach((img, idx) => out(`  ${idx + 1}) ${img.packageId} [${img.acceleration}]`));
              const rawImage = await askRequired('Elegí imagen (número o packageId)', images[0].packageId);
              const byNumber = Number(rawImage);
              const chosenImage =
                Number.isInteger(byNumber) && byNumber >= 1 && byNumber <= images.length
                  ? images[byNumber - 1].packageId
                  : rawImage;
              out(`Creando AVD "${newName}" en ${profiles.PROJECT_AVD_HOME} (gitignorado)...`);
              const created = profiles.createAvd(newName, { image: chosenImage });
              avdName = created.name;
              out(`AVD creado: ${created.path}`);
            }
            opts.avdName = avdName;
            if (hw.available) {
              const useHw = await confirm('¿Habilitar aceleración por hardware (KVM)?', true);
              opts.acceleration = useHw ? 'hardware' : 'software';
            } else {
              opts.acceleration = 'software';
            }
            const geometry = await askOptional('Geometry (ANCHOxALTO, opcional)');
            if (geometry) opts.geometry = geometry;
          } else if (type === 'waydroid') {
            opts.systemType = await askOptional('Sistema (VANILLA/FOSS/GAPPS)', 'GAPPS');
            opts.geometry = await askOptional('Geometry (ANCHOxALTO)', '1280x720');
            opts.mountOverlays = await confirm('¿Montar overlays?', true);
            opts.autoAdb = await confirm('¿Auto ADB?', false);
            opts.suspendAction = await askOptional('Suspend action', 'freeze');
            const props = await askOptional('Propiedades clave=valor separadas por coma (opcional)');
            if (props) {
              opts.properties = props.split(',').map((s) => s.trim()).filter(Boolean);
            }
            const westonArgs = await askOptional('Argumentos extra para weston separados por coma (opcional)');
            if (westonArgs) opts.westonArgs = westonArgs.split(',').map((s) => s.trim()).filter(Boolean);
          } else {
            throw new C.EmuError('Tipo inválido; usá waydroid o avd.');
          }
          const profile = profiles.createProfile(name, opts);
          out(`\nPerfil "${profile.name}" (${profile.type}) creado.`);
        } else if (op === '4') {
          const list = profiles.listProfiles();
          const chosen = await chooseItem(list, (p) => `${p.name} (${p.type})`, '¿Qué perfil editar?');
          if (!chosen) return;
          if (chosen.running) throw new C.EmuError(`El perfil "${chosen.name}" está en ejecución. Detenelo antes de editarlo.`);
          const current = profiles.loadProfile(chosen.name);
          out(`Editando "${current.name}" (vacío = mantener actual).`);
          const opts = {};
          if (current.type === 'waydroid') {
            const systemType = await askOptional('Sistema (VANILLA/FOSS/GAPPS)', current.systemType);
            if (systemType) opts.systemType = systemType;
            const geometry = await askOptional('Geometry', current.geometry);
            if (geometry) opts.geometry = geometry;
            opts.mountOverlays = await confirm('¿Montar overlays?', Boolean(current.mountOverlays));
            opts.autoAdb = await confirm('¿Auto ADB?', Boolean(current.autoAdb));
            const suspendAction = await askOptional('Suspend action', current.suspendAction);
            if (suspendAction) opts.suspendAction = suspendAction;
            const props = await askOptional(
              'Agregar propiedades clave=valor separadas por coma (opcional)'
            );
            if (props) opts.properties = props.split(',').map((s) => s.trim()).filter(Boolean);
          } else {
            const hw = profiles.detectHardwareAcceleration();
            const avdName = await askOptional('Nombre del AVD', current.avdName);
            if (avdName) opts.avdName = avdName;
            if (hw.available) {
              const useHw = await confirm(
                `¿Aceleración por hardware (KVM)? (actual: ${current.acceleration || 'auto'})`,
                current.acceleration !== 'software'
              );
              opts.acceleration = useHw ? 'hardware' : 'software';
            } else {
              out(`Hardware no disponible (${hw.detail}); se usará software (-accel off).`);
              opts.acceleration = 'software';
            }
            const geometry = await askOptional('Geometry', current.geometry);
            if (geometry) opts.geometry = geometry;
          }
          const profile = profiles.editProfile(current.name, opts);
          out(`\nPerfil "${profile.name}" actualizado.`);
        } else if (op === '5') {
          const list = profiles.listProfiles();
          const chosen = await chooseItem(list, (p) => `${p.name} (${p.type})`, '¿Qué perfil eliminar?');
          if (!chosen) return;
          if (!(await confirm(`¿Eliminar el perfil "${chosen.name}"?`, false))) {
            out('Cancelado.');
            return;
          }
          profiles.deleteProfile(chosen.name);
          out(`\nPerfil "${chosen.name}" eliminado.`);
        } else {
          out('Opción inválida.');
        }
      });
    }
  }

  async function menuLanzar() {
    await guard(async () => {
      const list = profiles.listProfiles();
      if (!list.length) {
        out('\nNo hay perfiles. Creá uno primero en "Perfiles de emulador".');
        return;
      }
      const profile = await chooseItem(
        list,
        (p) =>
          `${p.name} (${p.type})${p.running ? ` — corriendo en ${p.sessions.join(',')}` : ''}`,
        '¿Qué emulador lanzar?'
      );
      if (!profile) return;

      const sessionList = (await sessions.listSessions()).filter((item) => !item.error);
      const session = await chooseItem(
        sessionList,
        (item) =>
          `${item.name} (${item.running ? 'activa' : 'detenida'}, ${item.url}` +
          `${item.emulators && item.emulators.length ? `, ${sessionEmulatorsText(item)}` : ''})`,
        '¿En qué sesión virtual lanzarlo?'
      );
      if (!session) return;

      let startSession = false;
      if (!session.running) {
        if (!(await confirm(`La sesión "${session.name}" está detenida. ¿Iniciarla ahora?`, true))) {
          out('Cancelado.');
          return;
        }
        startSession = true;
      }

      let noApply = false;
      if (profile.type === 'waydroid') {
        noApply = !(await confirm('¿Aplicar la configuración del perfil a waydroid.cfg?', true));
      }

      out(`\nLanzando "${profile.name}" en la sesión "${session.name}"...`);
      if (profile.type === 'waydroid') {
        out('(Puede pedir contraseña de sudo para binder/contenedor.)');
      }
      const result = await emulators.launchEmulator(profile.name, session.name, {
        startSession,
        noApply,
      });
      const sessionMeta = sessions.loadSession(session.name);
      const state = result.state;
      out(
        result.alreadyRunning
          ? `\nEl perfil "${profile.name}" ya estaba corriendo en la sesión "${session.name}".`
          : `\nEmulador "${profile.name}" (${state.type}) iniciado en la sesión "${session.name}".`
      );
      out(`URL de la sesión: ${C.urlFor(sessionMeta.bind, sessionMeta.port)}`);
      out(`Display X: :${sessionMeta.display}`);
      if (state.waylandDisplay) out(`Socket Wayland: ${state.waylandDisplay}`);
      if (state.log) out(`Log: ${state.log}`);
      if (!result.alreadyRunning && state.log) {
        const tail = C.tailLines(state.log, 15);
        if (tail.length) out(`--- Log de inicio ---\n${tail.join('\n')}`);
      }
      out(`Para detenerlo: ./emuladores emulador detener ${profile.name}`);
    });
  }

  async function menuDetenerEmulador() {
    await guard(async () => {
      const running = emulators.allEmulators().filter((e) => e.running);
      if (!running.length) {
        out('\nNo hay emuladores en ejecución.');
        return;
      }
      const chosen = await chooseItem(
        running,
        (e) => `${e.profile} (${e.type}) en sesión ${e.session}`,
        '¿Qué emulador detener?'
      );
      if (!chosen) return;
      const restoreConfig =
        chosen.type === 'waydroid' ? await confirm('¿Restaurar waydroid.cfg desde el backup?', false) : false;
      const result = await emulators.stopEmulator(chosen.profile, {
        quiet: true,
        restoreConfig,
      });
      out(
        result.wasRunning
          ? `\nEmulador "${chosen.profile}" detenido.`
          : `\nEl perfil "${chosen.profile}" no estaba en ejecución (estado limpiado).`
      );
    });
  }

  async function menuListarEmuladores() {
    await guard(async () => {
      const list = emulators.allEmulators();
      if (!list.length) {
        out('\nNo hay emuladores registrados en ejecución o detenidos.');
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
    });
  }

  async function menuAvds() {
    await guard(async () => {
      const avds = profiles.listAvds();
      const hw = profiles.detectHardwareAcceleration();
      out(
        `\nAceleración por hardware: ${hw.available ? 'disponible' : 'NO disponible'} (${hw.detail})`
      );
      if (!avds.length) {
        out('No se encontraron AVDs en ~/.android/avd.');
        return;
      }
      out(`AVDs nuevos se guardan en: ${profiles.PROJECT_AVD_HOME} (gitignorado)`);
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
    });
  }

  while (!closed) {
    let sessionList = [];
    let emuList = [];
    try {
      sessionList = await sessions.listSessions();
      emuList = emulators.allEmulators();
    } catch {
      /* mostrar menú igual */
    }
    const activeSessions = sessionList.filter((s) => s.running).length;
    const activeEmus = emuList.filter((e) => e.running).length;
    out('\n============================================================');
    out('  Emuladores Android y sesiones de escritorio virtual');
    out(`  Sesiones activas: ${activeSessions}/${sessionList.length}   Emuladores activos: ${activeEmus}`);
    out('============================================================');
    out('  1) Sesiones virtuales');
    out('  2) Perfiles de emulador');
    out('  3) Lanzar emulador en una sesión');
    out('  4) Detener emulador');
    out('  5) Ver emuladores en ejecución');
    out('  6) Listar AVDs del SDK');
    out('  0) Salir');
    let op;
    try {
      op = (await ask('Opción: ')).trim();
    } catch (err) {
      if (closed) break;
      throw err;
    }
    if (op === '0' || op === 'q' || op === 'salir') {
      if (activeSessions || activeEmus) {
        try {
          const closeAll = await confirm(
            `Hay ${activeSessions} sesión(es) y ${activeEmus} emulador(es) activos. ¿Cerrar todo antes de salir?`,
            false
          );
          if (closeAll) {
            const closed = { emulators: [], sessions: [], errors: [] };
            for (const emu of emuList.filter((e) => e.running)) {
              try {
                await emulators.stopEmulator(emu.profile, { quiet: true, restoreConfig: false });
                closed.emulators.push(emu.profile);
              } catch (err) {
                closed.errors.push(`emulador ${emu.profile}: ${(err && err.message) || err}`);
              }
            }
            const list = await sessions.listSessions();
            for (const item of list) {
              if (item.error || !item.running) continue;
              try {
                await sessions.stopSession(item.name, { verbose: false });
                closed.sessions.push(item.name);
              } catch (err) {
                closed.errors.push(`sesión ${item.name}: ${(err && err.message) || err}`);
              }
            }
            out(
              `Todo cerrado: ${closed.emulators.length} emulador(es) y ${closed.sessions.length} sesión(es) detenidos.`
            );
            for (const error of closed.errors) out(`Error: ${error}`);
          }
        } catch {
          /* entrada cerrada */
        }
      }
      break;
    }
    await guard(async () => {
      if (op === '1') await menuSesiones();
      else if (op === '2') await menuPerfiles();
      else if (op === '3') await menuLanzar();
      else if (op === '4') await menuDetenerEmulador();
      else if (op === '5') await menuListarEmuladores();
      else if (op === '6') await menuAvds();
      else if (op === '') return;
      else out('Opción inválida.');
    });
  }

  if (!closed) rl.close();
}

module.exports = { runInteractive };
