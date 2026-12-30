import { createFeedBridge, type FeedSafeArea } from '../taptap-kit/runtime';
import { setPigFeedHost, type PigHostApi } from '../../src/hostBridge';

interface XdI18nLike {
  ready?: Promise<void>;
  onLocaleChange?: (cb: (lang: string) => void) => void;
  getLocale?: () => string;
}

const xdI18n = (window as unknown as { xdI18n?: XdI18nLike }).xdI18n;
const feed = createFeedBridge({ heartbeatMs: 800 });
const anchorEl = document.getElementById('feed-anchor');
const LANES = [-5.0, -1.7, 1.7, 5.0];

let api: PigHostApi | null = null;
let isDemo = feed.inFeed;
let roundNumber = 1;
let demoTime = 0;
let demoCrashTimer = 0;
let lastDotAt = 0;
let lastActedAt = 0;

const emitActed = (action: 'move' | 'jump' | 'slide') => {
  if (isDemo) return;
  const now = performance.now();
  if (now - lastActedAt < 180) return;
  lastActedAt = now;
  feed.acted(action);
};

const applySafeArea = (safe: FeedSafeArea) => {
  const top = Math.max(0, safe.top);
  const right = Math.max(0, safe.right);
  const bottom = Math.max(0, safe.bottom);
  document.documentElement.style.setProperty('--safe-top', `${top}px`);
  document.documentElement.style.setProperty('--safe-right', `${right}px`);
  document.documentElement.style.setProperty('--safe-bottom', `${bottom}px`);
  if (anchorEl) {
    anchorEl.style.top = `${top}px`;
    anchorEl.style.right = `${right}px`;
    anchorEl.style.bottom = `${bottom}px`;
    anchorEl.style.left = '0px';
  }
  const hud = document.getElementById('hud');
  if (hud) hud.style.paddingTop = `${Math.max(12, top + 6)}px`;
  const topBtn = document.getElementById('btn-top-action');
  if (topBtn) {
    topBtn.style.top = `${Math.max(12, top + 8)}px`;
    topBtn.style.right = `${Math.max(12, right + 12)}px`;
  }
};

const showDot = (fracX: number, fracY: number) => {
  const now = performance.now();
  if (now - lastDotAt < 380) return;
  lastDotAt = now;
  feed.showDemoDot(window.innerWidth * fracX, window.innerHeight * fracY);
};

const stepAutopilot = (dt: number) => {
  if (!isDemo || !api) return;
  const st = api.getState();
  if (st.phase === 'gameover') {
    demoCrashTimer += dt;
    if (demoCrashTimer >= 1.2) {
      demoCrashTimer = 0;
      demoTime = 0;
      roundNumber += 1;
      api.startDemo();
    }
    return;
  }
  if (st.phase !== 'playing') return;

  demoTime += dt;
  if (demoTime >= 22.0) {
    demoTime = 0;
    roundNumber += 1;
    api.startDemo();
    return;
  }

  // Evaluate hazard cost for each lane across oncoming window z ∈ [-48, 2]
  let bestLane = LANES[1];
  let bestCost = Infinity;
  for (const lx of LANES) {
    let cost = Math.abs(lx - st.pigX) * 0.45;
    for (const o of st.obstacles) {
      if (o.z > 2 || o.z < -48) continue;
      if (Math.abs(o.x - lx) < o.halfW + 0.95) {
        const urgency = 1 / Math.max(2, Math.abs(o.z));
        cost += (o.jumpable ? 12 : o.clearanceY >= 0.72 ? 10 : 40) * urgency * 10;
      }
    }
    if (cost < bestCost) {
      bestCost = cost;
      bestLane = lx;
    }
  }

  const dx = bestLane - st.pigX;
  if (Math.abs(dx) > 0.35) {
    const dir = dx > 0 ? 1 : -1;
    api.setSteer(dir);
    showDot(dir > 0 ? 0.68 : 0.32, 0.72);
  } else {
    api.setSteer(0);
  }

  const directHit = st.obstacles.find(
    (o) => o.z < 1 && o.z > -14 && Math.abs(o.x - st.pigX) < o.halfW + 0.8,
  );
  if (directHit) {
    if (directHit.jumpable && !st.isAirborne) {
      api.jump();
      showDot(0.5, 0.45);
    } else if (directHit.clearanceY >= 0.72) {
      api.setSlideHeld(true);
      showDot(0.5, 0.82);
    } else {
      api.setSlideHeld(false);
    }
  } else {
    api.setSlideHeld(false);
  }
};

window.addEventListener('keydown', (e) => {
  if (isDemo) return;
  if (['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight'].includes(e.code)) emitActed('move');
  if (['Space', 'KeyW', 'ArrowUp'].includes(e.code)) emitActed('jump');
  if (['KeyS', 'ArrowDown'].includes(e.code)) emitActed('slide');
});
window.addEventListener('touchmove', () => emitActed('move'), { passive: true });

setPigFeedHost({
  storage: feed.storage,
  disableExternalShare: true,
  onAttach(hostApi: PigHostApi) {
    api = hostApi;
    feed.connect({
      start(who) {
        isDemo = who === 'demo';
        demoTime = 0;
        demoCrashTimer = 0;
        if (isDemo) {
          hostApi.startDemo();
        } else {
          roundNumber += 1;
          hostApi.startHuman(true);
        }
      },
      pause() {
        hostApi.setPaused(true);
      },
      resume() {
        hostApi.setPaused(false);
      },
      mute(on) {
        hostApi.setMuted(on);
      },
      unlock() {
        hostApi.unlockAudio();
      },
      layout(safe) {
        applySafeArea(safe);
      },
      input(ev) {
        if (isDemo) return;
        if (ev.y < 0.55) {
          hostApi.jump();
          emitActed('jump');
        } else {
          emitActed('move');
        }
      },
      locale(lang) {
        const isEn = lang.toLowerCase().startsWith('en');
        document.documentElement.lang = isEn ? 'en' : 'zh-CN';
      },
      state() {
        const st = hostApi.getState();
        return {
          score: st.meters,
          best: Math.max(st.bestMeters, st.meters),
          round: roundNumber,
          label: isDemo ? 'DEMO' : `${Math.round(st.weightKg)} KG`,
          over: st.phase === 'gameover',
          audio: st.audioMuted ? 'none' : 'running',
          inPlay: st.phase === 'playing',
          personalScore: isDemo ? 0 : st.meters,
        };
      },
    });
  },
  onReady() {
    feed.ready();
  },
  onCrash(meters: number) {
    if (!isDemo) feed.ended(meters, 'completed');
  },
  onStep(dt: number) {
    stepAutopilot(dt);
  },
});

const initLocale = () => {
  const loc = xdI18n?.getLocale?.() || 'zh-CN';
  document.documentElement.lang = loc.toLowerCase().startsWith('en') ? 'en' : 'zh-CN';
};
initLocale();
xdI18n?.onLocaleChange?.((l) => {
  document.documentElement.lang = l.toLowerCase().startsWith('en') ? 'en' : 'zh-CN';
});

void import('../../src/main');
