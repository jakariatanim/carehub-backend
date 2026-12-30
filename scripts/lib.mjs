import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
export const BACKEND = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const WORKSPACE = resolve(BACKEND, '..');
export const REPOS = { backend: BACKEND, frontend: join(WORKSPACE, 'carehub-frontend') };
export const git = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
export const ok = (cwd, ...a) => { try { git(cwd, ...a); return true; } catch { return false; } };
export function die(msg) { console.error('\n⛔ CareHub: ' + msg + '\n'); process.exit(1); }
export function role() {
  const f = join(WORKSPACE, '.my-role.local');
  const r = existsSync(f) ? readFileSync(f, 'utf8').trim() : '';
  if (!['zakaria', 'sagor'].includes(r)) die('role সেট করা নেই। চালাও: node carehub-backend/scripts/setup.mjs zakaria|sagor');
  return r;
}
