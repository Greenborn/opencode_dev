'use strict';

const CODES = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  italic: '\x1b[3m',
  underline: '\x1b[4m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m',
  gray: '\x1b[90m',
  inverse: '\x1b[7m',
};

let enabled = true;

function detectColor(stream = process.stdout) {
  if (process.env.NO_COLOR !== undefined && process.env.NO_COLOR !== '') return false;
  if (process.env.CLI_FORCE_COLOR === '1' || process.env.FORCE_COLOR === '1') return true;
  if (process.env.FORCE_COLOR === '0') return false;
  return Boolean(stream && stream.isTTY);
}

function configure({ color, stream } = {}) {
  enabled = color === undefined ? detectColor(stream) : Boolean(color);
}

function isEnabled() {
  return enabled;
}

function paint(code, text) {
  if (!enabled) return String(text);
  return `${CODES[code] || ''}${text}${CODES.reset}`;
}

const style = {
  bold: (t) => paint('bold', t),
  dim: (t) => paint('dim', t),
  italic: (t) => paint('italic', t),
  underline: (t) => paint('underline', t),
  red: (t) => paint('red', t),
  green: (t) => paint('green', t),
  yellow: (t) => paint('yellow', t),
  blue: (t) => paint('blue', t),
  magenta: (t) => paint('magenta', t),
  cyan: (t) => paint('cyan', t),
  gray: (t) => paint('gray', t),
  inverse: (t) => paint('inverse', t),
};

const ANSI_RE = /\x1b\[[0-9;]*[A-Za-z]/g;

function stripAnsi(text) {
  return String(text).replace(ANSI_RE, '');
}

function visibleLength(text) {
  return stripAnsi(text).length;
}

function pad(text, width, align = 'left') {
  const value = String(text);
  const gap = Math.max(0, width - visibleLength(value));
  if (align === 'right') return ' '.repeat(gap) + value;
  if (align === 'center') {
    const left = Math.floor(gap / 2);
    return ' '.repeat(left) + value + ' '.repeat(gap - left);
  }
  return value + ' '.repeat(gap);
}

function line(text = '') {
  process.stdout.write(text + '\n');
}

function blank() {
  process.stdout.write('\n');
}

function banner(title, subtitle) {
  const inner = Math.max(
    visibleLength(title) + 4,
    subtitle ? visibleLength(subtitle) + 4 : 0,
    48
  );
  const top = '╭' + '─'.repeat(inner) + '╮';
  const bottom = '╰' + '─'.repeat(inner) + '╯';
  line(style.cyan(top));
  line(style.cyan('│') + '  ' + style.bold(title) + ' '.repeat(Math.max(0, inner - visibleLength(title) - 2)) + style.cyan('│'));
  if (subtitle) {
    line(style.cyan('│') + '  ' + style.dim(subtitle) + ' '.repeat(Math.max(0, inner - visibleLength(subtitle) - 2)) + style.cyan('│'));
  }
  line(style.cyan(bottom));
}

function section(title) {
  line('');
  line(style.bold(style.cyan(title)));
}

function success(message) {
  line(style.green('✔ ') + message);
}

function warn(message) {
  line(style.yellow('⚠ ') + message);
}

function info(message) {
  line(style.cyan('ℹ ') + message);
}

function error(message) {
  line(style.red('✖ ') + message);
}

function badge(state) {
  const text = String(state || '').toLowerCase();
  const active = ['activa', 'activo', 'corriendo', 'running', 'sí', 'si', 'true', 'on'].includes(text);
  const inactive = ['detenida', 'detenido', 'stopped', 'no', 'false', 'off'].includes(text);
  if (active) return style.green('● ') + style.green(state);
  if (inactive) return style.gray('○ ') + style.gray(state);
  if (text === 'error') return style.red('✖ ') + style.red(state);
  return state;
}

function table(headers, rows, options = {}) {
  if (!rows || rows.length === 0) {
    line(style.dim('(sin resultados)'));
    return;
  }
  const align = options.align || [];
  const widths = headers.map((header, i) => {
    const cells = rows.map((row) => visibleLength(row[i] ?? ''));
    return Math.max(visibleLength(header), ...cells);
  });
  const headerLine = headers
    .map((header, i) => pad(style.bold(header), widths[i], align[i]))
    .join('  ')
    .replace(/\s+$/, '');
  line(style.cyan('  ') + headerLine);
  line(style.cyan('  ') + style.gray(widths.map((width) => '─'.repeat(width)).join('  ')));
  for (const row of rows) {
    const cells = row.map((cell, i) => pad(cell ?? '', widths[i], align[i]));
    line(style.cyan('  ') + cells.join('  ').replace(/\s+$/, ''));
  }
}

function keyValue(entries, options = {}) {
  const rows = entries.filter(Boolean);
  if (!rows.length) return;
  const width = Math.max(...rows.map(([key]) => visibleLength(key)));
  for (const [key, value] of rows) {
    line('  ' + style.dim(pad(key, width)) + '  ' + value);
  }
  if (options.blank !== false) blank();
}

function highlight(value) {
  return style.bold(style.cyan(value));
}

function url(value) {
  return style.bold(style.blue(value));
}

function nextStep(command) {
  line(style.dim('  → ') + style.cyan(command));
}

module.exports = {
  configure,
  detectColor,
  isEnabled,
  style,
  stripAnsi,
  visibleLength,
  pad,
  line,
  blank,
  banner,
  section,
  success,
  warn,
  info,
  error,
  badge,
  table,
  keyValue,
  highlight,
  url,
  nextStep,
};
