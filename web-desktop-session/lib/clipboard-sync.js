#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const MAX_TEXT_BYTES = 1024 * 1024;
const READ_TIMEOUT_MS = 1000;
const WRITE_TIMEOUT_MS = 1500;
const RETRY_COOLDOWN_MS = 1200;

function log(message) {
  process.stdout.write(`[clipboard] ${message}\n`);
}

function parseArgs(argv) {
  const opts = {
    virtualDisplay: '',
    hostDisplay: '',
    hostWayland: '',
    hostRuntimeDir: '',
    interval: 400,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--virtual-display') opts.virtualDisplay = argv[++i] || '';
    else if (arg === '--host-display') opts.hostDisplay = argv[++i] || '';
    else if (arg === '--host-wayland') opts.hostWayland = argv[++i] || '';
    else if (arg === '--host-runtime-dir') opts.hostRuntimeDir = argv[++i] || '';
    else if (arg === '--interval') {
      const value = Number(argv[++i]);
      if (Number.isFinite(value) && value >= 100) opts.interval = value;
    } else if (arg === '-h' || arg === '--help') {
      process.stdout.write(
        'Uso: clipboard-sync.js --virtual-display :99 [--host-display :1] ' +
          '[--host-wayland wayland-0] [--host-runtime-dir /run/user/1000] [--interval 400]\n'
      );
      process.exit(0);
    }
  }
  return opts;
}

function which(cmd) {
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

function runTool(cmd, args, { input, env }) {
  const base = { encoding: 'utf8', env, timeout: input === undefined ? READ_TIMEOUT_MS : WRITE_TIMEOUT_MS };
  if (input === undefined) {
    return spawnSync(cmd, args, {
      ...base,
      input: '',
      maxBuffer: MAX_TEXT_BYTES * 2 + 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  }
  return spawnSync(cmd, args, {
    ...base,
    input,
    maxBuffer: MAX_TEXT_BYTES * 2 + 1024,
    stdio: ['pipe', 'ignore', 'ignore'],
  });
}

function makeX11Tool(display, baseEnv, label) {
  if (!display) return null;
  const env = { ...baseEnv, DISPLAY: display };
  delete env.WAYLAND_DISPLAY;
  if (which('xclip')) {
    return {
      label: `${label} X11 (${display}) con xclip`,
      read() {
        const res = runTool('xclip', ['-selection', 'clipboard', '-o'], { env });
        if (res.status !== 0) return null;
        const text = typeof res.stdout === 'string' ? res.stdout : '';
        if (!text || Buffer.byteLength(text) > MAX_TEXT_BYTES) return null;
        return text;
      },
      write(text) {
        const res = runTool('xclip', ['-selection', 'clipboard', '-i'], { input: text, env });
        return res.status === 0;
      },
    };
  }
  if (which('xsel')) {
    return {
      label: `${label} X11 (${display}) con xsel`,
      read() {
        const res = runTool('xsel', ['--clipboard', '--output'], { env });
        if (res.status !== 0) return null;
        const text = typeof res.stdout === 'string' ? res.stdout : '';
        if (!text || Buffer.byteLength(text) > MAX_TEXT_BYTES) return null;
        return text;
      },
      write(text) {
        const res = runTool('xsel', ['--clipboard', '--input'], { input: text, env });
        return res.status === 0;
      },
    };
  }
  return null;
}

function waylandSocketExists(display, runtimeDir) {
  if (!display) return false;
  if (display.includes('/')) return fs.existsSync(display);
  const dir = runtimeDir || process.env.XDG_RUNTIME_DIR || '';
  if (!dir) return null;
  return fs.existsSync(path.join(dir, display));
}

function makeWaylandTool(display, runtimeDir, baseEnv) {
  if (!display || !which('wl-paste') || !which('wl-copy')) return null;
  const env = { ...baseEnv, WAYLAND_DISPLAY: display };
  if (runtimeDir) env.XDG_RUNTIME_DIR = runtimeDir;
  return {
    label: `Wayland (${display}) con wl-clipboard`,
    read() {
      const res = runTool('wl-paste', ['--no-newline'], { env });
      if (res.status !== 0) return null;
      const text = typeof res.stdout === 'string' ? res.stdout : '';
      if (!text || Buffer.byteLength(text) > MAX_TEXT_BYTES) return null;
      return text;
    },
    write(text) {
      const res = runTool('wl-copy', [], { input: text, env });
      return res.status === 0;
    },
  };
}

function pickHostTool(opts) {
  if (opts.hostWayland) {
    const wayland = makeWaylandTool(opts.hostWayland, opts.hostRuntimeDir, process.env);
    const sock = waylandSocketExists(opts.hostWayland, opts.hostRuntimeDir);
    if (wayland && sock !== false) return wayland;
  }
  if (opts.hostDisplay) {
    const x11 = makeX11Tool(opts.hostDisplay, process.env, 'principal');
    if (x11) return x11;
  }
  return null;
}

function pickVirtualTool(opts) {
  return makeX11Tool(opts.virtualDisplay, process.env, 'virtual');
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (!opts.virtualDisplay) {
    log('falta --virtual-display; no se sincroniza el portapapeles.');
    return;
  }

  const host = pickHostTool(opts);
  const virtual = pickVirtualTool(opts);

  if (!host) {
    log('no se encontró una sesión gráfica principal utilizable (X11/Wayland) o las herramientas xclip/xsel; portapapeles sin compartir.');
    return;
  }
  if (!virtual) {
    log('no se encontró xclip ni xsel para el display virtual; portapapeles sin compartir.');
    return;
  }

  log(`sincronizando portapapeles: ${host.label} <-> ${virtual.label}`);

  let lastHost = null;
  let lastVirtual = null;
  let hostSkipUntil = 0;
  let virtSkipUntil = 0;
  let stopping = false;

  const stop = () => {
    stopping = true;
  };
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
  process.on('SIGHUP', stop);

  while (!stopping) {
    const now = Date.now();
    const hostText = host.read();
    const virtText = virtual.read();
    let wroteVirtual = false;

    if (hostText !== null && hostText !== lastHost) {
      if (hostText === '' || hostText === virtText) {
        lastHost = hostText;
      } else if (now >= hostSkipUntil || lastHost === null) {
        if (virtual.write(hostText)) {
          lastHost = hostText;
          lastVirtual = hostText;
          virtSkipUntil = Date.now() + RETRY_COOLDOWN_MS;
          wroteVirtual = true;
        }
      }
    }

    if (!wroteVirtual && virtText !== null && virtText !== lastVirtual) {
      if (virtText === '' || virtText === hostText) {
        lastVirtual = virtText;
      } else if (now >= virtSkipUntil || lastVirtual === null) {
        if (host.write(virtText)) {
          lastVirtual = virtText;
          lastHost = virtText;
          hostSkipUntil = Date.now() + RETRY_COOLDOWN_MS;
        }
      }
    }

    if (stopping) break;
    await sleep(opts.interval);
  }
}

main().catch((err) => {
  log(`error: ${err && err.message ? err.message : String(err)}`);
  process.exitCode = 1;
});
