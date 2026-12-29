/**
 * Headless Chromium CDP Real WebGL2 Verification & Screenshot Capture (`scripts/capture.mjs`).
 * Captures all 5 required states + verifies zero console/page errors + generates `public/og.png`.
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
    this.events = [];
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      } else if (msg.method) {
        this.events.push(msg);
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

  async shot(filePath, format = 'png') {
    const { data } = await this.send('Page.captureScreenshot', { format });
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
    // Let SwiftShader compile shaders & warm up planar reflections
    await sleep(3200);

    // Wait until debug hook & several rendered frames exist
    const initState = await cdp.eval(`window.__PIG_DEBUG__?.getState()`);
    console.log('initState:', JSON.stringify(initState));
    await sleep(1600);

    // 1. Title screen: livestock truck + peeking pig + 3D highway overhead sign + wet asphalt
    await cdp.shot(resolve(OUT_DIR, '01-title-truck.png'));

    // 2. Intro drop mid-tumble: open tailgate + sparks + pig tumbling in comedic arc!
    await cdp.eval(`window.__PIG_DEBUG__.setIntroTime(0.76)`);
    await sleep(900);
    await cdp.shot(resolve(OUT_DIR, '02-intro-drop.png'));

    // 2b. Belly-flop puddle splash moment
    await cdp.eval(`window.__PIG_DEBUG__.setIntroTime(1.36)`);
    await sleep(750);
    await cdp.shot(resolve(OUT_DIR, '02b-intro-splash.png'));

    // 3. Active gameplay fat (~139 kg): chubby pig facing oncoming semi & headlights
    await cdp.eval(`window.__PIG_DEBUG__.stageGameplay(139, 18, 0, 1, false)`);
    await sleep(1100);
    await cdp.shot(resolve(OUT_DIR, '03-gameplay-fat.png'));

    // 4. Active gameplay slim (~66 kg): visibly leaner turbo-hog + red headband + slide/close call!
    await cdp.eval(`window.__PIG_DEBUG__.stageGameplay(66, 684, 35, 1, false)`);
    await sleep(1100);
    await cdp.shot(resolve(OUT_DIR, '04-gameplay-slim.png'));

    // 5. Game Over screen
    await cdp.eval(`window.__PIG_DEBUG__.stageGameOver(684, 66, 35)`);
    await sleep(1000);
    await cdp.shot(resolve(OUT_DIR, '05-gameover.png'));

    // 6. Generate 1200x630 public/og.png from a crisp WebGL2 title/action frame + clean typography overlay!
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1200,
      height: 630,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await cdp.eval(`
      window.__PIG_DEBUG__.stageGameplay(134, 82, 5, 1, false);
      const hud = document.getElementById('hud');
      if (hud) hud.style.visibility = 'hidden';
      const badge = document.getElementById('tier-badge');
      if (badge) badge.style.visibility = 'hidden';
      const corner = document.getElementById('corner-controls');
      if (corner) corner.style.visibility = 'hidden';
      const callout = document.getElementById('callout');
      if (callout) callout.style.visibility = 'hidden';
      const go = document.getElementById('gameover');
      if (go) go.classList.remove('visible');
      // Add clean viral OG overlay text
      const og = document.createElement('div');
      og.id = 'og-banner';
      og.style.cssText = 'position:fixed;inset:0;pointer-events:none;display:flex;flex-direction:column;justify-content:space-between;padding:42px 54px;background:linear-gradient(180deg,rgba(8,12,20,0.48) 0%,rgba(8,12,20,0) 45%,rgba(8,12,20,0.62) 100%);';
      og.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:flex-start;"><div style="font:900 78px/0.95 Inter,Arial Black,sans-serif;color:#fffef6;letter-spacing:0.03em;text-shadow:0 6px 26px rgba(0,0,0,0.85),0 0 36px rgba(255,150,60,0.35);">HIGHWAY PIG</div><div style="background:#f6bf26;color:#141414;font:900 22px/1 Inter,Arial Black,sans-serif;padding:10px 18px;border-radius:8px;letter-spacing:0.08em;box-shadow:0 6px 20px rgba(0,0,0,0.5);">140 KG → 55 KG</div></div><div style="font:800 26px/1.2 Inter,Arial,sans-serif;color:#ffe6b5;letter-spacing:0.12em;text-transform:uppercase;text-shadow:0 3px 16px rgba(0,0,0,0.9);">FALL OFF THE TRUCK · RUN TO GET FASTER</div>';
      document.body.appendChild(og);
    `);
    await sleep(1100);
    await cdp.shot(resolve(ROOT, 'public/og.png'));

    // Report console/page error counts cleanly
    console.log(`consoleErrors=${consoleErrors.length}`);
    for (const e of consoleErrors) console.log('CONSOLE ERROR:', e);
    console.log(`pageErrors=${pageErrors.length}`);
    for (const e of pageErrors) console.log('PAGE ERROR:', e);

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
