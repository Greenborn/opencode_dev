'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const C = require('./common');
const S = require('./state');

const PROFILE_TYPES = ['waydroid', 'avd'];
const SYSTEM_TYPES = ['VANILLA', 'FOSS', 'GAPPS'];
const ACCELERATION_MODES = ['auto', 'software', 'hardware'];
const PROP_KEY_RE = /^[A-Za-z0-9_.-]+$/;
const CFG_VALUE_RE = /^[^\r\n]{0,4096}$/;

function profilePath(name) {
  return path.join(C.PROFILES_DIR, `${name}.json`);
}

function listProfileNames() {
  let files = [];
  try {
    files = fs.readdirSync(C.PROFILES_DIR).filter((file) => file.endsWith('.json'));
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }
  return files
    .map((file) => file.slice(0, -'.json'.length))
    .filter((name) => C.isSafeName(name))
    .sort();
}

function listProfiles() {
  const result = [];
  for (const name of listProfileNames()) {
    const profile = C.readJson(profilePath(name), null);
    if (!profile) continue;
    const states = S.listEmulatorStates().filter((state) => state.profile === name);
    result.push({
      ...profile,
      running: states.some((state) => state.running),
      sessions: states.filter((state) => state.running).map((state) => state.session),
    });
  }
  return result;
}

function loadProfile(name) {
  C.assertName(name, 'nombre de perfil');
  const profile = C.readJson(profilePath(name), null);
  if (!profile) C.fail(`No existe el perfil "${name}". Creálo con: ./emuladores perfil crear ${name}`);
  return profile;
}

function ensureNoRunning(profileName, action) {
  const running = S.listEmulatorStates().filter(
    (state) => state.profile === profileName && state.running
  );
  if (running.length) {
    C.fail(
      `El perfil "${profileName}" está en ejecución (sesión ${running
        .map((state) => state.session)
        .join(', ')}). Detenelo antes de ${action}.`
    );
  }
}

function parseProperties(values) {
  const properties = {};
  for (const raw of values || []) {
    const eq = raw.indexOf('=');
    if (eq <= 0) C.fail(`Propiedad inválida ${JSON.stringify(raw)}. Formato: clave=valor.`);
    const key = raw.slice(0, eq).trim();
    const value = raw.slice(eq + 1);
    if (!PROP_KEY_RE.test(key)) C.fail(`Clave de propiedad inválida: ${JSON.stringify(key)}.`);
    if (!CFG_VALUE_RE.test(value)) C.fail(`Valor inválido para la propiedad "${key}".`);
    properties[key] = value;
  }
  return properties;
}

function parseDelProperties(values) {
  const keys = [];
  for (const key of values || []) {
    if (!PROP_KEY_RE.test(key)) C.fail(`Clave de propiedad inválida: ${JSON.stringify(key)}.`);
    keys.push(key);
  }
  return keys;
}

function validateType(type) {
  if (!PROFILE_TYPES.includes(type)) {
    C.fail(`Tipo de perfil inválido: ${JSON.stringify(type)}. Usá: ${PROFILE_TYPES.join(', ')}.`);
  }
  return type;
}

function validateAcceleration(value) {
  if (value === undefined || value === null || value === '') return 'auto';
  const mode = String(value).toLowerCase();
  if (!ACCELERATION_MODES.includes(mode)) {
    C.fail(
      `Modo de aceleración inválido: ${JSON.stringify(value)}. Usá: ${ACCELERATION_MODES.join(', ')}.`
    );
  }
  return mode;
}

function validateSystemType(value) {
  const upper = String(value).toUpperCase();
  if (!SYSTEM_TYPES.includes(upper)) {
    C.fail(`systemType inválido: ${JSON.stringify(value)}. Usá: ${SYSTEM_TYPES.join(', ')}.`);
  }
  return upper;
}

function validateGeometry(value) {
  if (value === null) return null;
  if (typeof value !== 'string' || !/^[1-9][0-9]{1,4}x[1-9][0-9]{1,4}$/.test(value)) {
    C.fail(`geometry inválida: ${JSON.stringify(value)}. Formato: ANCHOxALTO.`);
  }
  return value;
}

