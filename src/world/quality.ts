/**
 * Adaptive quality tiering (`src/world/quality.ts`).
 * Keeps real-time planar reflections & selective bloom crisp on desktop GPUs
 * while scaling gracefully on mobile / integrated graphics.
 */
export type QualityTier = 'high' | 'medium' | 'low';

export interface QualityProfile {
  tier: QualityTier;
  pixelRatio: number;
  enablePlanarReflection: boolean;
  reflectionScale: number;
  enableBloom: boolean;
  shadowMapSize: number;
  rainCount: number;
  sprayMaxParticles: number;
}

export function detectQualityProfile(): QualityProfile {
  const isTouch = typeof window !== 'undefined' &&
    (('ontouchstart' in window) || navigator.maxTouchPoints > 0);
  const w = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const mem = typeof navigator !== 'undefined'
    ? ((navigator as unknown as { deviceMemory?: number }).deviceMemory ?? 8)
    : 8;
  const cores = typeof navigator !== 'undefined' ? (navigator.hardwareConcurrency ?? 8) : 8;
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;

  if (mem <= 2 || cores <= 2) {
    return {
      tier: 'low',
      pixelRatio: Math.min(dpr, 1.25),
      enablePlanarReflection: false,
      reflectionScale: 0.25,
      enableBloom: false,
      shadowMapSize: 512,
      rainCount: 380,
      sprayMaxParticles: 240,
    };
  }

  if (isTouch || w < 820 || mem <= 4) {
    return {
      tier: 'medium',
      pixelRatio: Math.min(dpr, 1.5),
      enablePlanarReflection: true,
      reflectionScale: 0.35,
      enableBloom: false, // saves mobile GPU fill-rate per audit!
      shadowMapSize: 512,
      rainCount: 550,
      sprayMaxParticles: 360,
    };
  }

  return {
    tier: 'high',
    pixelRatio: Math.min(dpr, 2.0),
    enablePlanarReflection: true,
    reflectionScale: 0.5,
    enableBloom: true,
    shadowMapSize: 2048,
    rainCount: 1100,
    sprayMaxParticles: 650,
  };
}
