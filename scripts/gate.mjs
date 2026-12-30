// Phase gate. Prints only what matters to save agent quota.
import { existsSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { REPOS, git } from './lib.mjs';
let failed = 0;
const report = (pass, label, detail = '') => { console.log(`${pass ? 'PASS' : 'FAIL'} ${label}`); if (!pass) { failed++; if (detail) console.log(detail); } };
const envFile = join(REPOS.backend, '.env');
const envText = (process.env.DATABASE_URL || '') + (existsSync(envFile) ? readFileSync(envFile, 'utf8') : '');
const live = /^(?!\s*#).*supabase/im.test(envText);
report(!live, 'local database only (Supabase নয়)');
for (const [name, dir] of Object.entries(REPOS)) {
  const pj = join(dir, 'package.json');
  const scripts = existsSync(pj) ? JSON.parse(readFileSync(pj, 'utf8')).scripts || {} : {};
  for (const s of ['typecheck', 'lint', 'test', 'build']) {
    if (s === 'test' && live) continue;
    if (!scripts[s]) { report(false, `${name} ${s} (script নেই)`); continue; }
    const r = spawnSync(`npm run ${s}`, { cwd: dir, shell: true, encoding: 'utf8', maxBuffer: 2e7 });
    report(r.status === 0, `${name} ${s}`, ((r.stdout || '') + (r.stderr || '')).split('\n').slice(-30).join('\n'));
  }
  const files = git(dir, 'ls-files', '-co', '--exclude-standard', '-z').split('\0').filter((x) => x && existsSync(join(dir, x)));
  const bad = files.filter((x) => (/\.(tsx?|jsx?)$/.test(x) && !x.startsWith('scripts/') && readFileSync(join(dir, x), 'utf8').includes('dangerouslySetInnerHTML'))
    || (x.endsWith('.sh') && readFileSync(join(dir, x), 'utf8').includes('\r'))
    || (/(^|\/)\.env(\.[^/]*)?$/.test(x) && !x.endsWith('.env.example')));
  report(!bad.length, `${name} XSS / LF / secret scan`, bad.join('\n'));
}
console.log(failed ? `\n❌ GATE FAIL (${failed})` : '\n✅ GATE PASS (এরপর security ও UI checklist যাচাই)');
process.exit(failed ? 1 : 0);