function createProfile(name, options = {}) {
  C.ensureDirs();
  C.assertName(name, 'nombre de perfil');
  if (fs.existsSync(profilePath(name))) C.fail(`El perfil "${name}" ya existe.`);
  const type = validateType(options.type || 'waydroid');

  const now = C.timestamp();
  const profile = {
    name,
    type,
    createdAt: now,
    updatedAt: now,
  };

  if (type === 'waydroid') {
    Object.assign(profile, {
      systemType: validateSystemType(options.systemType || 'GAPPS'),
      mountOverlays: options.mountOverlays !== undefined ? options.mountOverlays : true,
      autoAdb: options.autoAdb !== undefined ? options.autoAdb : false,
      suspendAction: options.suspendAction || 'freeze',
      geometry: options.geometry ? validateGeometry(options.geometry) : '1280x720',
      properties: parseProperties(options.properties),
      westonArgs: options.westonArgs || [],
      extraArgs: options.extraArgs || [],
      applyConfig: options.applyConfig !== undefined ? options.applyConfig : true,
    });
    if (options.imagesPath) profile.imagesPath = options.imagesPath;
  } else {
    const avdName = C.assertAvdName(options.avdName || name);
    const acceleration = validateAcceleration(options.acceleration);
    validateAvdSelection(avdName, acceleration);
    Object.assign(profile, {
      avdName,
      geometry: options.geometry ? validateGeometry(options.geometry) : null,
      extraArgs: options.extraArgs || [],
      env: options.env || {},
      acceleration,
    });
  }

  C.writeJsonAtomic(profilePath(name), profile, 0o600);
  return profile;
}

function editProfile(name, options = {}) {
  C.assertName(name, 'nombre de perfil');
  const profile = loadProfile(name);
  ensureNoRunning(name, 'editarlo');

  if (options.type && options.type !== profile.type) {
    C.fail('No se puede cambiar el tipo de un perfil existente; creá uno nuevo.');
  }

  if (profile.type === 'waydroid') {
    if (options.systemType !== undefined) profile.systemType = validateSystemType(options.systemType);
    if (options.mountOverlays !== undefined) profile.mountOverlays = options.mountOverlays;
    if (options.autoAdb !== undefined) profile.autoAdb = options.autoAdb;
    if (options.suspendAction !== undefined) profile.suspendAction = options.suspendAction;
    if (options.geometry !== undefined) profile.geometry = validateGeometry(options.geometry);
    if (options.applyConfig !== undefined) profile.applyConfig = options.applyConfig;
    if (options.westonArgs !== undefined) profile.westonArgs = options.westonArgs;
    if (options.extraArgs !== undefined) profile.extraArgs = options.extraArgs;
    if (options.imagesPath !== undefined) profile.imagesPath = options.imagesPath;
    if (options.properties !== undefined) {
      profile.properties = {
        ...(profile.properties || {}),
        ...parseProperties(options.properties),
      };
    }
    if (options.deleteProperties !== undefined) {
      for (const key of parseDelProperties(options.deleteProperties)) {
        delete profile.properties[key];
      }
    }
  } else {
    const nextAvdName =
      options.avdName !== undefined ? C.assertAvdName(options.avdName) : profile.avdName || profile.name;
    const nextAcceleration =
      options.acceleration !== undefined
        ? validateAcceleration(options.acceleration)
        : validateAcceleration(profile.acceleration);
    validateAvdSelection(nextAvdName, nextAcceleration);
    profile.avdName = nextAvdName;
    profile.acceleration = nextAcceleration;
    if (options.geometry !== undefined) profile.geometry = validateGeometry(options.geometry);
    if (options.extraArgs !== undefined) profile.extraArgs = options.extraArgs;
    if (options.env !== undefined) profile.env = options.env;
  }

  profile.updatedAt = C.timestamp();
  C.writeJsonAtomic(profilePath(name), profile, 0o600);
  return profile;
}

function deleteProfile(name) {
  C.assertName(name, 'nombre de perfil');
  loadProfile(name);
  ensureNoRunning(name, 'eliminarlo');
  const state = S.loadEmulatorState(name);
  if (state) S.removeEmulatorState(name);
  fs.unlinkSync(profilePath(name));
  return true;
}

function androidAvdDir() {
  return path.join(os.homedir(), '.android', 'avd');
}

function hostArch() {
  if (process.arch === 'x64') return 'x86_64';
  if (process.arch === 'ia32') return 'x86';
  if (process.arch === 'arm64') return 'arm64';
  if (process.arch === 'arm') return 'arm';
  return process.arch;
}

