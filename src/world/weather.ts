/**
 * Randomized Highway Weather / Atmosphere Presets (`src/world/weather.ts`).
 * Pure replaceable visual-pack configuration driving sky, clouds, fog,
 * lighting, wet-asphalt reflection vs dry shimmer, wind-slanted rain,
 * sunny dust motes, and distant storm lightning flashes!
 */

export type WeatherId = 'storm' | 'twilight' | 'sunny' | 'fog';

export interface ComicWeatherScript {
  label: string;
  skyZenith: number;
  skyMid: number;
  skyHorizon: number;
  skySunGlow: number;
  skySunDisc: number;
  cloudCoverage: number;
  cloudDarkColor: [number, number, number];
  cloudLitColor: [number, number, number];
  cloudHex: number;

  // Global Toon / Ben-Day Halftone color script
  toonKeyColor: number;
  toonMidTint: number;
  toonShadowTint: number;
  toonRimColor: number;
  toonRimStrength: number;
  toonInkColor: number;
  dotScale: number;
  dotStrength: number;

  // Fog & lighting
  fogColor: number;
  fogDensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  keyColor: number;
  keyIntensity: number;
  keyPos: [number, number, number];
  rimColor: number;
  rimIntensity: number;
  exposure: number;

  // Stylized graphic road behavior
  wetness: number;
  roadLightMult: number;
  roadBaseColor: number;
  roadShadeColor: number;
  roadShoulderColor: number;
  roadDashColor: number;
  roadCenterColor: number;
  roadReflectTint: number;
  puddleThreshold: number;

  // Hills & stylized foliage colors
  hillNearColor: number;
  hillFarColor: number;
  vergeColor: number;

  // Post-processing selective bloom
  bloomStrength: number;
  bloomThreshold: number;
  beamOpacity: number;

  // Particles & weather events
  rainColor: number;
  rainOpacity: number;
  rainWindX: number;
  rainSpeed: number;
  hasSunbeams: boolean;
  splashColor: [number, number, number];
}

export interface WeatherPreset {
  id: WeatherId;
  label: string;
  shortLabel: string;

  // Sky dome shader colors (hex sRGB, converted via THREE.Color)
  skyZenith: number;
  skyMid: number;
  skyHorizon: number;
  skySunGlow: number;
  sunDir: [number, number, number];
  cloudCoverage: number;      // 0.25 cumulus -> 0.92 overcast storm deck
  cloudDarkColor: [number, number, number];
  cloudLitColor: [number, number, number];
  roseBandStrength: number;

  // Fog & lighting
  fogColor: number;
  fogDensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  keyColor: number;
  keyIntensity: number;
  keyPos: [number, number, number];
  rimColor: number;
  rimIntensity: number;
  envIntensity: number;
  exposure: number;

  // Road optical behavior
  wetness: number;            // 0.04 dry sunny tarmac -> 0.96 deep mirror storm
  roadLightMult: number;      // scales headlight/streetlight specular ribbons
  roadBaseBrightness: number; // keeps sunny tarmac bright slate, storm obsidian!
  puddleThreshold: number;    // lower = bigger puddles

  // Post-processing selective bloom
  bloomStrength: number;
  bloomThreshold: number;
  beamOpacity: number; // volumetric headlight cone opacity (0.0 in bright sunny day!)

  // Particles & weather events
  precipMode: 'rain' | 'dust' | 'mist';
  rainOpacity: number;
  rainWindX: number;          // slanted crosswind speed
  rainSpeed: number;
  hasLightning: boolean;
  splashColor: [number, number, number]; // water spray vs warm road dust in sunny!

  // Paired Spider-Verse comic color script (swapped live via T / STYLE button!)
  comic: ComicWeatherScript;
}

export const WEATHER_ORDER: readonly WeatherId[] = ['twilight', 'storm', 'sunny', 'fog'];

