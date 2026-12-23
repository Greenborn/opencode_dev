'use strict';

const fs = require('node:fs');
const readline = require('node:readline');

const ui = require('./ui');

class Abort extends Error {
  constructor() {
    super('Operación cancelada');
    this.name = 'Abort';
  }
}

function supportsRaw() {
  return Boolean(process.stdin.isTTY && process.stdout.isTTY);
}

let started = false;
let rawActive = false;
let screenActive = false;
let keypressInstalled = false;
const queue = [];
let waiter = null;

function restoreSync() {
  try {
    if (rawActive && process.stdin.setRawMode) process.stdin.setRawMode(false);
  } catch {
    /* ignorar */
  }
  rawActive = false;
  if (screenActive) {
    try {
      fs.writeSync(1, '\x1b[?25h\x1b[?1049l');
    } catch {
      /* ignorar */
    }
    screenActive = false;
  }
}

function handleSignal(signal) {
  restoreSync();
  process.removeListener('SIGINT', onSigint);
  process.removeListener('SIGTERM', onSigterm);
  process.kill(process.pid, signal);
}

function onSigint() {
  handleSignal('SIGINT');
}

function onSigterm() {
  handleSignal('SIGTERM');
}

function installKeypress() {
  if (keypressInstalled) return;
  readline.emitKeypressEvents(process.stdin);
  process.stdin.on('keypress', (str, key) => {
    const event = { str, key: key || {} };
    if (waiter) {
      const resolve = waiter;
      waiter = null;
      resolve(event);
    } else {
      queue.push(event);
    }
  });
  keypressInstalled = true;
}

function start() {
  if (started) return;
  if (!supportsRaw()) throw new Error('La terminal no soporta modo interactivo');
  started = true;
  installKeypress();
  process.on('exit', restoreSync);
  process.on('SIGINT', onSigint);
  process.on('SIGTERM', onSigterm);
  process.stdin.setRawMode(true);
  rawActive = true;
  process.stdin.resume();
  process.stdout.write('\x1b[?1049h\x1b[?25l');
  screenActive = true;
}

function stop() {
  if (!started) return;
  restoreSync();
  process.removeListener('exit', restoreSync);
  process.removeListener('SIGINT', onSigint);
  process.removeListener('SIGTERM', onSigterm);
  started = false;
  try {
    process.stdin.pause();
  } catch {
    /* ignorar */
  }
}

function readKey() {
  if (!started) start();
  if (queue.length) return Promise.resolve(queue.shift());
  return new Promise((resolve) => {
    waiter = resolve;
  });
}

function pollKey() {
  return queue.length ? queue.shift() : null;
}

