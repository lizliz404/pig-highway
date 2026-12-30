import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { transformTargetHtml } from '../../../_system/studio/viteTargetPlugin.mjs';

const appRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = resolve(appRoot, '..');
const distDir = join(appRoot, 'dist');

const html = transformTargetHtml(readFileSync(join(repoRoot, 'index.html'), 'utf8'), {
  target: 'toy',
  entrySrc: './src/main.ts',
});
writeFileSync(join(appRoot, 'index.html'), html);

rmSync(distDir, { recursive: true, force: true });
execFileSync('npx', ['vite', 'build'], {
  cwd: repoRoot,
  env: { ...process.env, PLAYSHIP_TARGET: 'toy' },
  stdio: 'inherit',
});
console.log(`pig-highway bilibili-toy build ok: ${distDir}`);