function hostFamily() {
  if (process.arch === 'x64' || process.arch === 'ia32') return 'x86';
  if (process.arch === 'arm64' || process.arch === 'arm') return 'arm';
  return process.arch;
}

function guestFamily(abi, cpuArch) {
  const value = String(abi || cpuArch || '').toLowerCase();
  if (/^x86/.test(value) || /^i[3-6]86/.test(value)) return 'x86';
  if (/^arm/.test(value)) return 'arm';
  if (/^mips/.test(value)) return 'mips';
  if (/^riscv/.test(value)) return 'riscv';
  return value ? value.split('-')[0] : 'desconocida';
}

function detectHardwareAcceleration() {
  const emulator = C.androidTool('emulator');
  if (emulator) {
    const res = spawnSync(emulator, ['-accel-check'], { encoding: 'utf8', timeout: 5000 });
    const text = `${res.stdout || ''}${res.stderr || ''}`.trim();
    const lines = text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    const codeLine = lines.find((line) => /^\d+$/.test(line));
    if (codeLine !== undefined) {
      const code = Number(codeLine);
      const detail =
        lines
          .filter((line) => line !== codeLine && !/^accel:?$/i.test(line))
          .join(' ')
          .trim() || (code === 0 ? 'KVM disponible' : 'aceleración por hardware no disponible');
      return { available: code === 0, code, detail, source: 'emulator' };
    }
  }
  try {
    fs.accessSync('/dev/kvm', fs.constants.R_OK | fs.constants.W_OK);
    return { available: true, code: 0, detail: '/dev/kvm accesible', source: 'kvm' };
  } catch (err) {
    const detail =
      err && err.code === 'ENOENT'
        ? '/dev/kvm no existe (VT-x/AMD-V deshabilitado o módulo kvm no cargado)'
        : `sin acceso a /dev/kvm (${err && err.code ? err.code : 'permiso denegado'})`;
    return { available: false, code: null, detail, source: 'kvm' };
  }
}

function validateAvdSelection(avdName, accelerationMode = 'auto') {
  const avd = getAvdInfo(avdName);
  if (!avd) {
    C.fail(`No existe el AVD "${avdName}". Listá los disponibles con: ./emuladores avd listar`);
  }
  if (!avd.compatible) {
    C.fail(
      `El AVD "${avdName}" (${avd.abi || 'ABI desconocida'}) no se puede ejecutar en este host ` +
        `${avd.hostArch}: ${avd.note}. Elegí un AVD compatible (${avd.compatibleExample || 'x86/x86_64 en host x86'}).`
    );
  }
  const mode = validateAcceleration(accelerationMode);
  if (mode === 'hardware' && !avd.hardwareAccel) {
    C.fail(
      `El AVD "${avdName}" no puede usar aceleración por hardware en este sistema: ` +
        `${avd.hardwareAccelDetail}. Usá --aceleracion software o auto (-accel off).`
    );
  }
  return avd;
}

function getAvdInfo(name) {
  return listAvds().find((avd) => avd.name === name) || null;
}

function parseIniFile(file) {
  const result = {};
  if (!fs.existsSync(file)) return result;
  try {
    for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('[')) continue;
      const eq = line.indexOf('=');
      if (eq > 0) result[line.slice(0, eq).trim()] = line.slice(eq + 1).trim();
    }
  } catch {
    /* archivo ilegible */
  }
  return result;
}

