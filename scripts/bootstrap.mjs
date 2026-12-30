// Zakaria only, once: bootstrap.mjs <backend-repo-url> <frontend-repo-url>
import { existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { REPOS, git, ok, die, role } from './lib.mjs';
const [b, f] = process.argv.slice(2);
if (role() !== 'zakaria') die('প্রথম push শুধু জাকারিয়া করবে');
if (!b?.includes('carehub-backend') || !f?.includes('carehub-frontend')) die('আগে backend URL, তারপর frontend URL দাও');
for (const [name, p] of Object.entries(REPOS)) {
  const url = name === 'backend' ? b : f;
  if (!existsSync(p + '/.git')) git(p, 'init', '-b', 'main');
  git(p, 'config', 'core.hooksPath', '.githooks');
  if (!ok(p, 'rev-parse', '--verify', '-q', 'HEAD')) {
    git(p, 'add', '-A');
    for (const x of ['.githooks/pre-commit', '.githooks/pre-push', ...(name === 'backend' ? ['entrypoint.sh'] : [])]) git(p, 'update-index', '--chmod=+x', x);
    git(p, 'commit', '-m', 'chore: add CareHub harness');
  }
  git(p, 'remote', ok(p, 'remote', 'get-url', 'origin') ? 'set-url' : 'add', 'origin', url);
  execFileSync('git', ['push', '-u', 'origin', 'main'], { cwd: p, stdio: 'inherit' });
}
console.log('✅ দুটি repo-তে প্রথম push শেষ');
