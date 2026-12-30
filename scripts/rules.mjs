import { cpSync } from 'node:fs';
import { join } from 'node:path';
import { BACKEND, WORKSPACE } from './lib.mjs';
export function copyRules() {
  cpSync(join(BACKEND, '.agents'), join(WORKSPACE, '.agents'), { recursive: true });
  cpSync(join(BACKEND, 'docs', 'AGENTS.workspace.md'), join(WORKSPACE, 'AGENTS.md'));
}
