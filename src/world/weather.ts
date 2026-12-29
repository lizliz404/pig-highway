/**
 * Bold Comic-Book Color Scripts for All 4 Weathers (`src/world/weather.ts`).
 * - `twilight`: vibrant tangerine-coral sunset + deep indigo-violet shadows + glossy cel-reflections
 * - `storm`: electric cobalt sky + stark white diagonal rain slashes + bright yellow lightning + navy street
 * - `sunny`: crisp turquoise anime sky + fluffy cel-clouds + warm sunlit asphalt + razor-sharp cel shadows
 * - `fog`: pastel teal & lavender graphic mist silhouettes + glowing amber headlight beams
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
  skySunDisc: number;
  sunDir: [number, number, number];
  cloudCoverage: number;
  cloudDarkColor: [number, number, number];
  cloudLitColor: [number, number, number];
  cloudOutlineHex: number;
  roseBandStrength: number;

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
  envIntensity: number;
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

  // Post-processing selective bloom (subtle punchy animated-film pop!)
  bloomStrength: number;
  bloomThreshold: number;
  beamOpacity: number;
  beamColor: number;

  // Particles & weather events
  precipMode: 'rain' | 'dust' | 'mist';
  rainColor: number;
  rainOpacity: number;
  rainWindX: number;
  rainSpeed: number;
  hasLightning: boolean;
  hasSunbeams: boolean;
  splashColor: [number, number, number];
}

export const WEATHER_ORDER: readonly WeatherId[] = ['twilight', 'storm', 'sunny', 'fog'];

export const WEATHER_PRESETS: Record<WeatherId, WeatherPreset> = {
  twilight: {
    id: 'twilight',
    label: 'CORAL TWILIGHT',
    shortLabel: 'TWILIGHT',
    skyZenith: 0x20134a,
    skyMid: 0x7b2c6f,
    skyHorizon: 0xff6e42,
    skySunGlow: 0xffcc4d,
    skySunDisc: 0xffe46b,
    sunDir: [0.06, 0.14, -1.0],
    cloudCoverage: 0.48,
    cloudDarkColor: [0.24, 0.11, 0.35],
    cloudLitColor: [1.0, 0.65, 0.42],
    cloudOutlineHex: 0x1c0d36,
    roseBandStrength: 0.85,

    toonKeyColor: 0xffc684,
    toonMidTint: 0x8a4d9e,
    toonShadowTint: 0x2c1652,
    toonRimColor: 0xffae42,
    toonRimStrength: 0.82,
    toonInkColor: 0x140b24,
    dotScale: 6.0,
    dotStrength: 0.46,

    fogColor: 0x4c235c,
    fogDensity: 0.0068,
    hemiSky: 0xff8f68,
    hemiGround: 0x2b174a,
    hemiIntensity: 1.15,
    keyColor: 0xffc278,
    keyIntensity: 2.0,
    keyPos: [14, 22, -40],
    rimColor: 0xff8c5a,
    rimIntensity: 1.1,
    envIntensity: 0.5,
    exposure: 1.0,

    wetness: 0.84,
    roadLightMult: 1.15,
    roadBaseColor: 0x251b45,
    roadShadeColor: 0x171030,
    roadShoulderColor: 0x3b265c,
    roadDashColor: 0xfff3df,
    roadCenterColor: 0xffb830,
    roadReflectTint: 0xff8254,
    puddleThreshold: 0.46,

    hillNearColor: 0x281345,
    hillFarColor: 0x461c63,
    vergeColor: 0x32184a,

    bloomStrength: 0.12,
    bloomThreshold: 1.38,
    beamOpacity: 0.24,
    beamColor: 0xffcf54,

    precipMode: 'rain',
    rainColor: 0xffd7b8,
    rainOpacity: 0.42,
    rainWindX: 0.55,
    rainSpeed: 24.0,
    hasLightning: false,
    hasSunbeams: false,
    splashColor: [1.0, 0.82, 0.65],
  },

  storm: {
    id: 'storm',
    label: 'COBALT STORM',
    shortLabel: 'STORM',
    skyZenith: 0x071a52,
    skyMid: 0x1445a8,
    skyHorizon: 0x3290f5,
    skySunGlow: 0xffe438,
    skySunDisc: 0x7ae2ff,
    sunDir: [-0.28, 0.28, -1.0],
    cloudCoverage: 0.78,
    cloudDarkColor: [0.06, 0.14, 0.36],
    cloudLitColor: [0.34, 0.62, 1.0],
    cloudOutlineHex: 0x071130,
    roseBandStrength: 0.0,

    toonKeyColor: 0xb0e2ff,
    toonMidTint: 0x2856ba,
    toonShadowTint: 0x0b1a4d,
    toonRimColor: 0x47f0ff,
    toonRimStrength: 0.92,
    toonInkColor: 0x090f24,
    dotScale: 6.0,
    dotStrength: 0.50,

    fogColor: 0x123278,
    fogDensity: 0.0086,
    hemiSky: 0x62b2ff,
    hemiGround: 0x0c1b47,
    hemiIntensity: 1.05,
    keyColor: 0xbce6ff,
    keyIntensity: 1.85,
    keyPos: [-16, 26, -34],
    rimColor: 0x4ce8ff,
    rimIntensity: 1.25,
    envIntensity: 0.45,
    exposure: 1.0,

    wetness: 0.96,
    roadLightMult: 1.38,
    roadBaseColor: 0x12224d,
    roadShadeColor: 0x0a1433,
    roadShoulderColor: 0x1a3269,
    roadDashColor: 0xeaf7ff,
    roadCenterColor: 0xffe438,
    roadReflectTint: 0x52c4ff,
    puddleThreshold: 0.34,

    hillNearColor: 0x0c1d4a,
    hillFarColor: 0x163278,
    vergeColor: 0x0e2152,

    bloomStrength: 0.15,
    bloomThreshold: 1.36,
    beamOpacity: 0.30,
    beamColor: 0xffe95c,

    precipMode: 'rain',
    rainColor: 0xffffff,
    rainOpacity: 0.78,
    rainWindX: 5.2,
    rainSpeed: 34.0,
    hasLightning: true,
    hasSunbeams: false,
    splashColor: [0.68, 0.94, 1.0],
  },

  sunny: {
    id: 'sunny',
    label: 'ANIME SUNNY',
    shortLabel: 'SUNNY',
    skyZenith: 0x0088d6,
    skyMid: 0x1ec2f5,
    skyHorizon: 0xaef3ff,
    skySunGlow: 0xfff5a8,
    skySunDisc: 0xfff578,
    sunDir: [0.42, 0.56, -0.71],
    cloudCoverage: 0.34,
    cloudDarkColor: [0.58, 0.78, 0.96],
    cloudLitColor: [1.0, 0.99, 0.94],
    cloudOutlineHex: 0x1a568a,
    roseBandStrength: 0.0,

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
    envIntensity: 0.55,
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
    beamColor: 0xfff29a,

    precipMode: 'dust',
    rainColor: 0xfff3a8,
    rainOpacity: 0.45,
    rainWindX: 0.75,
    rainSpeed: 3.6,
    hasLightning: false,
    hasSunbeams: true,
    splashColor: [1.0, 0.94, 0.76],
  },

  fog: {
    id: 'fog',
    label: 'PASTEL MIST',
    shortLabel: 'FOG',
    skyZenith: 0x6ea8b8,
    skyMid: 0xb1a4d9,
    skyHorizon: 0xf2d9eb,
    skySunGlow: 0xffcf88,
    skySunDisc: 0xffe09c,
    sunDir: [0.12, 0.18, -1.0],
    cloudCoverage: 0.58,
    cloudDarkColor: [0.64, 0.58, 0.78],
    cloudLitColor: [0.98, 0.90, 0.96],
    cloudOutlineHex: 0x453f6e,
    roseBandStrength: 0.32,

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
    envIntensity: 0.5,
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
    beamOpacity: 0.46,
    beamColor: 0xffb833,

    precipMode: 'mist',
    rainColor: 0xf5ecff,
    rainOpacity: 0.38,
    rainWindX: 0.55,
    rainSpeed: 4.8,
    hasLightning: false,
    hasSunbeams: false,
    splashColor: [0.92, 0.86, 1.0],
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
