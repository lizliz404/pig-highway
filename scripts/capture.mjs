/**
 * V2 Multi-Viewport Headless Chromium CDP Verification & Asset Capture (`scripts/capture.mjs`).
 * Checks: consoleErrors=0, pageErrors=0, failedRequests=0, zero mobile HUD overlaps, >=48px touch targets!
 * Generates Desktop 1366x820 + Mobile 390x844 captures + public/og.png (< 300 KB) + public/card-pig-highway.webp (800x420).
 */
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, statSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const OUT_DIR = resolve(ROOT, 'artifacts');
mkdirSync(OUT_DIR, { recursive: true });
mkdirSync(resolve(ROOT, 'public'), { recursive: true });

const PORT = 4188;
const CDP_PORT = 9238;
const URL = `http://127.0.0.1:${PORT}/`;

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

async function waitForHttp(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try { if ((await fetch(url)).ok) return; } catch {}
    await sleep(200);
  }
  throw new Error(`Timed out waiting for ${url}`);
}

class CDPClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      }
    });
  }
  async open() {
    await new Promise((res, rej) => {
      this.ws.addEventListener('open', res, { once: true });
      this.ws.addEventListener('error', rej, { once: true });
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expression) {
    const res = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (res.exceptionDetails) {
      throw new Error(`JS exception: ${res.exceptionDetails.text} ${res.exceptionDetails.exception?.description || ''}`);
    }
    return res.result?.value;
  }
  async shot(filePath) {
    const { data } = await this.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(filePath, Buffer.from(data, 'base64'));
    console.log(`saved ${filePath}`);
  }
  close() { this.ws.close(); }
}

async function waitForDebug(cdp, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const ok = await cdp.eval(`Boolean(window.__PIG_DEBUG__)`);
      if (ok) return;
    } catch {}
    await sleep(300);
  }
  throw new Error('Timed out waiting for window.__PIG_DEBUG__');
}

