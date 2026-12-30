// Sagor runs this once, himself, in a terminal. Nothing is saved to disk or shown to the AI.
import { createInterface } from 'node:readline';
import { spawnSync } from 'node:child_process';
import { BACKEND, die } from './lib.mjs';
if (!process.stdin.isTTY) die('নিজে Terminal-এ চালাও');
const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
let hide = false;
const write = rl._writeToOutput.bind(rl);
rl._writeToOutput = (s) => { if (!hide) write(s); };
const ask = (q) => new Promise((done) => { hide = false; rl.question(q, (a) => { hide = false; process.stdout.write('\n'); done(a.trim()); }); hide = true; });
const DATABASE_URL = await ask('Supabase Session pooler URL (লেখা দেখা যাবে না): ');
const FIRST_ADMIN_PHONE = await ask('Admin ফোন (+880...): ');
const FIRST_ADMIN_PASSWORD = await ask('Admin password (কমপক্ষে ১০ অক্ষর): ');
rl.close();
if (!DATABASE_URL.includes(':5432/')) die('URL-এ port 5432 থাকতে হবে');
if (!/^\+\d{8,15}$/.test(FIRST_ADMIN_PHONE) || FIRST_ADMIN_PASSWORD.length < 10) die('ফোন বা password ঠিক নেই');
const r = spawnSync('npm run seed:production', { cwd: BACKEND, shell: true, stdio: 'inherit', env: { ...process.env, DATABASE_URL, FIRST_ADMIN_PHONE, FIRST_ADMIN_PASSWORD } });
process.exit(r.status ?? 1);
