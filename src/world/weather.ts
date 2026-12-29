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
    cloudCoverage: 0.72,
    cloudDarkColor: [0.06, 0.08, 0.13],
    cloudLitColor: [0.36, 0.28, 0.34],
    roseBandStrength: 0.55,
    fogColor: 0x0d121d,
    fogDensity: 0.0086,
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
      skyZenith: 0x160a38,
      skyMid: 0x99125d,
      skyHorizon: 0xff2b78,
      skySunGlow: 0xeaff29,
      skySunDisc: 0xf0ff38,
      cloudCoverage: 0.48,
      cloudDarkColor: [0.18, 0.05, 0.30],
      cloudLitColor: [1.0, 0.24, 0.58],
      cloudHex: 0xffb8e0,
      toonKeyColor: 0xfff36e,
      toonMidTint: 0x94208a,
      toonShadowTint: 0x1d0b3d,
      toonRimColor: 0x00f0ff,
      toonRimStrength: 1.05,
      toonInkColor: 0x0b0517,
      dotScale: 5.8,
      dotStrength: 0.50,
      fogColor: 0x2d0e4d,
      fogDensity: 0.0068,
      hemiSky: 0xff4fa0,
      hemiGround: 0x14082b,
      hemiIntensity: 1.15,
      keyColor: 0xfff08a,
      keyIntensity: 2.05,
      keyPos: [14, 22, -40],
      rimColor: 0x00e8ff,
      rimIntensity: 1.25,
      exposure: 1.02,
      wetness: 0.88,
      roadLightMult: 1.15,
      roadBaseColor: 0x180e33,
      roadShadeColor: 0x0d0720,
      roadShoulderColor: 0x2c1147,
      roadDashColor: 0xf7ffef,
      roadCenterColor: 0xeaff24,
      roadReflectTint: 0xff2e8a,
      puddleThreshold: 0.44,
      hillNearColor: 0x1f0a38,
      hillFarColor: 0x4b0c59,
      vergeColor: 0x230b3b,
      bloomStrength: 0.14,
      bloomThreshold: 1.38,
      beamOpacity: 0.036,
      rainColor: 0xffc8e8,
      rainOpacity: 0.46,
      rainWindX: 0.65,
      rainSpeed: 24.0,
      hasSunbeams: false,
      splashColor: [0.0, 0.96, 1.0],
    },
  },

  storm: {
    id: 'storm',
    label: 'TORRENTIAL STORM',
    shortLabel: 'STORM',
    skyZenith: 0x050912,
    skyMid: 0x101828,
    skyHorizon: 0x1e2c3e,
    skySunGlow: 0x6088b8,
    sunDir: [-0.25, 0.22, -1.0],
    cloudCoverage: 0.94,
    cloudDarkColor: [0.025, 0.035, 0.06],
    cloudLitColor: [0.15, 0.21, 0.31],
    roseBandStrength: 0.06,
    fogColor: 0x080d18,
    fogDensity: 0.0112,
    hemiSky: 0x3b5375,
    hemiGround: 0x0e1218,
    hemiIntensity: 0.54,
    keyColor: 0x90b4e0,
    keyIntensity: 1.25,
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
      skyZenith: 0x050d33,
      skyMid: 0x12267d,
      skyHorizon: 0x00b8ff,
      skySunGlow: 0xf2ff24,
      skySunDisc: 0x00f5ff,
      cloudCoverage: 0.78,
      cloudDarkColor: [0.05, 0.06, 0.25],
      cloudLitColor: [0.16, 0.68, 1.0],
      cloudHex: 0x4da6ff,
      toonKeyColor: 0xaef6ff,
      toonMidTint: 0x382a9c,
      toonShadowTint: 0x0a0e38,
      toonRimColor: 0xff1f88,
      toonRimStrength: 1.05,
      toonInkColor: 0x06091a,
      dotScale: 5.8,
      dotStrength: 0.52,
      fogColor: 0x0f1a54,
      fogDensity: 0.0086,
      hemiSky: 0x38d6ff,
      hemiGround: 0x140a36,
      hemiIntensity: 1.05,
      keyColor: 0x8ef5ff,
      keyIntensity: 1.9,
      keyPos: [-16, 26, -34],
      rimColor: 0xff288f,
      rimIntensity: 1.3,
      exposure: 1.02,
      wetness: 0.96,
      roadLightMult: 1.38,
      roadBaseColor: 0x0d1236,
      roadShadeColor: 0x060921,
      roadShoulderColor: 0x1a154d,
      roadDashColor: 0xeaffff,
      roadCenterColor: 0xf0ff1a,
      roadReflectTint: 0x00e5ff,
      puddleThreshold: 0.34,
      hillNearColor: 0x091136,
      hillFarColor: 0x26125c,
      vergeColor: 0x0c1138,
      bloomStrength: 0.14,
      bloomThreshold: 1.42,
      beamOpacity: 0.028,
      rainColor: 0xd8fbff,
      rainOpacity: 0.78,
      rainWindX: 5.2,
      rainSpeed: 34.0,
      hasSunbeams: false,
      splashColor: [1.0, 0.24, 0.62],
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
