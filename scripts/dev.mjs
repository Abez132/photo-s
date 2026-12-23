#!/usr/bin/env node
/**
 * Development runner: starts every component in one terminal with prefixed logs.
 *
 *   node scripts/dev.mjs                # all components
 *   node scripts/dev.mjs auth album     # only the named ones
 *
 * This is a convenience for local work. Docker Compose is the supported way to
 * run the system as separate containers (see docker-compose.yml).
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';

// Resolve the local tsx CLI so the runner works even when node_modules/.bin is
// not on PATH (Windows without a shell, CI containers).
const TSX_CLI = path.resolve('node_modules/tsx/dist/cli.mjs');

const COMPONENTS = [
  { name: 'auth', cmd: process.execPath, args: [TSX_CLI, 'services/auth/src/index.ts'] },
  { name: 'album', cmd: process.execPath, args: [TSX_CLI, 'services/album/src/index.ts'] },
  { name: 'upload', cmd: process.execPath, args: [TSX_CLI, 'services/upload/src/index.ts'] },
  { name: 'worker', cmd: process.execPath, args: [TSX_CLI, 'services/worker/src/index.ts'] },
  { name: 'notify', cmd: process.execPath, args: [TSX_CLI, 'services/notification/src/index.ts'] },
  { name: 'report', cmd: process.execPath, args: [TSX_CLI, 'services/report/src/index.ts'] },
  { name: 'payment', cmd: process.execPath, args: [TSX_CLI, 'services/payment/src/index.ts'] },
  { name: 'web', cmd: 'npm', args: ['run', 'dev', '-w', '@gallery/web'], shell: true },
];

if (!existsSync(TSX_CLI)) {
  console.error('tsx is not installed. Run `npm install` first.');
  process.exit(1);
}

const requested = process.argv.slice(2);
const targets = requested.length
  ? COMPONENTS.filter((component) => requested.includes(component.name))
  : COMPONENTS;

if (targets.length === 0) {
  console.error(`Unknown component. Choose from: ${COMPONENTS.map((c) => c.name).join(', ')}`);
  process.exit(1);
}

const colours = ['\x1b[36m', '\x1b[35m', '\x1b[33m', '\x1b[32m', '\x1b[34m', '\x1b[91m', '\x1b[96m', '\x1b[95m'];
const children = [];

targets.forEach((component, index) => {
  const colour = colours[index % colours.length];
  const child = spawn(component.cmd, component.args, {
    shell: component.shell ?? false,
    env: { ...process.env, FORCE_COLOR: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const prefix = `${colour}[${component.name}]\x1b[0m `;
  const forward = (stream, target) => {
    let buffer = '';
    stream.on('data', (chunk) => {
      buffer += chunk.toString();
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) target.write(`${prefix}${line}\n`);
    });
  };
  forward(child.stdout, process.stdout);
  forward(child.stderr, process.stderr);

  child.on('exit', (code) => {
    console.log(`${prefix}exited with code ${code}`);
  });

  children.push(child);
});

function shutdown(signal) {
  console.log(`\n[dev] ${signal} - stopping ${children.length} components`);
  for (const child of children) {
    if (!child.killed) child.kill();
  }
  setTimeout(() => process.exit(0), 300);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
