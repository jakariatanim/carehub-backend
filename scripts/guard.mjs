// Git hook guard (Windows + Linux). Usage: guard.mjs commit | push
import { readFileSync } from 'node:fs';
import { BACKEND, git, ok, die, role } from './lib.mjs';
const top = git(process.cwd(), 'rev-parse', '--show-toplevel');
const g = (...a) => git(top, ...a);

if (process.argv[2] === 'push') {
  for (const line of readFileSync(0, 'utf8').split('\n').filter(Boolean)) {
    const [, local, ref, remote] = line.trim().split(/\s+/);
    const zero = (s) => /^0+$/.test(s);
    if (ref === 'refs/heads/main' && !zero(remote)) die('main-এ সরাসরি push নিষেধ। GitHub-এ Pull Request খোলো।');
    if (!zero(remote) && !zero(local) && !ok(top, 'merge-base', '--is-ancestor', remote, local))
      die('force push নিষেধ।');
  }
  process.exit(0);
}

const me = role();
const hasHead = ok(top, 'rev-parse', '--verify', '-q', 'HEAD');
const merging = ok(top, 'rev-parse', '--verify', '-q', 'MERGE_HEAD');
const list = (...a) => g('diff', '--cached', '--name-only', '--no-renames', '-z', ...a).split('\0').filter(Boolean);
const staged = list();

for (const f of staged) {
  if ((/(^|\/)\.env(\.[^/]*)?$/.test(f) && !f.endsWith('.env.example')) || f.endsWith('.my-role.local'))
    die(`গোপন ফাইল commit করা যাবে না: ${f}`);
}
for (const f of list('--diff-filter=AM')) {
  if (/\.(tsx?|jsx?)$/.test(f) && g('show', ':' + f).includes('dangerouslySetInnerHTML') && !f.startsWith('scripts/'))
    die(`XSS ঝুঁকি: dangerouslySetInnerHTML পাওয়া গেছে: ${f}`);
  if (/postgres(ql)?:\/\/[^\s'"]+:[^\s'"]+@[^\s'"]*supabase/i.test(g('show', ':' + f)))
    die(`Live database-এর password ফাইলে আছে: ${f}`);
  if (f.endsWith('.sh') && g('show', ':' + f).includes('\r')) die(`CRLF line ending: ${f} (LF করতে হবে)`);
}

if (!hasHead) process.exit(0); // first bootstrap commit only
const branch = ok(top, 'symbolic-ref', '-q', 'HEAD') ? g('symbolic-ref', '--short', 'HEAD') : '(detached)';
if (!new RegExp(`^${me}/phase-\\d`).test(branch)) die(`ভুল branch "${branch}"। চালাও: node carehub-backend/scripts/git.mjs start <phase>`);
if (branch === 'zakaria/phase-0') process.exit(0);

const repo = top.replace(/\\/g, '/').endsWith('carehub-frontend') ? 'frontend' : 'backend';
const map = JSON.parse(readFileSync(`${BACKEND}/scripts/ownership.json`, 'utf8'))[repo];
const mine = merging && ok(top, 'merge-base', '--is-ancestor', 'MERGE_HEAD', 'origin/main') ? list('MERGE_HEAD') : staged;
for (const f of mine) {
  let bestLen = 0;
  const winners = new Set();
  for (const who of ['zakaria', 'sagor']) {
    for (const p of map[who]) {
      if (f === p || (p.endsWith('/') && f.startsWith(p))) {
        if (p.length > bestLen) { bestLen = p.length; winners.clear(); winners.add(who); }
        else if (p.length === bestLen) winners.add(who);
      }
    }
  }
  if (winners.has(me)) continue;
  if (winners.size === 0 && process.env.CAREHUB_SHARED === '1') continue;
  const o = winners.size === 0 ? 'shared' : [...winners][0];
  die(o === 'shared' ? `শেয়ার্ড (locked) ফাইল: ${f}। দুজনে রাজি হলে --shared দিয়ে save করো।` : `এটা ${o}-এর ফাইল: ${f}`);
}
