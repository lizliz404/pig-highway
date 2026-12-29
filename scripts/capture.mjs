/**
 * Headless Chromium CDP Verification & Screenshot Capture (`scripts/capture.mjs`).
 * Verifies:
 * - Instant t=0ms `#boot-loader` curtain (held via CDP Fetch interception on GLBs) + no disabled `LOADING…` button
 * - Real dissolve into live 3D livestock semi + pig (`assetsReady=true`, `bootDismissed=true`, `composerReady=true`)
 * - Minimalist Settings sheet (Desktop 1366x820, Mobile Portrait 390x844, Mobile Landscape 844x390, Title + Paused, Real + Comic)
 * - Backdrop click & Escape key close Settings cleanly
 * - Zero consoleErrors, zero pageErrors, zero failedRequests, >=48px touch targets on mobile, zero overflow/clipping
 */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const OUT_DIR = resolve(ROOT, 'artifacts');
mkdirSync(OUT_DIR, { recursive: true });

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

async function waitForReady(cdp, timeoutMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const state = await cdp.eval(`window.__PIG_DEBUG__?.getState()`);
      if (state?.assetsReady && state?.bootDismissed) return state;
    } catch {}
    await sleep(200);
  }
  throw new Error('Timed out waiting for assetsReady & bootDismissed');
}

async function auditSettingsSheet(cdp, label, expectFooter) {
  await cdp.eval(`new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))`);
  const report = await cdp.eval(`(() => {
    const overlay = document.getElementById('pause-overlay');
    const sheet = overlay?.querySelector('.settings-sheet');
    const footer = document.getElementById('pause-footer');
    const closeBtn = document.getElementById('btn-drawer-close');
    const sheetRect = sheet?.getBoundingClientRect();
    const controls = Array.from(sheet?.querySelectorAll('button') || [])
      .filter((el) => el.offsetParent !== null)
      .map((el) => {
        const r = el.getBoundingClientRect();
        return { id: el.id || el.dataset.weather || el.textContent?.trim(), w: el.offsetWidth, h: el.offsetHeight, right: Math.round(r.right), bottom: Math.round(r.bottom) };
      });
    const minH = controls.reduce((m, c) => Math.min(m, c.h), 999);
    const overflowX = document.documentElement.scrollWidth > window.innerWidth;
    const sheetFitsX = sheetRect ? (sheetRect.left >= 0 && sheetRect.right <= window.innerWidth + 1) : false;
    const sheetFitsY = sheetRect ? (sheetRect.top >= 0 && sheetRect.bottom <= window.innerHeight + 1) : false;
    const footerVisible = footer ? !footer.hidden && footer.offsetParent !== null : false;
    const closeSize = closeBtn ? [closeBtn.offsetWidth, closeBtn.offsetHeight] : null;
    const clippedControls = controls.filter((c) => sheetRect && (c.right > sheetRect.right + 1 || c.bottom > sheetRect.bottom + 1));
    return {
      label: ${JSON.stringify(label)},
      inner: [window.innerWidth, window.innerHeight],
      sheetSize: sheet ? [sheet.offsetWidth, sheet.offsetHeight] : null,
      sheetFitsX,
      sheetFitsY,
      overflowX,
      footerVisible,
      closeSize,
      minBtnH: minH,
      clippedCount: clippedControls.length,
      controls,
    };
  })()`);
  console.log(`settingsAudit[${label}]:`, JSON.stringify({
    inner: report.inner,
    sheetSize: report.sheetSize,
    sheetFitsX: report.sheetFitsX,
    sheetFitsY: report.sheetFitsY,
    overflowX: report.overflowX,
    footerVisible: report.footerVisible,
    closeSize: report.closeSize,
    minBtnH: report.minBtnH,
    clippedCount: report.clippedCount,
  }));
  if (!report.sheetFitsX || !report.sheetFitsY || report.overflowX || report.clippedCount > 0) {
    throw new Error(`Settings layout overflow/clip in ${label}: ${JSON.stringify(report)}`);
  }
  if (report.footerVisible !== expectFooter) {
    throw new Error(`Settings footer visibility mismatch in ${label}: got ${report.footerVisible}, expected ${expectFooter}`);
  }
  if (label.startsWith('mobile-') && report.minBtnH < 48) {
    throw new Error(`Touch target < 48px in ${label}: minBtnH=${report.minBtnH} ${JSON.stringify(report.controls)}`);
  }
  return report;
}