async function logView(options) {
  const file = options.file;
  const maxLines = options.lines || 80;
  const intervalMs = options.intervalMs || 400;
  let lastRendered = '';

  const draw = (force) => {
    let lines;
    try {
      const raw = fs.readFileSync(file, 'utf8').replace(/\r/g, '');
      const all = raw.split('\n');
      if (all.length && all[all.length - 1] === '') all.pop();
      lines = all.slice(-maxLines);
    } catch (err) {
      if (err && err.code === 'ENOENT') lines = [];
      else lines = [ui.style.red(`No se pudo leer el log: ${err.message}`)];
    }
    const out = [];
    if (options.title) out.push(ui.style.bold(ui.style.cyan(options.title)));
    if (options.subtitle) out.push(ui.style.dim(options.subtitle));
    out.push(ui.style.dim(`Archivo: ${file}`));
    out.push('');
    if (!lines.length) out.push(ui.style.dim('(esperando salida del proceso…)'));
    else out.push(...lines);
    out.push('');
    out.push(
      ui.style.dim(
        'Esc / q / Enter volver al menú   ·   los procesos siguen ejecutándose en segundo plano'
      )
    );
    const text = out.join('\n');
    if (!force && text === lastRendered) return;
    lastRendered = text;
    clear();
    process.stdout.write(text + '\n');
  };

  draw(true);
  let lastDraw = Date.now();
  for (;;) {
    let event;
    while ((event = pollKey())) {
      if (isAbortKey(event.key)) throw new Abort();
      const name = event.key && event.key.name;
      if (
        name === 'escape' ||
        name === 'enter' ||
        name === 'return' ||
        event.str === 'q' ||
        event.str === 'Q'
      ) {
        return;
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
    if (Date.now() - lastDraw >= intervalMs) {
      lastDraw = Date.now();
      draw(false);
    }
  }
}

function clear() {
  process.stdout.write('\x1b[H\x1b[2J');
}

function render(lines) {
  clear();
  process.stdout.write(lines.join('\n') + '\n');
}

function normalizeItems(items) {
  return items.map((item, index) => {
    if (typeof item === 'string') return { label: item, value: item, index };
    return { hint: '', disabled: false, ...item, index };
  });
}

function isAbortKey(key) {
  return Boolean(key && key.ctrl && (key.name === 'c' || key.name === 'C'));
}

async function select(options) {
  const items = normalizeItems(options.items || []);
  if (!items.length) return null;
  const enabledIndexes = items.filter((item) => !item.disabled).map((item) => item.index);
  if (!enabledIndexes.length) return null;

  let current = options.initialIndex !== undefined ? options.initialIndex : enabledIndexes[0];
  if (!enabledIndexes.includes(current)) current = enabledIndexes[0];

  const move = (delta) => {
    const pos = enabledIndexes.indexOf(current);
    const next = (pos + delta + enabledIndexes.length) % enabledIndexes.length;
    current = enabledIndexes[next];
  };

  const draw = () => {
    const lines = [];
    if (options.title) lines.push(ui.style.bold(ui.style.cyan(options.title)));
    if (options.subtitle) lines.push(ui.style.dim(options.subtitle));
    if (options.title || options.subtitle) lines.push('');
    for (const lineText of options.header || []) lines.push(lineText);
    if ((options.header || []).length) lines.push('');
    for (const item of items) {
      if (item.disabled) {
        lines.push('   ' + ui.style.gray(item.label));
        continue;
      }
      if (item.index === current) {
        const hint = item.hint ? '  ' + ui.style.dim(item.hint) : '';
        lines.push(ui.style.inverse(' ❯ ' + item.label + ' ') + hint);
      } else {
        const hint = item.hint ? '  ' + ui.style.gray(item.hint) : '';
        lines.push('   ' + item.label + hint);
      }
    }
    lines.push('');
    lines.push(ui.style.dim(options.footer || '↑/↓ mover   Enter elegir   Esc/0 volver'));
    render(lines);
  };

  draw();
  for (;;) {
    const { str, key } = await readKey();
    if (isAbortKey(key)) throw new Abort();
    const name = key.name;
    if (name === 'up' || name === 'k' || name === 'left') move(-1);
    else if (name === 'down' || name === 'j' || name === 'right') move(1);
    else if (name === 'home') current = enabledIndexes[0];
    else if (name === 'end') current = enabledIndexes[enabledIndexes.length - 1];
    else if (name === 'escape' || str === '0' || str === 'q') return null;
    else if (name === 'enter' || name === 'return' || str === ' ') {
      return items[current].value;
    } else if (/^[1-9]$/.test(str || '')) {
      const target = items[Number(str) - 1];
      if (target && !target.disabled) return target.value;
    }
    draw();
  }
}

async function text(options) {
  let buffer = '';
  let cursor = 0;
  let errorText = '';
  const def = options.default !== undefined && options.default !== null ? String(options.default) : undefined;
  const mask = Boolean(options.secret);

  const shownBuffer = () => {
    if (mask) {
      const visible = '•'.repeat(buffer.length);
      return visible.slice(0, cursor) + ui.style.cyan('│') + visible.slice(cursor);
    }
    return buffer.slice(0, cursor) + ui.style.cyan('│') + buffer.slice(cursor);
  };

  const draw = () => {
    const lines = [];
    if (options.title) lines.push(ui.style.bold(ui.style.cyan(options.title)));
    if (options.subtitle) lines.push(ui.style.dim(options.subtitle));
    if (options.title || options.subtitle) lines.push('');
    lines.push('  ' + ui.style.bold(options.label || 'Valor'));
    let promptLine = '  ' + ui.style.cyan('› ');
    if (buffer) promptLine += shownBuffer();
    else if (def !== undefined && def !== '') promptLine += ui.style.cyan('│') + ui.style.gray(' [' + def + ']');
    else promptLine += ui.style.cyan('│');
    lines.push(promptLine);
    if (errorText) {
      lines.push('');
      lines.push('  ' + ui.style.red('✖ ' + errorText));
    } else if (options.hint) {
      lines.push('');
      lines.push('  ' + ui.style.dim(options.hint));
    }
    lines.push('');
    lines.push(ui.style.dim('Enter confirmar   Esc cancelar   Ctrl+U borrar'));
    render(lines);
  };

  draw();
  for (;;) {
    const { str, key } = await readKey();
    if (isAbortKey(key)) throw new Abort();
    const name = key.name;
    if (name === 'escape') return undefined;
    if (name === 'enter' || name === 'return') {
      const raw = buffer === '' && def !== undefined ? def : buffer;
      const value = raw.trim();
      if (value === '') {
        if (options.allowEmpty) return '';
        errorText = 'Este valor es obligatorio.';
        draw();
        continue;
      }
      if (typeof options.validate === 'function') {
        const result = options.validate(value);
        if (result && result !== true) {
          errorText = typeof result === 'string' ? result : 'Valor inválido.';
          draw();
          continue;
        }
      }
      return value;
    }
    if (key.ctrl && (name === 'u' || name === 'U')) {
      buffer = '';
      cursor = 0;
      errorText = '';
    } else if (name === 'backspace') {
      if (cursor > 0) {
        buffer = buffer.slice(0, cursor - 1) + buffer.slice(cursor);
        cursor -= 1;
        errorText = '';
      }
    } else if (name === 'delete') {
      if (cursor < buffer.length) {
        buffer = buffer.slice(0, cursor) + buffer.slice(cursor + 1);
        errorText = '';
      }
    } else if (name === 'left') {
      if (cursor > 0) cursor -= 1;
    } else if (name === 'right') {
      if (cursor < buffer.length) cursor += 1;
    } else if (name === 'home') {
      cursor = 0;
    } else if (name === 'end') {
      cursor = buffer.length;
    } else if (str && !key.ctrl && !key.meta && str >= ' ' && name !== 'tab') {
      buffer = buffer.slice(0, cursor) + str + buffer.slice(cursor);
      cursor += str.length;
      errorText = '';
    }
    draw();
  }
}

async function confirm(options) {
  const yes = options.yes !== undefined ? String(options.yes) : 'Sí';
  const no = options.no !== undefined ? String(options.no) : 'No';
  const result = await select({
    title: options.title,
    subtitle: options.subtitle,
    header: options.header,
    items: [yes, no],
    initialIndex: options.default === false ? 1 : 0,
    footer: '←/→ o ↑/↓ elegir   Enter confirmar   Esc cancelar',
    horizontal: true,
  });
  if (result === null) return undefined;
  return result === yes;
}

async function pressEnter(options = {}) {
  const message = options.message || 'Presioná Enter para continuar';
  process.stdout.write('\n' + ui.style.dim('  ' + message) + '\n');
  for (;;) {
    const { key } = await readKey();
    if (isAbortKey(key)) throw new Abort();
    if (key.name === 'enter' || key.name === 'return' || key.name === 'escape') return;
  }
}

module.exports = {
  Abort,
  supportsRaw,
  start,
  stop,
  clear,
  render,
  readKey,
  pollKey,
  logView,
  select,
  text,
  confirm,
  pressEnter,
};