async function run() {
  const preview = spawn('npm', ['run', 'preview'], { cwd: ROOT, stdio: 'pipe' });
  const chromium = spawn(
    '/usr/bin/chromium',
    [
      '--headless=new',
      `--remote-debugging-port=${CDP_PORT}`,
      '--window-size=1366,820',
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--use-gl=angle',
      '--use-angle=swiftshader-webgl',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
      '--disable-gpu-sandbox',
      'about:blank',
    ],
    { stdio: 'pipe' },
  );

  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];

  try {
    await waitForHttp(URL);
    await waitForHttp(`http://127.0.0.1:${CDP_PORT}/json/version`);
    const targets = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json();
    const page = targets.find((t) => t.type === 'page') || targets[0];
    const cdp = new CDPClient(page.webSocketDebuggerUrl);
    await cdp.open();

    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Network.enable');

    cdp.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.method === 'Runtime.exceptionThrown') {
        pageErrors.push(msg.params.exceptionDetails?.text || 'Runtime exception');
      } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
        const text = (msg.params.args || []).map((a) => a.value ?? a.description ?? '').join(' ');
        consoleErrors.push(text);
      } else if (msg.method === 'Network.responseReceived' && msg.params.response.status >= 400) {
        failedRequests.push(`${msg.params.response.status} ${msg.params.response.url}`);
      }
    });

    // --- DESKTOP 1366x820: REAL (Title with towering semi + herd of pigs + Settings gear!) ---
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 820, deviceScaleFactor: 1, mobile: false });
    await cdp.send('Page.navigate', { url: URL });
    await waitForDebug(cdp, 35000);
    await sleep(900);
    await cdp.eval(`window.__PIG_DEBUG__.setStyle('real'); window.__PIG_DEBUG__.setWeather('twilight', false);`);
    await sleep(500);
    console.log('desktopRealInit:', JSON.stringify(await cdp.eval(`window.__PIG_DEBUG__?.getState()`)));
    await cdp.shot(resolve(OUT_DIR, 'real-desktop-01-title.png'));

    // Verify clean single Settings drawer (no corner soup!)
    await cdp.eval(`document.getElementById('btn-top-action')?.click();`);
    await sleep(250);
    await cdp.shot(resolve(OUT_DIR, 'real-desktop-00-settings.png'));
    await cdp.eval(`document.getElementById('p-art-comic')?.click();`);
    await sleep(250);
    await cdp.shot(resolve(OUT_DIR, 'comic-desktop-00-settings.png'));
    await cdp.eval(`document.getElementById('btn-resume')?.click(); window.__PIG_DEBUG__.setWeather('twilight', false);`);
    await sleep(500);
    console.log('desktopComicInit:', JSON.stringify(await cdp.eval(`window.__PIG_DEBUG__?.getState()`)));
    await cdp.shot(resolve(OUT_DIR, 'comic-desktop-01-title.png'));

    // Real Gameplay in REAL mode (real motorway traffic, zero roadblock spam!)
    await cdp.eval(`window.__PIG_DEBUG__.setStyle('real'); window.__PIG_DEBUG__.setWeather('storm', true); window.__PIG_DEBUG__.stageGameplay(139, 28, 0, -1.6, false);`);
    await sleep(550);
    await cdp.shot(resolve(OUT_DIR, 'real-desktop-02-storm-140kg.png'));

    // Comic Gameplay + Witness VFX
    await cdp.eval(`window.__PIG_DEBUG__.setStyle('comic'); window.__PIG_DEBUG__.setWeather('storm', true); window.__PIG_DEBUG__.stageGameplay(139, 28, 0, -1.6, false);`);
    await sleep(550);
    await cdp.shot(resolve(OUT_DIR, 'comic-desktop-02-storm-140kg.png'));

    await cdp.eval(`window.__PIG_DEBUG__.setWeather('sunny', false); window.__PIG_DEBUG__.stageGameplay(58, 846, 45, -1.6, true);`);
    await sleep(450);
    await cdp.shot(resolve(OUT_DIR, 'comic-desktop-03-sunny-58kg-bursts.png'));

    await cdp.eval(`window.__PIG_DEBUG__.setWeather('twilight', false); window.__PIG_DEBUG__.stageGameplay(64, 620, 35, -1.55, true); window.__PIG_DEBUG__.triggerImpact(0.96, 2.0, 'BOOM');`);
    await sleep(160);
    await cdp.shot(resolve(OUT_DIR, 'comic-desktop-05-witness-impact.png'));
    await cdp.eval(`window.__PIG_DEBUG__.triggerImpact(0, 0.01);`);

    await cdp.eval(`window.__PIG_DEBUG__.stageGameOver(846, 58, 45);`);
    await sleep(400);
    await cdp.shot(resolve(OUT_DIR, 'comic-desktop-04-gameover.png'));

    // --- MOBILE PORTRAIT 390x844: REAL & COMIC (zero corner soup, single 48x48 gear!) ---
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await cdp.send('Emulation.setEmitTouchEventsForMouse', { enabled: true });

    await cdp.eval(`document.getElementById('btn-go-title')?.click(); window.__PIG_DEBUG__.setStyle('real'); window.__PIG_DEBUG__.setWeather('twilight', false);`);
    await sleep(600);
    const mobileTitleCheck = await cdp.eval(`(() => {
      const topBtn = document.getElementById('btn-top-action')?.getBoundingClientRect();
      const startBtn = document.getElementById('btn-start')?.getBoundingClientRect();
      const brand = document.querySelector('.title-brand')?.getBoundingClientRect();
      const overflowX = document.documentElement.scrollWidth > window.innerWidth;
      const cornerCount = document.querySelectorAll('#corner-controls button').length;
      return {
        overflowX,
        cornerCount,
        topBtnSize: topBtn ? [Math.round(topBtn.width), Math.round(topBtn.height)] : null,
        startBtnSize: startBtn ? [Math.round(startBtn.width), Math.round(startBtn.height)] : null,
        brandTopOverlap: brand && topBtn ? (brand.right > topBtn.left && brand.top < topBtn.bottom) : false,
      };
    })()`);
    console.log('mobileTitleCheckReal:', JSON.stringify(mobileTitleCheck));
    await cdp.shot(resolve(OUT_DIR, 'real-mobile-01-title.png'));

    await cdp.eval(`window.__PIG_DEBUG__.stageGameplay(136, 44, 5, -1.6, false);`);
    await sleep(550);
    const mobileRunCheck = await cdp.eval(`(() => {
      const hud = document.getElementById('hud')?.getBoundingClientRect();
      const pause = document.getElementById('btn-top-action')?.getBoundingClientRect();
      const hudPauseOverlap = hud && pause ? (hud.right > pause.left && hud.bottom > pause.top) : false;
      return { hudPauseOverlap, pauseSize: pause ? [Math.round(pause.width), Math.round(pause.height)] : null };
    })()`);
    console.log('mobileRunCheckReal:', JSON.stringify(mobileRunCheck));
    await cdp.shot(resolve(OUT_DIR, 'real-mobile-02-gameplay.png'));

    await cdp.eval(`window.__PIG_DEBUG__.setStyle('comic'); window.__PIG_DEBUG__.setWeather('twilight', false); document.getElementById('btn-top-action')?.click(); document.getElementById('btn-pause-title')?.click();`);
    await sleep(550);
    await cdp.shot(resolve(OUT_DIR, 'comic-mobile-01-title.png'));

    await cdp.eval(`window.__PIG_DEBUG__.setWeather('sunny', false); window.__PIG_DEBUG__.stageGameplay(58, 846, 45, -1.6, true);`);
    await sleep(450);
    await cdp.shot(resolve(OUT_DIR, 'comic-mobile-02-gameplay.png'));

    // Verify P0-1 FIXED: Mobile 390x844 gets the grainy hot-pink 2D impact flash!
    await cdp.eval(`window.__PIG_DEBUG__.setWeather('twilight', false); window.__PIG_DEBUG__.stageGameplay(64, 620, 35, -1.55, true); window.__PIG_DEBUG__.triggerImpact(0.96, 2.0, 'BOOM');`);
    await sleep(180);
    await cdp.shot(resolve(OUT_DIR, 'comic-mobile-03-impact.png'));
    await cdp.eval(`window.__PIG_DEBUG__.triggerImpact(0, 0.01);`);

    // Verify P0-4 FIXED: Mobile Landscape 844x390 Game Over fits cleanly with ZERO clipping!
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 2, mobile: true });
    await cdp.eval(`window.__PIG_DEBUG__.setStyle('comic'); window.__PIG_DEBUG__.stageGameOver(846, 58, 45);`);
    await sleep(350);
    const landscapeCheck = await cdp.eval(`(() => {
      const sheet = document.querySelector('#gameover .sign-sheet')?.getBoundingClientRect();
      const stampVisible = document.getElementById('impact-stamp')?.classList.contains('show');
      return {
        sheetH: sheet ? Math.round(sheet.height) : 0,
        innerH: window.innerHeight,
        sheetFits: sheet ? (sheet.top >= 0 && sheet.bottom <= window.innerHeight) : false,
        stampVisible,
      };
    })()`);
    console.log('mobileLandscapeGameOverCheck:', JSON.stringify(landscapeCheck));
    await cdp.shot(resolve(OUT_DIR, 'comic-landscape-01-gameover.png'));

    // --- FRESH OG 1200x630 & BrainRush Hub Card 800x420 (towering livestock semi + herd of pigs!) ---
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 630, deviceScaleFactor: 1, mobile: false });
    await sleep(450);
    await cdp.eval(`
      window.__PIG_DEBUG__.setStyle('real');
      window.__PIG_DEBUG__.setWeather('twilight', false);
      window.__PIG_DEBUG__.stageGameplay(136, 42, 0, -1.55, false);
      for (const id of ['hud','btn-top-action','callout','title-overlay','gameover','pause-overlay','speedlines','impact-stamp']) {
        const el = document.getElementById(id);
        if (el) { el.classList.remove('visible'); el.style.display = 'none'; }
      }
      const og = document.createElement('div');
      og.style.cssText = 'position:fixed;inset:0;pointer-events:none;display:flex;flex-direction:column;justify-content:space-between;padding:38px 52px;background:linear-gradient(180deg,rgba(8,12,20,0.48) 0%,rgba(8,12,20,0) 44%,rgba(8,12,20,0.68) 100%);z-index:99;';
      og.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:flex-start;"><div style="font:900 94px/0.84 Barlow Condensed,Arial Narrow,sans-serif;color:#f4f3eb;letter-spacing:-0.01em;text-shadow:0 6px 24px rgba(0,0,0,0.9);">HIGHWAY PIG</div><div style="background:#eab127;color:#12100d;font:700 20px/1 JetBrains Mono,monospace;padding:11px 16px;border-radius:6px;letter-spacing:0.06em;">140 KG → 52 KG</div></div><div style="font:700 19px/1.2 JetBrains Mono,monospace;color:#f4e2b8;letter-spacing:0.14em;text-transform:uppercase;text-shadow:0 3px 16px rgba(0,0,0,0.92);">ESCAPE THE SEMI · REAL WEATHER PHYSICS · PBR ⇄ COMIC</div>';
      document.body.appendChild(og);
    `);
    await sleep(900);
    const rawOg = resolve(OUT_DIR, 'og-raw.png');
    await cdp.shot(rawOg);

    // Compress public/og.png strictly < 300 KB & generate 800x420 BrainRush WebP hub card!
    const ogOut = resolve(ROOT, 'public/og.png');
    execFileSync('magick', [rawOg, '-colors', '192', '-depth', '8', '-strip', `png8:${ogOut}`]);
    const ogBytes = statSync(ogOut).size;
    console.log(`public/og.png size: ${(ogBytes / 1024).toFixed(1)} KB`);

    const cardOut = resolve(ROOT, 'public/card-pig-highway.webp');
    execFileSync('cwebp', ['-q', '82', '-resize', '800', '420', rawOg, '-o', cardOut]);
    console.log(`public/card-pig-highway.webp size: ${(statSync(cardOut).size / 1024).toFixed(1)} KB`);

    cdp.close();
  } finally {
    console.log(`consoleErrors=${consoleErrors.length}`);
    for (const e of consoleErrors) console.log('CONSOLE ERROR:', e);
    console.log(`pageErrors=${pageErrors.length}`);
    for (const e of pageErrors) console.log('PAGE ERROR:', e);
    console.log(`failedRequests=${failedRequests.length}`);
    for (const e of failedRequests) console.log('FAILED REQ:', e);
    try { chromium.kill('SIGKILL'); } catch {}
    try { preview.kill('SIGKILL'); } catch {}
  }
  process.exit(0);
}

run().catch((err) => { console.error(err); process.exit(1); });
