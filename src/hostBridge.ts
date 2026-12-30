/**
 * Typed host bridge contract shared between standalone web, TapTap Play feed,
 * and Bilibili Toy runtimes (`src/hostBridge.ts`).
 */

export interface PigHostStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface PigHostObstacle {
  kind: string;
  x: number;
  z: number;
  halfW: number;
  halfLen: number;
  jumpable: boolean;
  clearanceY: number;
}

export interface PigHostStateSnapshot {
  phase: string;
  meters: number;
  weightKg: number;
  bestMeters: number;
  closeCount: number;
  pigX: number;
  isAirborne: boolean;
  isSliding: boolean;
  assetsReady: boolean;
  audioMuted: boolean;
  obstacles: PigHostObstacle[];
}

export interface PigHostApi {
  startDemo: () => void;
  startHuman: (continueRun: boolean) => void;
  setPaused: (paused: boolean) => void;
  setMuted: (muted: boolean) => void;
  unlockAudio: () => void;
  setSteer: (dir: number) => void;
  jump: () => void;
  setSlideHeld: (held: boolean) => void;
  getState: () => PigHostStateSnapshot;
}

export interface PigFeedHostBridge {
  storage?: PigHostStorage;
  disableExternalShare?: boolean;
  onAttach?: (api: PigHostApi) => void;
  onReady?: () => void;
  onCrash?: (meters: number) => void;
  onActed?: (action: 'move' | 'jump' | 'slide') => void;
  onStep?: (dt: number) => void;
}

type PigHostWindow = Window & {
  __PIG_FEED_HOOK__?: PigFeedHostBridge;
};

export function getPigFeedHost(): PigFeedHostBridge | undefined {
  return (window as PigHostWindow).__PIG_FEED_HOOK__;
}

export function setPigFeedHost(bridge: PigFeedHostBridge): void {
  (window as PigHostWindow).__PIG_FEED_HOOK__ = bridge;
}