export const WEATHER_PRESETS: Record<WeatherId, WeatherPreset> = {
  twilight: {
    id: 'twilight',
    label: 'WET TWILIGHT',
    shortLabel: 'TWILIGHT',
    skyZenith: 0x0c1322,
    skyMid: 0x232a3e,
    skyHorizon: 0x5c4138,
    skySunGlow: 0xff8e3c,
    sunDir: [0.08, 0.14, -1.0],
    cloudCoverage: 0.78,
    cloudDarkColor: [0.016, 0.020, 0.038],
    cloudLitColor: [0.14, 0.088, 0.11],
    roseBandStrength: 0.48,
    fogColor: 0x090c16,
    fogDensity: 0.0102,
    hemiSky: 0x5d7298,
    hemiGround: 0x18151b,
    hemiIntensity: 0.62,
    keyColor: 0xffa85c,
    keyIntensity: 1.65,
    keyPos: [14, 18, -42],
    rimColor: 0xffcca8,
    rimIntensity: 0.72,
    envIntensity: 0.50,
    exposure: 0.86,
    wetness: 0.80,
    roadLightMult: 1.0,
    roadBaseBrightness: 1.0,
    puddleThreshold: 0.45,
    bloomStrength: 0.20,
    bloomThreshold: 1.32,
    beamOpacity: 0.044,
    precipMode: 'rain',
    rainOpacity: 0.28,
    rainWindX: 0.22,
    rainSpeed: 24.0,
    hasLightning: false,
    splashColor: [0.72, 0.88, 1.0],
    comic: {
      label: 'NEON TWILIGHT',
      // Grounded moody Hong Kong dusk palette inspired directly by witness-ref-02/04/05:
      // smoky slate/plum/olive neutrals so magenta, cyan & acid-yellow neon HIT with cinema contrast!
      skyZenith: 0x1a152e,
      skyMid: 0x45284c,
      skyHorizon: 0x9c4666,
      skySunGlow: 0xf0c969,
      skySunDisc: 0xffe678,
      cloudCoverage: 0.48,
      cloudDarkColor: [0.16, 0.11, 0.22],
      cloudLitColor: [0.76, 0.42, 0.50],
      cloudHex: 0xd9a8b8,
      toonKeyColor: 0xffe8c2,
      toonMidTint: 0x5c4f6e,
      toonShadowTint: 0x1c1729,
      toonRimColor: 0x26e8f2,
      toonRimStrength: 0.72,
      toonInkColor: 0x120d17,
      dotScale: 6.2,
      dotStrength: 0.42,
      fogColor: 0x2b2238,
      fogDensity: 0.0068,
      hemiSky: 0x8f7a9e,
      hemiGround: 0x241d2e,
      hemiIntensity: 1.05,
      keyColor: 0xffdfb0,
      keyIntensity: 1.95,
      keyPos: [14, 22, -40],
      rimColor: 0xff3b9a,
      rimIntensity: 0.85,
      exposure: 1.0,
      wetness: 0.88,
      roadLightMult: 1.15,
      roadBaseColor: 0x1d1c2e,
      roadShadeColor: 0x100f1c,
      roadShoulderColor: 0x2c283d,
      roadDashColor: 0xf2ebd9,
      roadCenterColor: 0xe6c835,
      roadReflectTint: 0xff2b8e,
      puddleThreshold: 0.44,
      hillNearColor: 0x1e222e,
      hillFarColor: 0x362d47,
      vergeColor: 0x252736,
      bloomStrength: 0.13,
      bloomThreshold: 1.38,
      beamOpacity: 0.036,
      rainColor: 0xe6d8e3,
      rainOpacity: 0.42,
      rainWindX: 0.65,
      rainSpeed: 24.0,
      hasSunbeams: false,
      splashColor: [0.35, 0.92, 0.96],
    },
  },

  storm: {
    id: 'storm',
    label: 'TORRENTIAL STORM',
    shortLabel: 'STORM',
    skyZenith: 0x020409,
    skyMid: 0x060b16,
    skyHorizon: 0x121c2c,
    skySunGlow: 0x355482,
    sunDir: [-0.25, 0.22, -1.0],
    cloudCoverage: 0.95,
    cloudDarkColor: [0.004, 0.007, 0.015],
    cloudLitColor: [0.045, 0.062, 0.102],
    roseBandStrength: 0.02,
    fogColor: 0x04070f,
    fogDensity: 0.0132,
    hemiSky: 0x223452,
    hemiGround: 0x080a10,
    hemiIntensity: 0.44,
    keyColor: 0x7ca6dc,
    keyIntensity: 1.05,
    keyPos: [-16, 22, -36],
    rimColor: 0x7098cc,
    rimIntensity: 0.72,
    envIntensity: 0.44,
    exposure: 0.94,
    wetness: 0.98,
    roadLightMult: 1.35,
    roadBaseBrightness: 0.86,
    puddleThreshold: 0.30,
    bloomStrength: 0.26,
    bloomThreshold: 1.18,
    beamOpacity: 0.068,
    precipMode: 'rain',
    rainOpacity: 0.46,
    rainWindX: 2.35,
    rainSpeed: 31.0,
    hasLightning: true,
    splashColor: [0.76, 0.90, 1.0],
    comic: {
      label: 'ELECTRIC STORM',
      // Moody smoky teal-indigo Hong Kong rainstorm (witness-ref-05) with surgical magenta/cyan/acid-yellow neon hits!
      skyZenith: 0x121d2b,
      skyMid: 0x243b4d,
      skyHorizon: 0x4f788a,
      skySunGlow: 0xeef24b,
      skySunDisc: 0x52f2ff,
      cloudCoverage: 0.78,
      cloudDarkColor: [0.09, 0.13, 0.21],
      cloudLitColor: [0.30, 0.46, 0.56],
      cloudHex: 0x628094,
      toonKeyColor: 0xcbe8eb,
      toonMidTint: 0x3b4d63,
      toonShadowTint: 0x101624,
      toonRimColor: 0xff268e,
      toonRimStrength: 0.78,
      toonInkColor: 0x0b0e14,
      dotScale: 6.2,
      dotStrength: 0.44,
      fogColor: 0x1e2c3d,
      fogDensity: 0.0086,
      hemiSky: 0x688ea3,
      hemiGround: 0x181b26,
      hemiIntensity: 1.0,
      keyColor: 0xc7e6ed,
      keyIntensity: 1.75,
      keyPos: [-16, 26, -34],
      rimColor: 0x24e6f5,
      rimIntensity: 0.92,
      exposure: 1.0,
      wetness: 0.96,
      roadLightMult: 1.38,
      roadBaseColor: 0x161d2b,
      roadShadeColor: 0x0b0f1a,
      roadShoulderColor: 0x242a3b,
      roadDashColor: 0xeaf2f0,
      roadCenterColor: 0xe8da38,
      roadReflectTint: 0x2ad9eb,
      puddleThreshold: 0.34,
      hillNearColor: 0x141d26,
      hillFarColor: 0x24303e,
      vergeColor: 0x172029,
      bloomStrength: 0.12,
      bloomThreshold: 1.42,
      beamOpacity: 0.028,
      rainColor: 0xd8eaed,
      rainOpacity: 0.72,
      rainWindX: 5.2,
      rainSpeed: 34.0,
      hasSunbeams: false,
      splashColor: [0.95, 0.32, 0.65],
    },
  },

  sunny: {
    id: 'sunny',
    label: 'BLAZING SUNNY',
    shortLabel: 'SUNNY',
    skyZenith: 0x1c65b8,
    skyMid: 0x4f9ae6,
    skyHorizon: 0xcbe4f7,
    skySunGlow: 0xfff0b8,
    sunDir: [0.42, 0.56, -0.71],
    cloudCoverage: 0.34,
    cloudDarkColor: [0.76, 0.82, 0.88],
    cloudLitColor: [1.0, 0.99, 0.96],
    roseBandStrength: 0.0,
    fogColor: 0xb7d4ea,
    fogDensity: 0.0044,
    hemiSky: 0x9cd2ff,
    hemiGround: 0x7c6852,
    hemiIntensity: 1.25,
    keyColor: 0xfff4d6,
    keyIntensity: 3.1,
    keyPos: [26, 36, -28],
    rimColor: 0xdff0ff,
    rimIntensity: 0.72,
    envIntensity: 0.88,
    exposure: 0.94,
    wetness: 0.05,
    roadLightMult: 0.28,
    roadBaseBrightness: 2.15,
    puddleThreshold: 0.92,
    bloomStrength: 0.12,
    bloomThreshold: 1.65,
    beamOpacity: 0.0, // zero glowing headlight triangles at bright noon!
    precipMode: 'dust',
    rainOpacity: 0.28,
    rainWindX: 0.65,
    rainSpeed: 3.2,
    hasLightning: false,
    splashColor: [0.92, 0.82, 0.66], // dry dusty skid!
    comic: {
      label: 'ANIME SUNNY',
      skyZenith: 0x0088d6,
      skyMid: 0x1ec2f5,
      skyHorizon: 0xaef3ff,
      skySunGlow: 0xfff5a8,
      skySunDisc: 0xfff578,
      cloudCoverage: 0.34,
      cloudDarkColor: [0.58, 0.78, 0.96],
      cloudLitColor: [1.0, 0.99, 0.94],
      cloudHex: 0xffffff,
      toonKeyColor: 0xfff6cf,
      toonMidTint: 0x4ca6e6,
      toonShadowTint: 0x265c9e,
      toonRimColor: 0xfff28a,
      toonRimStrength: 0.65,
      toonInkColor: 0x13162b,
      dotScale: 6.2,
      dotStrength: 0.34,
      fogColor: 0x8be4ff,
      fogDensity: 0.0042,
      hemiSky: 0xa8e8ff,
      hemiGround: 0x7a685c,
      hemiIntensity: 1.35,
      keyColor: 0xfff4c4,
      keyIntensity: 2.8,
      keyPos: [26, 36, -24],
      rimColor: 0xfff6b0,
      rimIntensity: 0.9,
      exposure: 1.0,
      wetness: 0.06,
      roadLightMult: 0.35,
      roadBaseColor: 0x434a66,
      roadShadeColor: 0x2d334d,
      roadShoulderColor: 0x5c6482,
      roadDashColor: 0xffffff,
      roadCenterColor: 0xffc824,
      roadReflectTint: 0xa8ecff,
      puddleThreshold: 0.92,
      hillNearColor: 0x29a66b,
      hillFarColor: 0x43bfe0,
      vergeColor: 0x58cc58,
      bloomStrength: 0.08,
      bloomThreshold: 1.42,
      beamOpacity: 0.0,
      rainColor: 0xfff3a8,
      rainOpacity: 0.45,
      rainWindX: 0.75,
      rainSpeed: 3.6,
      hasSunbeams: true,
      splashColor: [1.0, 0.94, 0.76],
    },
  },

  fog: {
    id: 'fog',
    label: 'FOGGY DAWN',
    shortLabel: 'FOG',
    skyZenith: 0x3b4958,
    skyMid: 0x6f7f8c,
    skyHorizon: 0xb6bec2,
    skySunGlow: 0xf0d2a8,
    sunDir: [0.12, 0.16, -1.0],
    cloudCoverage: 0.88,
    cloudDarkColor: [0.36, 0.40, 0.44],
    cloudLitColor: [0.72, 0.74, 0.72],
    roseBandStrength: 0.12,
    fogColor: 0x8d979c,
    fogDensity: 0.0245,
    hemiSky: 0xc2cdd1,
    hemiGround: 0x454a4d,
    hemiIntensity: 1.28,
    keyColor: 0xffdfc0,
    keyIntensity: 1.45,
    keyPos: [10, 16, -45],
    rimColor: 0xcad6d8,
    rimIntensity: 0.8,
    envIntensity: 0.65,
    exposure: 1.0,
    wetness: 0.36,
    roadLightMult: 0.92,
    roadBaseBrightness: 1.35,
    puddleThreshold: 0.62,
    bloomStrength: 0.24,
    bloomThreshold: 1.15,
    beamOpacity: 0.068,
    precipMode: 'mist',
    rainOpacity: 0.16,
    rainWindX: 0.45,
    rainSpeed: 5.5,
    hasLightning: false,
    splashColor: [0.84, 0.89, 0.92],
    comic: {
      label: 'PASTEL MIST',
      skyZenith: 0x6ea8b8,
      skyMid: 0xb1a4d9,
      skyHorizon: 0xf2d9eb,
      skySunGlow: 0xffcf88,
      skySunDisc: 0xffe09c,
      cloudCoverage: 0.58,
      cloudDarkColor: [0.64, 0.58, 0.78],
      cloudLitColor: [0.98, 0.90, 0.96],
      cloudHex: 0xf5e8f8,
      toonKeyColor: 0xffe8c2,
      toonMidTint: 0x8d82ba,
      toonShadowTint: 0x4c4878,
      toonRimColor: 0xffba52,
      toonRimStrength: 0.85,
      toonInkColor: 0x262040,
      dotScale: 6.2,
      dotStrength: 0.36,
      fogColor: 0xc2b8df,
      fogDensity: 0.0175,
      hemiSky: 0xdad0f2,
      hemiGround: 0x5c5b82,
      hemiIntensity: 1.3,
      keyColor: 0xffd79e,
      keyIntensity: 1.5,
      keyPos: [10, 18, -42],
      rimColor: 0xffc05e,
      rimIntensity: 1.0,
      exposure: 1.0,
      wetness: 0.42,
      roadLightMult: 1.05,
      roadBaseColor: 0x4a4c70,
      roadShadeColor: 0x353757,
      roadShoulderColor: 0x64648c,
      roadDashColor: 0xf7f2ff,
      roadCenterColor: 0xffb83d,
      roadReflectTint: 0xffca7a,
      puddleThreshold: 0.58,
      hillNearColor: 0x768cb0,
      hillFarColor: 0xa29cc9,
      vergeColor: 0x699499,
      bloomStrength: 0.14,
      bloomThreshold: 1.36,
      beamOpacity: 0.072,
      rainColor: 0xf5ecff,
      rainOpacity: 0.38,
      rainWindX: 0.55,
      rainSpeed: 4.8,
      hasSunbeams: false,
      splashColor: [0.92, 0.86, 1.0],
    },
  },
};

export function pickRandomWeather(exclude?: WeatherId): WeatherId {
  const pool = exclude ? WEATHER_ORDER.filter((w) => w !== exclude) : [...WEATHER_ORDER];
  return pool[Math.floor(Math.random() * pool.length)];
}

export function nextWeather(current: WeatherId): WeatherId {
  const idx = WEATHER_ORDER.indexOf(current);
  return WEATHER_ORDER[(idx + 1) % WEATHER_ORDER.length];
}
