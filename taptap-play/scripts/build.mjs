import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { transformTargetHtml } from '../../../_system/studio/viteTargetPlugin.mjs';

const appRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = resolve(appRoot, '..');
const distDir = join(appRoot, 'dist');

const html = transformTargetHtml(readFileSync(join(repoRoot, 'index.html'), 'utf8'), {
  target: 'taptap',
  entrySrc: './src/main.ts',
  injectFeedAnchor: true,
  i18nScript: './xd-i18n.js',
});
writeFileSync(join(appRoot, 'index.html'), html);

const linkFile = join(distDir, '.taptap-play.json');
const savedLink = existsSync(linkFile) ? readFileSync(linkFile) : null;

rmSync(distDir, { recursive: true, force: true });
execFileSync('npx', ['vite', 'build'], {
  cwd: repoRoot,
  env: { ...process.env, PLAYSHIP_TARGET: 'taptap' },
  stdio: 'inherit',
});
if (savedLink) writeFileSync(linkFile, savedLink);

const localesOut = join(distDir, 'locales');
mkdirSync(localesOut, { recursive: true });
copyFileSync(join(appRoot, 'game.json'), join(distDir, 'game.json'));
copyFileSync(join(appRoot, 'cover.webp'), join(distDir, 'cover.webp'));
copyFileSync(join(appRoot, 'xd-i18n.js'), join(distDir, 'xd-i18n.js'));
copyFileSync(join(appRoot, 'locales', 'zh-CN.json'), join(localesOut, 'zh-CN.json'));
copyFileSync(join(appRoot, 'locales', 'en.json'), join(localesOut, 'en.json'));
console.log(`pig-highway taptap-play build ok: ${distDir}`);
