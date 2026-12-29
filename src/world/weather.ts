/**
 * Randomized Highway Weather / Atmosphere Presets (`src/world/weather.ts`).
 * Pure replaceable visual-pack configuration driving sky, clouds, fog,
 * lighting, wet-asphalt reflection vs dry shimmer, wind-slanted rain,
 * sunny dust motes, and distant storm lightning flashes!
 */

export type WeatherId = 'storm' | 'twilight' | 'sunny' | 'fog';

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
