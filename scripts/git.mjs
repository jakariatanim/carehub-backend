// start <n> | save "msg" [--shared] | update | sync | status
import { existsSync, readFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { BACKEND, REPOS, git, ok, die, role } from './lib.mjs';
import { copyRules } from './rules.mjs';
const [cmd, arg] = process.argv.slice(2);
const me = role();
const repos = Object.entries(REPOS).filter(([, p]) => existsSync(p + '/.git'));
if (repos.length !== 2) die('দুটি repo পাশাপাশি থাকতে হবে: carehub-backend ও carehub-frontend');
const dirty = (p) => git(p, 'status', '--porcelain') !== '';
const run = (p, env, ...a) => execFileSync('git', a, { cwd: p, stdio: 'inherit', env: { ...process.env, ...env } });
const branchOf = (p) => git(p, 'rev-parse', '--abbrev-ref', 'HEAD');

function preflight(n) {
  if (n === 0 && me !== 'zakaria') die('Phase 0 শুধু জাকারিয়া করবে');
  if (n > 0 && !ok(REPOS.backend, 'cat-file', '-e', 'origin/main:packages/db/prisma/schema.prisma'))
    die('Phase 0 এখনো main-এ merge হয়নি। জাকারিয়ার PR merge হওয়া পর্যন্ত অপেক্ষা করো।');
  for (const [name, p] of repos) {
    const open = git(p, 'branch', '--list', `${me}/phase-*`, '--no-merged', 'origin/main', '--format=%(refname:short)')
      .split('\n').filter((b) => b && b !== `${me}/phase-${n}`);
    if (open.length) die(`${name}: আগের কাজের PR merge হয়নি (${open.join(', ')})`);
  }
  // progress as merged on main
  const text = git(REPOS.backend, 'show', `origin/main:PROGRESS_${me.toUpperCase()}.md`);
  for (const section of text.split(/^## /m).slice(1)) {
    const m = section.match(/^Phase (\d+)/);
    if (m && +m[1] < n && section.includes('- [ ]')) die(`Phase ${m[1]}-এ এখনো টিক বাকি। শেষ করো, অথবা তোমার অনুমতিতে [~] দিয়ে পিছিয়ে দাও।`);
  }
}

try {
  if (cmd === 'start' || cmd === 'sync') {
    if (cmd === 'start' && !/^\d+$/.test(arg || '')) die('phase নম্বর দাও, যেমন: start 1');
    for (const [n, p] of repos) if (dirty(p)) die(`${n}-এ unsaved কাজ আছে। আগে save করো।`);
    for (const [, p] of repos) run(p, {}, 'fetch', 'origin');
    if (cmd === 'start') preflight(+arg);
    for (const [, p] of repos) {
      run(p, {}, 'switch', 'main'); run(p, {}, 'pull', '--ff-only');
      if (cmd === 'start') {
        const b = `${me}/phase-${arg}`;
        const exists = ok(p, 'rev-parse', '--verify', '-q', b);
        if (exists && !ok(p, 'merge-base', '--is-ancestor', b, 'main')) { run(p, {}, 'switch', b); run(p, {}, 'merge', '--no-edit', 'main'); }
        else run(p, {}, 'switch', '-C', b);
      }
    }
    copyRules();
  } else if (cmd === 'save') {
    if (!arg) die('একটা ছোট message দাও');
    const env = process.argv.includes('--shared') ? { CAREHUB_SHARED: '1' } : {};
    for (const [n, p] of repos) {
      const b = branchOf(p);
      if (!b.startsWith(me + '/')) die(`${n} এখন "${b}" branch-এ। আগে start <phase> চালাও।`);
    }
    // check BOTH repos before committing either one
    for (const [, p] of repos) {
      if (!dirty(p)) continue;
      run(p, {}, 'add', '-A');
      const r = spawnSync(process.execPath, [join(BACKEND, 'scripts', 'guard.mjs'), 'commit'], { cwd: p, stdio: 'inherit', env: { ...process.env, ...env } });
      if (r.status !== 0) process.exit(1);
    }
    for (const [n, p] of repos) {
      const b = branchOf(p);
      if (dirty(p)) run(p, env, 'commit', '-m', arg);
      if (git(p, 'rev-list', '--count', 'origin/main..HEAD') === '0') continue;
      run(p, {}, 'push', '-u', 'origin', 'HEAD');
      const url = git(p, 'remote', 'get-url', 'origin').replace(/^git@github\.com:/, 'https://github.com/').replace(/\.git$/, '');
      console.log(`\n✅ ${n} PR লিংক: ${url}/compare/main...${b}?expand=1`);
    }
  } else if (cmd === 'update') {
    for (const [, p] of repos) { run(p, {}, 'fetch', 'origin'); run(p, {}, 'merge', '--no-edit', 'origin/main'); }
  } else if (cmd === 'status') {
    for (const [n, p] of repos) console.log(`${n}: ${branchOf(p)} ${dirty(p) ? '(unsaved)' : '(clean)'}`);
  } else die('commands: start <n> | save "msg" | update | sync | status');
} catch (e) { die(`git থেমে গেছে (উপরের লেখাটা দেখো): ${e.message.split('\n')[0]}`); }