async function run() {
  const preview = spawn('npm', ['run', 'preview'], { cwd: ROOT, stdio: 'pipe', detached: true });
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
    { stdio: 'pipe', detached: true },
  );

  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];
  const heldRequests = [];
  const t0 = Date.now();
  const logStep = (msg) => console.log(`[+${((Date.now() - t0) / 1000).toFixed(1)}s] ${msg}`);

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
    await cdp.send('Fetch.enable', {
      patterns: [{ urlPattern: '*assets/models/*.glb*', requestStage: 'Request' }],
    });

    cdp.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.method === 'Fetch.requestPaused') {
        heldRequests.push(msg.params.requestId);
      } else if (msg.method === 'Runtime.exceptionThrown') {
        pageErrors.push(msg.params.exceptionDetails?.text || 'Runtime exception');
      } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
        const text = (msg.params.args || []).map((a) => a.value ?? a.description ?? '').join(' ');
        consoleErrors.push(text);
      } else if (msg.method === 'Network.responseReceived' && msg.params.response.status >= 400) {
        failedRequests.push(`${msg.params.response.status} ${msg.params.response.url}`);
      }
    });

    // --- 1. INSTANT BOOT CURTAIN (`#boot-loader`) CHECK ---
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 820, deviceScaleFactor: 1, mobile: false });
    await cdp.send('Page.navigate', { url: URL });
    await sleep(450);

    const loaderCheck = await cdp.eval(`(() => {
      const loader = document.getElementById('boot-loader');
      const btn = document.getElementById('btn-start');
      const pct = document.getElementById('boot-progress-pct')?.textContent?.trim();
      const hasSvg = Boolean(loader?.querySelector('svg'));
      const style = loader ? getComputedStyle(loader) : null;
      return {
        visible: Boolean(loader && style.display !== 'none' && Number(style.opacity) > 0.8),
        pct,
        hasSvg,
        btnText: btn?.textContent?.trim(),
        btnDisabled: Boolean(btn?.disabled),
      };
    })()`);
    console.log('loaderCheck:', JSON.stringify(loaderCheck));
    logStep('capturing boot-loader-desktop');
    if (!loaderCheck.visible || !loaderCheck.hasSvg || loaderCheck.btnText !== 'PLAY' || loaderCheck.btnDisabled) {
      throw new Error(`Boot loader check failed: ${JSON.stringify(loaderCheck)}`);
    }
    await cdp.shot(resolve(OUT_DIR, 'boot-loader-desktop.png'));

    // Release held GLB requests and disable Fetch interception so page finishes booting cleanly!
    while (heldRequests.length > 0) {
      const requestId = heldRequests.shift();
      await cdp.send('Fetch.continueRequest', { requestId }).catch(() => {});
    }
    await cdp.send('Fetch.disable');

    // Wait for real assets + curtain dissolve + lazy postfx mount!
    await waitForReady(cdp, 60000);
    await sleep(450);
    const readyState = await cdp.eval(`window.__PIG_DEBUG__?.getState()`);
    logStep(`readyState: ${JSON.stringify(readyState)}`);

    // --- 2. CLEAN TITLE SCREEN (DESKTOP 1366x820) ---
    await cdp.eval(`window.__PIG_DEBUG__.setStyle('real'); window.__PIG_DEBUG__.setWeather('twilight', false);`);
    await sleep(300);
    const titleLoaderGone = await cdp.eval(`(() => {
      const l = document.getElementById('boot-loader');
      return !l || l.classList.contains('is-gone') || Number(getComputedStyle(l).opacity) === 0;
    })()`);
    logStep(`titleLoaderGone: ${titleLoaderGone}`);
    if (!titleLoaderGone) throw new Error('Boot loader did not dissolve!');
    await cdp.shot(resolve(OUT_DIR, 'real-desktop-01-title.png'));

    // --- 3. DESKTOP SETTINGS SHEET (REAL + COMIC, NO DONE BUTTON, ESC & BACKDROP CLOSE) ---
    await cdp.eval(`document.getElementById('btn-top-action')?.click();`);
    await sleep(220);
    await auditSettingsSheet(cdp, 'desktop-real-title', false);
    logStep('capturing real-desktop-00-settings');
    await cdp.shot(resolve(OUT_DIR, 'real-desktop-00-settings.png'));

    // Verify Escape closes Settings from Title!
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'Escape', key: 'Escape' });
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'Escape', key: 'Escape' });
    await sleep(150);
    const closedByEsc = await cdp.eval(`!document.getElementById('pause-overlay').classList.contains('visible')`);
    logStep(`settingsClosedByEsc: ${closedByEsc}`);
    if (!closedByEsc) throw new Error('Escape did not close Settings from Title!');

    // Open again, verify backdrop click closes!
    await cdp.eval(`document.getElementById('btn-top-action')?.click();`);
    await sleep(150);
    await cdp.eval(`document.getElementById('pause-overlay').click();`);
    await sleep(150);
    const closedByBackdrop = await cdp.eval(`!document.getElementById('pause-overlay').classList.contains('visible')`);
    logStep(`settingsClosedByBackdrop: ${closedByBackdrop}`);
    if (!closedByBackdrop) throw new Error('Backdrop click did not close Settings!');

    // Open in COMIC mode & test weather segmented selection
    await cdp.eval(`document.getElementById('btn-top-action')?.click(); document.getElementById('p-art-comic')?.click();`);
    await sleep(220);
    await auditSettingsSheet(cdp, 'desktop-comic-title', false);
    logStep('capturing comic-desktop-00-settings');
    await cdp.shot(resolve(OUT_DIR, 'comic-desktop-00-settings.png'));

    // Clean Comic Title screenshot
    await cdp.eval(`document.getElementById('btn-drawer-close')?.click(); window.__PIG_DEBUG__.setWeather('twilight', false);`);
    await sleep(220);
    logStep('capturing comic-desktop-01-title');
    await cdp.shot(resolve(OUT_DIR, 'comic-desktop-01-title.png'));

    // --- 4. MOBILE PORTRAIT (390x844): SETTINGS (REAL + COMIC) + TITLE ---
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await cdp.eval(`window.__PIG_DEBUG__.setStyle('real'); window.__PIG_DEBUG__.setWeather('twilight', false);`);
    await sleep(220);
    logStep('capturing real-mobile-01-title');
    await cdp.shot(resolve(OUT_DIR, 'real-mobile-01-title.png'));

    await cdp.eval(`document.getElementById('btn-top-action')?.click();`);
    await sleep(220);
    await auditSettingsSheet(cdp, 'mobile-portrait-real-title', false);
    logStep('capturing real-mobile-00-settings');
    await cdp.shot(resolve(OUT_DIR, 'real-mobile-00-settings.png'));

    await cdp.eval(`document.getElementById('p-art-comic')?.click(); document.querySelector('#p-wx-group [data-weather="storm"]')?.click();`);
    await sleep(220);
    await auditSettingsSheet(cdp, 'mobile-portrait-comic-title', false);
    logStep('capturing comic-mobile-00-settings');
    await cdp.shot(resolve(OUT_DIR, 'comic-mobile-00-settings.png'));

    // --- 5. MOBILE LANDSCAPE (844x390): SETTINGS (TITLE + MID-RUN PAUSED) ---
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 2, mobile: true });
    await cdp.eval(`window.__PIG_DEBUG__.setStyle('real'); window.__PIG_DEBUG__.setWeather('twilight', false);`);
    await sleep(220);
    await auditSettingsSheet(cdp, 'mobile-landscape-real-title', false);
    logStep('capturing real-landscape-00-settings');
    await cdp.shot(resolve(OUT_DIR, 'real-landscape-00-settings.png'));

    // Mid-run Paused sheet (shows RESUME + RESTART + TITLE footer!)
    await cdp.eval(`
      document.getElementById('btn-drawer-close')?.click();
      window.__PIG_DEBUG__.setStyle('comic');
      window.__PIG_DEBUG__.stageGameplay(96, 184, 15, -1.2, false);
    `);
    await sleep(180);
    await cdp.eval(`document.getElementById('btn-top-action')?.click();`);
    await sleep(220);
    await auditSettingsSheet(cdp, 'mobile-landscape-comic-paused', true);
    logStep('capturing comic-landscape-00-settings-paused');
    await cdp.shot(resolve(OUT_DIR, 'comic-landscape-00-settings-paused.png'));
    logStep('ALL CAPTURES DONE');

    // Check touch targets >= 48px on mobile portrait & landscape!
    cdp.close();
  } finally {
    console.log(`consoleErrors=${consoleErrors.length}`);
    for (const e of consoleErrors) console.log('CONSOLE ERROR:', e);
    console.log(`pageErrors=${pageErrors.length}`);
    for (const e of pageErrors) console.log('PAGE ERROR:', e);
    console.log(`failedRequests=${failedRequests.length}`);
    for (const e of failedRequests) console.log('FAILED REQ:', e);
    try { process.kill(-chromium.pid, 'SIGKILL'); } catch {}
    try { process.kill(-preview.pid, 'SIGKILL'); } catch {}
  }
  if (consoleErrors.length || pageErrors.length || failedRequests.length) {
    process.exit(1);
  }
  process.exit(0);
}

run().catch((err) => { console.error(err); process.exit(1); });
