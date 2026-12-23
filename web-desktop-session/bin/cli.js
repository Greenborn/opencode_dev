#!/usr/bin/env node
'use strict';

const C = require('../lib/emu/common');
const ui = require('../lib/cli/ui');
const { run } = require('../lib/cli/commands');

run(process.argv.slice(2)).catch((err) => {
  if (err instanceof C.EmuError) {
    process.stderr.write((ui.isEnabled() ? ui.style.red('error: ') : 'error: ') + err.message + '\n');
  } else {
    process.stderr.write(
      'error inesperado: ' + (err && err.stack ? err.stack : String(err)) + '\n'
    );
  }
  process.exitCode = 1;
});
