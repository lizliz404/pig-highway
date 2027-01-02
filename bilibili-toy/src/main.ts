import { createToyBridge } from '../toy-kit/runtime';
import { setPigFeedHost } from '../../src/hostBridge';

document.documentElement.lang = 'zh-CN';

const BEST_KEY = 'pig_highway_best_v1';
const RANK_ID = 1;

const toyBridge = createToyBridge();
void toyBridge.setContainerMode({ orientation: 'portrait', immersive: true });

toyBridge.onSafeAreaChange((safe) => {
  document.documentElement.style.setProperty('--safe-top', `${safe.top}px`);
  document.documentElement.style.setProperty('--safe-right', `${safe.right}px`);
  document.documentElement.style.setProperty('--safe-bottom', `${safe.bottom}px`);
  const hud = document.getElementById('hud');
  if (hud) hud.style.paddingTop = `${Math.max(12, safe.top + 6)}px`;
  const topBtn = document.getElementById('btn-top-action');
  if (topBtn) {
    topBtn.style.top = `${Math.max(12, safe.top + 8)}px`;
    topBtn.style.right = `${Math.max(12, safe.right + 12)}px`;
  }
});

setPigFeedHost({
  disableExternalShare: true,
  storage: {
    getItem: (key: string) => toyBridge.getLocal(key),
    setItem: (key: string, value: string) => {
      toyBridge.setLocal(key, value);
      void toyBridge.saveCloudBatch({ [BEST_KEY]: value });
    },
  },
  onCrash(meters: number) {
    void toyBridge.flushCloud();
    void toyBridge.submitScore(RANK_ID, meters);
  },
});

void import('../../src/main');