function listAvds() {
  const hw = detectHardwareAcceleration();
  const hArch = hostArch();
  const hFamily = hostFamily();
  const compatibleExample =
    hFamily === 'x86' ? 'imágenes x86/x86_64' : hFamily === 'arm' ? 'imágenes arm/arm64' : '';
  const homes = [
    { dir: C.PROJECT_AVD_HOME, source: 'project' },
    { dir: androidAvdDir(), source: 'legacy' },
  ];
  const seen = new Set();
  const avds = [];
  for (const { dir, source } of homes) {
    let files = [];
    try {
      files = fs.readdirSync(dir);
    } catch (err) {
      if (err.code === 'ENOENT') continue;
      throw err;
    }
    for (const file of files) {
      if (!file.endsWith('.ini')) continue;
      const name = file.slice(0, -'.ini'.length);
      if (name.startsWith('.') || seen.has(name)) continue;
      const ini = parseIniFile(path.join(dir, file));
      const relative = ini.path || `${name}.avd`;
      const avdDir = path.isAbsolute(relative) ? relative : path.join(dir, relative);
      const config = parseIniFile(path.join(avdDir, 'config.ini'));
      const abi = config['abi.type'] || '';
      const cpuArch = config['hw.cpu.arch'] || '';
      const family = guestFamily(abi, cpuArch);
      const exists = fs.existsSync(avdDir);
      const compatible = exists && family === hFamily;
      let acceleration;
      let note;
      let softwareAccel = false;
      let hardwareAccel = false;
      if (!exists) {
        acceleration = 'no ejecutable';
        note = 'no se encontró el directorio del AVD';
      } else if (!compatible) {
        acceleration = 'no compatible';
        note = `no soportado por el emulador en host ${hArch} (arquitectura ${family})`;
      } else {
        softwareAccel = true;
        hardwareAccel = hw.available;
        acceleration = hw.available
          ? 'hardware (KVM) o software (-accel off)'
          : 'software (-accel off, lento)';
        note = hw.available
          ? 'aceleración por hardware disponible'
          : `hardware no disponible: ${hw.detail}`;
        if (source === 'legacy') {
          note += ' · AVD existente fuera del proyecto (~/.android/avd)';
        }
      }
      seen.add(name);
      avds.push({
        name,
        path: avdDir,
        homeDir: dir,
        source,
        legacy: source === 'legacy',
        inProject: source === 'project',
        target: config['image.sysdir.1'] || config['tag.id'] || '',
        abi: abi || cpuArch,
        arch: family,
        hostArch: hArch,
        exists,
        compatible,
        runnableNow: compatible && (softwareAccel || hardwareAccel),
        softwareAccel,
        hardwareAccel,
        acceleration,
        note,
        hardwareAccelAvailable: hw.available,
        hardwareAccelDetail: hw.detail,
        compatibleExample,
      });
    }
  }
  return avds.sort((a, b) => {
    if (a.source !== b.source) return a.source === 'project' ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
}

function listSystemImages() {
  const sdk = C.androidSdkDir();
  if (!sdk) return [];
  const root = path.join(sdk, 'system-images');
  let apiDirs = [];
  try {
    apiDirs = fs.readdirSync(root, { withFileTypes: true }).filter((entry) => entry.isDirectory());
  } catch {
    return [];
  }
  const hw = detectHardwareAcceleration();
  const hArch = hostArch();
  const hFamily = hostFamily();
  const images = [];
  for (const apiEntry of apiDirs) {
    const api = apiEntry.name;
    const apiPath = path.join(root, api);
    let tagDirs = [];
    try {
      tagDirs = fs.readdirSync(apiPath, { withFileTypes: true }).filter((entry) => entry.isDirectory());
    } catch {
      continue;
    }
    for (const tagEntry of tagDirs) {
      const tag = tagEntry.name;
      const tagPath = path.join(apiPath, tag);
      let abiDirs = [];
      try {
        abiDirs = fs.readdirSync(tagPath, { withFileTypes: true }).filter((entry) => entry.isDirectory());
      } catch {
        continue;
      }
      for (const abiEntry of abiDirs) {
        const abi = abiEntry.name;
        const dir = path.join(tagPath, abi);
        if (
          !fs.existsSync(path.join(dir, 'system.img')) &&
          !fs.existsSync(path.join(dir, 'package.xml'))
        ) {
          continue;
        }
        const family = guestFamily(abi, '');
        const compatible = family === hFamily;
        const packageId = `system-images;${api};${tag};${abi}`;
        images.push({
          api,
          tag,
          abi,
          path: dir,
          packageId,
          relative: `system-images/${api}/${tag}/${abi}`,
          arch: family,
          hostArch: hArch,
          compatible,
          softwareAccel: compatible,
          hardwareAccel: compatible && hw.available,
          acceleration: !compatible
            ? 'no compatible'
            : hw.available
              ? 'hardware (KVM) o software (-accel off)'
              : 'software (-accel off, lento)',
          note: !compatible
            ? `no soportado en host ${hArch} (arquitectura ${family})`
            : hw.available
              ? 'aceleración por hardware disponible'
              : `hardware no disponible: ${hw.detail}`,
        });
      }
    }
  }
  return images.sort((a, b) => a.packageId.localeCompare(b.packageId));
}

function createAvd(name, options = {}) {
  C.ensureDirs();
  C.assertAvdName(name);
  const existing = listAvds().find((avd) => avd.name === name);
  if (existing) {
    const where = existing.source === 'project' ? C.PROJECT_AVD_HOME : androidAvdDir();
    C.fail(`El AVD "${name}" ya existe en ${where}.`);
  }
  const images = listSystemImages();
  let image = null;
  if (options.image) {
    const raw = String(options.image).trim();
    const packageId = raw.replace(/\//g, ';');
    image = images.find(
      (item) =>
        item.packageId === packageId ||
        item.relative === raw ||
        item.path === raw ||
        item.api === raw
    );
    if (!image) {
      const available = images.map((item) => item.packageId).join(', ') || '(ninguna)';
      C.fail(`Imagen de sistema no encontrada: "${options.image}". Instaladas: ${available}.`);
    }
  } else {
    const compatible = images.filter((item) => item.compatible);
    if (compatible.length === 1) image = compatible[0];
  }
  if (!image) {
    const compatible = images.filter((item) => item.compatible);
    const list =
      compatible.map((item) => item.packageId).join(', ') || '(no hay imágenes compatibles instaladas)';
    C.fail(`Indicá --imagen con una imagen de sistema instalada. Compatibles: ${list}.`);
  }
  if (!image.compatible) {
    C.fail(
      `La imagen "${image.packageId}" (${image.abi}) no es ejecutable en este host ${image.hostArch}: ` +
        `${image.note}.`
    );
  }
  const avdmanager = C.androidTool('avdmanager');
  if (!avdmanager) {
    C.fail('No se encontró avdmanager en el SDK de Android. Instalá cmdline-tools.');
  }
  const device = options.device || 'medium_phone';
  const args = [
    'create',
    'avd',
    '--name',
    name,
    '--package',
    image.packageId,
    '--device',
    device,
    '--force',
  ];
  const env = {
    ...process.env,
    ANDROID_AVD_HOME: C.PROJECT_AVD_HOME,
    ANDROID_USER_HOME: C.PROJECT_ANDROID_HOME,
    ANDROID_EMULATOR_HOME: C.PROJECT_ANDROID_HOME,
  };
  const res = spawnSync(avdmanager, args, { encoding: 'utf8', env, timeout: 300000 });
  const out = `${res.stdout || ''}${res.stderr || ''}`.trim();
  if (res.error || res.status !== 0) {
    const detail = res.error ? res.error.message : out || `avdmanager devolvió ${res.status}`;
    C.fail(`No se pudo crear el AVD "${name}": ${detail}`);
  }
  const ini = path.join(C.PROJECT_AVD_HOME, `${name}.ini`);
  const avdPath = path.join(C.PROJECT_AVD_HOME, `${name}.avd`);
  const resolvedRoot = path.resolve(C.PROJECT_AVD_HOME);
  const resolvedAvd = path.resolve(avdPath);
  if (
    !fs.existsSync(ini) ||
    !fs.existsSync(avdPath) ||
    (resolvedAvd !== resolvedRoot && !resolvedAvd.startsWith(resolvedRoot + path.sep))
  ) {
    C.fail(
      `El AVD "${name}" no quedó dentro de ${C.PROJECT_AVD_HOME}. ` +
        'Los AVD nuevos deben guardarse en un subdirectorio gitignorado del proyecto.'
    );
  }
  const info = getAvdInfo(name);
  if (!info) C.fail(`El AVD "${name}" se creó pero no se pudo leer.`);
  return info;
}

function avdExists(name) {
  return listAvds().some((avd) => avd.name === name);
}

module.exports = {
  PROFILE_TYPES,
  SYSTEM_TYPES,
  profilePath,
  listProfileNames,
  listProfiles,
  loadProfile,
  createProfile,
  editProfile,
  deleteProfile,
  listAvds,
  listSystemImages,
  createAvd,
  getAvdInfo,
  avdExists,
  detectHardwareAcceleration,
  PROJECT_AVD_HOME: C.PROJECT_AVD_HOME,
  PROJECT_ANDROID_HOME: C.PROJECT_ANDROID_HOME,
  validateAvdSelection,
  validateAcceleration,
  ACCELERATION_MODES,
  parseProperties,
  validateGeometry,
  validateSystemType,
};
