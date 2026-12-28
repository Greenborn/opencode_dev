import test from 'node:test';
import assert from 'node:assert/strict';
import { nombreCompleto } from '../src/metricas.js';

test('completa los nombres recortados a 15 caracteres', () => {
  assert.equal(nombreCompleto('chrome_crashpad', '/opt/chrome/chrome_crashpad_handler\0--x=/a/b\0'), 'chrome_crashpad_handler');
  assert.equal(nombreCompleto('gnome-terminal-', '/usr/libexec/gnome-terminal-server\0'), 'gnome-terminal-server');
  assert.equal(nombreCompleto('servidor-de-col', 'python3\0/srv/servidor-de-colas.py\0'), 'servidor-de-colas.py');
  assert.equal(nombreCompleto('PM2 v5.3.0: God', 'PM2 v5.3.0: God Daemon (/root/.pm2)\0'), 'PM2 v5.3.0: God Daemon (/root/.pm2)');
});

test('conserva comm si es corto o la línea de comandos no coincide', () => {
  assert.equal(nombreCompleto('node', '/usr/bin/node\0app.js\0'), 'node');
  assert.equal(nombreCompleto('kworker/0:1-eve', ''), 'kworker/0:1-eve');
});
