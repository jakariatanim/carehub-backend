// Prepare this PC to run the app (after Phase 0 is merged). Safe to re-run.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import { REPOS, die } from './lib.mjs';
const { backend, frontend } = REPOS;
if (!existsSync(join(backend, 'package.json')) || !existsSync(join(frontend, 'package.json'))) die('আগে Phase 0 শেষ হতে হবে, তারপর sync করো');
const make = (from, to, edit = (s) => s) => { if (!existsSync(to)) writeFileSync(to, edit(readFileSync(from, 'utf8'))); };
make(join(backend, '.env.example'), join(backend, '.env'), (s) => s.replace(/change-me[\w-]*chars[\w-]*/g, () => randomBytes(32).toString('hex')));
make(join(frontend, '.env.example'), join(frontend, '.env.local'));
const run = (cmd, cwd) => { console.log('> ' + cmd); if (spawnSync(cmd, { cwd, shell: true, stdio: 'inherit' }).status !== 0) die(`থেমে গেছে: ${cmd}`); };
run('npm ci', backend);
run('npm ci', frontend);
run('docker compose up -d --wait postgres', backend);
run('npm run db:setup', backend);
console.log('✅ এই PC তৈরি। অ্যাপ চালাতে দুই folder-এ: npm run dev');
