/**
 * Headless Chromium CDP Real WebGL2 Verification & Multi-Weather Capture (`scripts/capture.mjs`).
 * Captures:
 * - 01-title-truck.png (twilight truck rear-bumper view + peeking pig + HIGHWAY PIG sign)
 * - 02-intro-orbit-90.png (exact mid-180° orbit side-profile whip!)
 * - 03-gameplay-storm-fat.png (storm + wind rain + lightning glow + 139 kg chubby pig)
 * - 04-gameplay-sunny-slim.png (sunny blue sky + cumulus + dry tarmac + 58 kg lean turbo-hog)
 * - 05-gameplay-fog-mid.png (dense dawn fog + looming headlights + 94 kg hurdle pig)
 * - 06-gameover.png (results modal)
 * - public/og.png (1200x630 share card)
 */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const OUT_DIR = resolve(ROOT, 'artifacts');
mkdirSync(OUT_DIR, { recursive: true });
mkdirSync(resolve(ROOT, 'public'), { recursive: true });

const PORT = 4188;
const CDP_PORT = 9238;
const URL = `http://127.0.0.1:${PORT}/`;

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitForHttp(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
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
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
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

  close() {
    this.ws.close();
  }
}

async function run() {
  const preview = spawn('npm', ['run', 'preview'], { cwd: ROOT, stdio: 'pipe' });
  const chromium = spawn(
    '/usr/bin/chromium',
    [
      '--headless=new',
      `--remote-debugging-port=${CDP_PORT}`,
      '--window-size=1280,720',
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

  try {
    await waitForHttp(URL);
    await waitForHttp(`http://127.0.0.1:${CDP_PORT}/json/version`);

    const targetRes = await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`);
    const targets = await targetRes.json();
    const page = targets.find((t) => t.type === 'page') || targets[0];
    const cdp = new CDPClient(page.webSocketDebuggerUrl);
    await cdp.open();

    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Console.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1280,
      height: 720,
      deviceScaleFactor: 1,
      mobile: false,
    });

    cdp.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.method === 'Runtime.exceptionThrown') {
        pageErrors.push(msg.params.exceptionDetails?.text || 'Runtime exception');
      } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
        const text = (msg.params.args || []).map((a) => a.value ?? a.description ?? '').join(' ');
        consoleErrors.push(text);
      }
    });

    await cdp.send('Page.navigate', { url: URL });
    await sleep(3400);
    const initState = await cdp.eval(`window.__PIG_DEBUG__?.getState()`);
    console.log('initState:', JSON.stringify(initState));
    await sleep(1200);

    // 1. Title screen (twilight rear-bumper view behind livestock truck!)
    await cdp.shot(resolve(OUT_DIR, '01-title-truck.png'));

    // 2. Exact mid-180°-orbit side profile around falling/skidding pig!
    await cdp.eval(`window.__PIG_DEBUG__.setIntroOrbit(1.28, 1.52, 0.25)`);
    await sleep(950);
    await cdp.shot(resolve(OUT_DIR, '02-intro-orbit-90.png'));

    // 3. Storm + 139 kg heavy boar + wind-slanted rain + lightning glow
    await cdp.eval(`
      window.__PIG_DEBUG__.setWeather('storm', true);
      window.__PIG_DEBUG__.stageGameplay(139, 24, 0, 1, false);
    `);
    await sleep(1100);
    await cdp.shot(resolve(OUT_DIR, '03-gameplay-storm-fat.png'));

    // 4. Sunny + 58 kg lean turbo-hog + bright blue sky & dry shimmering tarmac
    await cdp.eval(`
      window.__PIG_DEBUG__.setWeather('sunny', false);
      window.__PIG_DEBUG__.stageGameplay(58, 842, 45, 1, false);
    `);
    await sleep(1100);
    await cdp.shot(resolve(OUT_DIR, '04-gameplay-sunny-slim.png'));

    // 5. Dense Foggy Dawn + 94 kg hurdle trim pig + looming headlights
    await cdp.eval(`
      window.__PIG_DEBUG__.setWeather('fog', false);
      window.__PIG_DEBUG__.stageGameplay(94, 412, 20, 1, false);
    `);
    await sleep(1100);
    await cdp.shot(resolve(OUT_DIR, '05-gameplay-fog-mid.png'));

    // 6. Game Over screen (twilight)
    await cdp.eval(`
      window.__PIG_DEBUG__.setWeather('twilight', false);
      window.__PIG_DEBUG__.stageGameOver(842, 58, 45);
    `);
    await sleep(900);
    await cdp.shot(resolve(OUT_DIR, '06-gameover.png'));

    // 7. Regenerate crisp 1200x630 public/og.png (Wet Twilight action frame!)
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1200,
      height: 630,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await cdp.eval(`
      window.__PIG_DEBUG__.setWeather('twilight', false);
      window.__PIG_DEBUG__.stageGameplay(134, 82, 0, 1, false);
      for (const id of ['hud','tier-badge','corner-controls','callout']) {
        const el = document.getElementById(id);
        if (el) el.style.visibility = 'hidden';
      }
      const go = document.getElementById('gameover');
      if (go) go.classList.remove('visible');
      const og = document.createElement('div');
      og.style.cssText = 'position:fixed;inset:0;pointer-events:none;display:flex;flex-direction:column;justify-content:space-between;padding:42px 54px;background:linear-gradient(180deg,rgba(8,12,20,0.46) 0%,rgba(8,12,20,0) 45%,rgba(8,12,20,0.62) 100%);';
      og.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:flex-start;"><div style="font:900 78px/0.95 Inter,Arial Black,sans-serif;color:#fffef6;letter-spacing:0.03em;text-shadow:0 6px 26px rgba(0,0,0,0.85),0 0 36px rgba(255,150,60,0.35);">HIGHWAY PIG</div><div style="background:#f6bf26;color:#141414;font:900 22px/1 Inter,Arial Black,sans-serif;padding:10px 18px;border-radius:8px;letter-spacing:0.08em;box-shadow:0 6px 20px rgba(0,0,0,0.5);">140 KG → 52 KG</div></div><div style="font:800 26px/1.2 Inter,Arial,sans-serif;color:#ffe6b5;letter-spacing:0.12em;text-transform:uppercase;text-shadow:0 3px 16px rgba(0,0,0,0.9);">FALL OFF THE TRUCK · RUN TO GET FASTER</div>';
      document.body.appendChild(og);
    `);
    await sleep(1100);
    await cdp.shot(resolve(ROOT, 'public/og.png'));

    cdp.close();
  } finally {
    console.log(`consoleErrors=${consoleErrors.length}`);
    for (const e of consoleErrors) console.log('CONSOLE ERROR:', e);
    console.log(`pageErrors=${pageErrors.length}`);
    for (const e of pageErrors) console.log('PAGE ERROR:', e);
    try { chromium.kill('SIGKILL'); } catch {}
    try { preview.kill('SIGKILL'); } catch {}
  }
  process.exit(0);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
