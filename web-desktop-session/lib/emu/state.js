'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {
  EMU_STATE_DIR,
  LAUNCHER_STATE_DIR,
  readJson,
  writeJsonAtomic,
  removeFile,
  pidAlive,
} = require('./common');

function emulatorStatePath(profileName) {
  return path.join(EMU_STATE_DIR, `${profileName}.json`);
}

function launcherStatePath(sessionName) {
  return path.join(LAUNCHER_STATE_DIR, `${sessionName}.json`);
}

function loadEmulatorState(profileName) {
  return readJson(emulatorStatePath(profileName), null);
}

function saveEmulatorState(state) {
  writeJsonAtomic(emulatorStatePath(state.profile), state, 0o600);
}

function removeEmulatorState(profileName) {
  removeFile(emulatorStatePath(profileName));
}

function stateProcesses(state) {
  const entries = [];
  if (state.weston) entries.push({ role: 'weston', ...state.weston });
  if (state.sessionProc) entries.push({ role: 'waydroid-session', ...state.sessionProc });
  if (state.ui) entries.push({ role: 'waydroid-ui', ...state.ui });
  if (state.emulator) entries.push({ role: 'emulator', ...state.emulator });
  return entries;
}

function stateAlive(state) {
  return stateProcesses(state).some((entry) => pidAlive(entry.pid, entry.starttime));
}

function listEmulatorStates() {
  let files = [];
  try {
    files = fs.readdirSync(EMU_STATE_DIR).filter((name) => name.endsWith('.json'));
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }
  return files
    .map((file) => readJson(path.join(EMU_STATE_DIR, file), null))
    .filter((state) => state && state.profile)
    .map((state) => ({ ...state, running: stateAlive(state) }));
}

function statesForSession(sessionName) {
  return listEmulatorStates().filter((state) => state.session === sessionName);
}

function loadLauncherState(sessionName) {
  return readJson(launcherStatePath(sessionName), null);
}

function saveLauncherState(state) {
  writeJsonAtomic(launcherStatePath(state.session), state, 0o600);
}

function removeLauncherState(sessionName) {
  removeFile(launcherStatePath(sessionName));
}

module.exports = {
  emulatorStatePath,
  launcherStatePath,
  loadEmulatorState,
  saveEmulatorState,
  removeEmulatorState,
  stateProcesses,
  stateAlive,
  listEmulatorStates,
  statesForSession,
  loadLauncherState,
  saveLauncherState,
  removeLauncherState,
};
