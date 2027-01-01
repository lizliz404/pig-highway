import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const cgDir = resolve(scriptDir, '..');
const gameRoot = resolve(cgDir, '..');
const distDir = join(cgDir, 'dist');
const studioPluginPath = resolve(gameRoot, '../_system/studio/viteTargetPlugin.mjs');
const { transformTargetHtml, stripJunkFiles } = await import(pathToFileURL(studioPluginPath).href);

const SDK_BOOTSTRAP = `<script>(function(){var s=window.CrazyGames&&window.CrazyGames.SDK;if(!s||typeof s.init!=='function')return;s.init().then(function(){if(s.environment!=='crazygames'&&s.environment!=='local')return;try{s.game&&s.game.loadingStop&&s.game.loadingStop();}catch(e){}var started=false;var start=function(){if(started)return;started=true;try{s.game&&s.game.gameplayStart&&s.game.gameplayStart();}catch(e){}};window.addEventListener('pointerdown',start,{once:true,passive:true});window.addEventListener('keydown',start,{once:true,passive:true});}).catch(function(){});})();</script>`;

execFileSync(
  process.execPath,
  [join(gameRoot, 'node_modules/vite/bin/vite.js'), 'build', '--base=./', '--outDir', 'crazygames/dist', '--emptyOutDir'],
  { cwd: gameRoot, stdio: 'inherit' },
);

const indexPath = join(distDir, 'index.html');
if (!existsSync(indexPath)) {
  throw new Error(`Missing built index.html at ${indexPath}`);
}

const rawHtml = readFileSync(indexPath, 'utf8');
const transformed = transformTargetHtml(rawHtml, {
  target: 'crazygames',
  disableExternalShare: false,
  extraBodyEnd: [SDK_BOOTSTRAP],
});
writeFileSync(indexPath, transformed, 'utf8');
stripJunkFiles(distDir, ['card-pig-highway.webp', 'manifest.webmanifest', 'sw.js', 'og-image.png', 'og-share.jpg']);
console.log(`Built CrazyGames bundle: ${distDir}`);
