import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { REPOS, WORKSPACE, git, ok, die } from './lib.mjs';
import { copyRules } from './rules.mjs';
const who = (process.argv[2] || '').toLowerCase();
if (!['zakaria', 'sagor'].includes(who)) die('ব্যবহার: node carehub-backend/scripts/setup.mjs zakaria|sagor');
if (+process.versions.node.split('.')[0] < 20) die('Node.js 20 বা নতুন লাগবে');
const f = join(WORKSPACE, '.my-role.local');
if (existsSync(f) && readFileSync(f, 'utf8').trim() !== who && !process.argv.includes('--force')) die('এই PC-তে অন্য role সেভ করা আছে');
writeFileSync(f, who + '\n');
copyRules();
for (const [name, p] of Object.entries(REPOS)) {
  if (!existsSync(p)) die(`${name} folder নেই: ${p}`);
  for (const h of ['pre-commit', 'pre-push']) chmodSync(join(p, '.githooks', h), 0o755);
  if (existsSync(join(p, '.git'))) git(p, 'config', 'core.hooksPath', '.githooks');
}
if (!ok(WORKSPACE, 'config', '--global', 'user.name') || !ok(WORKSPACE, 'config', '--global', 'user.email'))
  console.log('⚠️ Git নাম/ইমেইল সেট নেই (START_HERE ধাপ ৩ দেখো)');
console.log(`✅ setup শেষ। role: ${who}`);
