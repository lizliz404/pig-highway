/// <reference path="./.dy/dy.d.ts" />

import { createFeed } from './scenes/feed.js';
import { canvas, createView } from './view.js';
import { createHighwayWorld } from './world.js';

const ready = dy.deferFeedReady();
const requestDetail = () => dy.enterDetail();
if (typeof dy.setPreferredFramesPerSecond === 'function') dy.setPreferredFramesPerSecond(60);

const view = createView();
const world = createHighwayWorld(view.scene, view.camera);

function loadCloudBest() {
  try {
    if (typeof dy.loadArchive === 'function') {
      dy.loadArchive().then((res) => {
        if (res && res.ok && res.exist && typeof res.archive === 'string') {
          const parsed = JSON.parse(res.archive);
          if (parsed && Number.isFinite(parsed.bestMeters)) {
            world.sim.bestMeters = Math.max(world.sim.bestMeters, parsed.bestMeters);
          }
        }
      }).catch(() => {});
    }
  } catch {
    // ignore
  }
}

function saveCloudBest() {
  try {
    const payload = JSON.stringify({
      bestMeters: Math.round(world.sim.bestMeters),
      lightestKg: Math.round(world.sim.lightestKg),
    });
    if (typeof dy.saveArchive === 'function') {
      dy.saveArchive(payload).catch(() => {});
    }
  } catch {
    // ignore
  }
}

let snapshot = null;
let safeAreaSub = null;
let wanted = 'feed';
let active = null;
let activeName = '';
let detail = null;
let detailRequest = null;
let readySent = false;
let paused = true;
let disposed = false;
let enteringDetail = false;
let frameId = null;
let last = performance.now();

function refreshHud(options) {
  if (paused || !active) return;
  view.drawHud({
    mode: wanted,
    phase: world.sim.phase,
    meters: world.sim.meters,
    weightKg: world.sim.weightKg,
    closeCount: world.sim.closeCount,
    bestMeters: world.sim.bestMeters,
    callout: world.sim.callout,
    entry: wanted === 'feed' && activeName === 'feed' ? active.detailEntry : null,
  }, options);
}

const feed = createFeed(world, refreshHud);

function layout({ deferHud = false } = {}) {
  active?.cancel?.();
  view.layout(snapshot, wanted);
  if (!deferHud) refreshHud({ immediate: true });
}

function mount(sceneObj, name) {
  if (active === sceneObj) return;
  active?.cancel?.();
  active?.unmount?.();
  active = sceneObj;
  activeName = name;
  active.mount?.();
  refreshHud({ immediate: true });
}

function syncScene() {
  if (disposed) return;
  if (wanted === 'feed') {
    mount(feed, 'feed');
    return;
  }
  if (detail) {
    mount(detail, 'detail');
    return;
  }
  if (detailRequest) return;
  detailRequest = import('./scenes/detail.js')
    .then((mod) => {
      if (disposed) return;
      detail = mod.createDetail(world, refreshHud, saveCloudBest);
    })
    .catch((err) => {
      console.warn('[掉猪高速路] 详情场景加载失败', err);
    })
    .finally(() => {
      detailRequest = null;
      if (wanted === 'detail' && detail) syncScene();
    });
}

for (const type of ['click', 'pointerdown', 'pointermove', 'pointerup', 'pointercancel']) {
  canvas.addEventListener(type, (event) => {
    if (paused || !active || activeName !== wanted) return;
    const hit = view.input(event);
    const action = active.input(type, hit, event);
    if (type === 'pointerdown' || type === 'pointerup' || type === 'click') {
      console.info('[pig-dpr2]', type, JSON.stringify({ x: hit.x, y: hit.y, entryHit: hit.entryHit, action, cx: event.clientX, cy: event.clientY, rect: canvas.getBoundingClientRect(), dpr: window.devicePixelRatio }));
    }
    if (wanted === 'feed' && action === 'enter-detail' && !enteringDetail) {
      enteringDetail = true;
      requestDetail().catch((err) => {
        console.warn('[掉猪高速路] 进入详情失败', err);
      }).finally(() => {
        enteringDetail = false;
      });
    }
  });
}

safeAreaSub = dy.watchSafeArea((next) => {
  snapshot = next;
  if (wanted) layout();
});

dy.onLifecycleChange((state) => {
  if (disposed) return;
  const wasPaused = paused;
  paused = !state.visible;
  const next = state.scene ?? 'feed';
  const sceneChanged = next !== wanted;
  if (sceneChanged) wanted = next;

  if (paused) {
    active?.cancel?.();
    if (frameId !== null) {
      cancelAnimationFrame(frameId);
      frameId = null;
    }
    return;
  }

  if (wasPaused) last = performance.now();
  if (sceneChanged || activeName !== wanted) {
    layout({ deferHud: true });
    syncScene();
  } else if (wasPaused) {
    refreshHud({ immediate: true });
  }
  scheduleFrame();
});

window.addEventListener('resize', () => {
  if (!safeAreaSub?.supportsChanges) snapshot = dy.refreshSafeArea();
  if (wanted) layout();
});

async function loadFont() {
  const path = 'fonts/NotoSansSC-Subset.ttf';
  let family = typeof dy.loadFont === 'function' ? dy.loadFont(path) : null;
  if (!family && typeof FontFace === 'function' && document.fonts) {
    const face = await new FontFace('PigDyUI', `url(${path})`).load();
    document.fonts.add(face);
    family = face.family;
  }
  if (family) {
    view.setFont(`${JSON.stringify(family)}, sans-serif`);
    refreshHud({ immediate: true });
  }
}

function scheduleFrame() {
  if (!paused && frameId === null) frameId = requestAnimationFrame(frame);
}

function frame(now) {
  frameId = null;
  if (paused) return;
  const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
  last = now;
  active?.update?.(dt);
  refreshHud();
  const rendered = view.render();
  if (rendered && !readySent && active && activeName === wanted) {
    readySent = true;
    ready();
    setTimeout(() => {
      loadFont().catch(() => {});
      loadCloudBest();
    }, 0);
  }
  scheduleFrame();
}

function dispose() {
  if (disposed) return;
  disposed = true;
  if (frameId !== null) {
    cancelAnimationFrame(frameId);
    frameId = null;
  }
  paused = true;
  safeAreaSub?.unsubscribe();
  safeAreaSub = null;
  active?.cancel?.();
  active?.unmount?.();
  world.dispose();
  view.dispose();
}

window.addEventListener('pagehide', (event) => {
  if (event && event.persisted) return;
  dispose();
});

window.addEventListener('pageshow', (event) => {
  if (!event || !event.persisted || disposed) return;
  paused = false;
  last = performance.now();
  refreshHud({ immediate: true });
  scheduleFrame();
});
