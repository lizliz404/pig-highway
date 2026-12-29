/**
 * Photorealistic Wet Asphalt Shader (`src/world/road.ts`) — V4 Optical Upgrade.
 * Original WebGL2 GLSL3 shader inspired by optical motorway rendering:
 * - True `textureLod()` 6-tap view-ray-aligned mipmapped planar reflection streaking!
 * - Real oil-drip center lanes, darker asphalt repair patches with thin tar seams,
 *   sand/gravel wet edge gutters, and `fwidth()` anti-aliased weathered markings!
 * - Real-time receding dry tire-track wakes behind oncoming vehicles (`uTireWakes[8]`)
 * - Inverse-square directional headlight cone illumination pools + sodium streetlight pools
 * - Physical Schlick Fresnel (`F0 = 0.02`) + HDR soft knee + zero wasted pass in sunny weather
 */
import {
  Color,
  GLSL3,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  Mesh,
  PerspectiveCamera,
  Plane,
  PlaneGeometry,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  type WebGLRenderer,
} from 'three';
import { LANE_WIDTH, ROAD_CARRIAGE_WIDTH, ROAD_TOTAL_WIDTH } from '../config';
import type { RoadPbrMaps } from '../assets/loaders';
import type { QualityProfile } from './quality';
import type { ArtStyle } from './style';
import type { ComicWeatherScript } from './weather';

export const MAX_ROAD_LIGHTS = 12;
export const MAX_TIRE_WAKES = 8;

const BIAS_MATRIX = new Matrix4().set(
  0.5, 0.0, 0.0, 0.5,
  0.0, 0.5, 0.0, 0.5,
  0.0, 0.0, 0.5, 0.5,
  0.0, 0.0, 0.0, 1.0,
);

export class WetHighwayRoad {
  readonly mesh: Mesh;
  readonly material: ShaderMaterial;

  private reflectRT: WebGLRenderTarget | null = null;
  private reflectCam: PerspectiveCamera | null = null;
  private readonly textureMatrix = new Matrix4();
  private readonly clipPlane = new Plane(new Vector3(0, 1, 0), 0.03);
  private readonly tmpDir = new Vector3();
  private readonly tmpTarget = new Vector3();

  private readonly lightPosInt: Vector4[];
  private readonly lightColors: Vector3[];
  private readonly tireWakes: Vector4[]; // (x, z, halfAxleTrack, active>0)
  private planarEnabled: boolean;
  private reflectionScale: number;
  private lastW = 0;
  private lastH = 0;
  private scrollDist = 0;

  constructor(
    scene: Scene,
    quality: QualityProfile,
    fogColorHex: number,
    fogDensity: number,
    asphaltPbr: RoadPbrMaps,
  ) {
    this.planarEnabled = quality.enablePlanarReflection;
    this.reflectionScale = quality.reflectionScale;

    this.lightPosInt = Array.from({ length: MAX_ROAD_LIGHTS }, () => new Vector4(0, -100, 0, 0));
    this.lightColors = Array.from({ length: MAX_ROAD_LIGHTS }, () => new Vector3(1, 1, 1));
    this.tireWakes = Array.from({ length: MAX_TIRE_WAKES }, () => new Vector4(0, 0, 0, -1));

    const geo = new PlaneGeometry(ROAD_TOTAL_WIDTH + 6.0, 460, 1, 1);
    geo.rotateX(-Math.PI / 2);

    this.material = new ShaderMaterial({
      glslVersion: GLSL3,
      uniforms: {
        uReflectTex: { value: null },
        uAsphaltTex: { value: asphaltPbr.diff },
        uAsphaltNor: { value: asphaltPbr.nor },
        uAsphaltRough: { value: asphaltPbr.rough },
        uHasReflection: { value: 0.0 },
        uTextureMatrix: { value: this.textureMatrix },
        uTime: { value: 0.0 },
        uScroll: { value: 0.0 },
        uCarriageWidth: { value: ROAD_CARRIAGE_WIDTH },
        uLaneWidth: { value: LANE_WIDTH },
        uFogColor: { value: new Color(fogColorHex) },
        uFogDensity: { value: fogDensity },
        uCamPos: { value: new Vector3(0, 2.2, 4.4) },
        uLightsPosInt: { value: this.lightPosInt },
        uLightsCol: { value: this.lightColors },
        uTireWakes: { value: this.tireWakes },
        uPigPos: { value: new Vector3(0, 0, 0) },
        uWetness: { value: 0.80 },
        uRoadLightMult: { value: 1.0 },
        uBaseBright: { value: 1.0 },
        uPuddleThresh: { value: 0.45 },
        uComicMode: { value: 0.0 },
        uRoadBase: { value: new Color(0x251b45) },
        uRoadShade: { value: new Color(0x171030) },
        uRoadShoulder: { value: new Color(0x3b265c) },
        uDashColor: { value: new Color(0xfff3df) },
        uCenterColor: { value: new Color(0xffb830) },
        uReflectTint: { value: new Color(0xff8254) },
        uInkColor: { value: new Color(0x140b24) },
      },
      vertexShader: /* glsl */ `
        uniform mat4 uTextureMatrix;
        out vec3 vWorldPos;
        out vec4 vReflectUv;
        void main() {
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vWorldPos = worldPos.xyz;
          vReflectUv = uTextureMatrix * worldPos;
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        #define MAX_LIGHTS 12
        #define MAX_WAKES 8

        uniform sampler2D uReflectTex;
        uniform sampler2D uAsphaltTex;
        uniform sampler2D uAsphaltNor;
        uniform sampler2D uAsphaltRough;
        uniform float uHasReflection;
        uniform float uTime;
        uniform float uScroll;
        uniform float uCarriageWidth;
        uniform float uLaneWidth;
        uniform vec3 uFogColor;
        uniform float uFogDensity;
        uniform vec3 uCamPos;
        uniform vec4 uLightsPosInt[MAX_LIGHTS];
        uniform vec3 uLightsCol[MAX_LIGHTS];
        uniform vec4 uTireWakes[MAX_WAKES];
        uniform vec3 uPigPos;
        uniform float uWetness;
        uniform float uRoadLightMult;
        uniform float uBaseBright;
        uniform float uPuddleThresh;
        uniform float uComicMode;
        uniform vec3 uRoadBase;
        uniform vec3 uRoadShade;
        uniform vec3 uRoadShoulder;
        uniform vec3 uDashColor;
        uniform vec3 uCenterColor;
        uniform vec3 uReflectTint;
        uniform vec3 uInkColor;

        in vec3 vWorldPos;
        in vec4 vReflectUv;
        out vec4 fragColor;

        float h21(vec2 p) {
          p = fract(p * vec2(123.34, 345.45));
          p += dot(p, p + 34.345);
          return fract(p.x * p.y);
        }

        float vn(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x),
            mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }

        float fbm(vec2 p) {
          return vn(p) * 0.50 + vn(p * 2.03 + 7.1) * 0.27 + vn(p * 4.1 + 3.3) * 0.15 + vn(p * 8.3) * 0.08;
        }

        float aaBand(float x, float center, float halfW) {
          float aa = fwidth(x) * 0.7 + 1e-5;
          return smoothstep(-halfW - aa, -halfW + aa, x - center)
               - smoothstep( halfW - aa,  halfW + aa, x - center);
        }

        vec2 rainRipple(vec2 p, float t) {
          vec2 cell = floor(p);
          vec2 f = fract(p) - 0.5;
          float h = h21(cell);
          float phase = fract(t * (1.05 + h * 0.45) + h * 7.3);
          float radius = phase * 0.44;
          vec2 center = (vec2(h21(cell + 1.3), h21(cell + 4.7)) - 0.5) * 0.40;
          vec2 d = f - center;
          float dist = length(d) + 0.0001;
          float ring = sin((dist - radius) * 48.0) * exp(-abs(dist - radius) * 24.0) * (1.0 - phase);
          return (d / dist) * ring * 0.055;
        }

        vec3 softKnee(vec3 x, float knee) {
          return x / (1.0 + x * knee);
        }

        float benday(vec2 fragPx, float scale, float radius) {
          float cs = 0.70710678;
          vec2 rp = mat2(cs, -cs, cs, cs) * (fragPx / scale);
          float d = length(fract(rp) - 0.5);
          float aa = max(fwidth(d), 0.05);
          return 1.0 - smoothstep(radius - aa, radius + aa, d);
        }

        void main() {
          vec2 roadUv = vec2(vWorldPos.x, vWorldPos.z - uScroll);
          float absX = abs(vWorldPos.x);
          float halfCarriage = uCarriageWidth * 0.5;
          float camDist = length(uCamPos - vWorldPos);

          // ====== COMIC CEL-SHADED BRANCH (toggled live via uComicMode) ======
          if (uComicMode > 0.5) {
            float laneF = (vWorldPos.x + halfCarriage) / uLaneWidth;
            float laneIdx = floor(laneF);
            float inCarriage = smoothstep(halfCarriage + 0.06, halfCarriage - 0.06, absX);
            float laneAlt = mod(laneIdx, 2.0);
            vec3 col = mix(uRoadShoulder, mix(uRoadBase, uRoadShade, 0.24 + laneAlt * 0.14), inCarriage);

            float edgeBand = smoothstep(halfCarriage - 1.6, halfCarriage + 0.2, absX);
            float hd = benday(gl_FragCoord.xy, 6.5, 0.23);
            col = mix(col, uInkColor, hd * edgeBand * 0.26);

            if (absX > halfCarriage + 0.12 && absX < halfCarriage + 2.2) {
              float chev = fract((roadUv.y + absX * 0.65) / 6.5);
              float chevMask = smoothstep(0.0, 0.08, chev) * (1.0 - smoothstep(0.28, 0.34, chev));
              col = mix(col, mix(uRoadBase, uCenterColor, 0.22), chevMask * 0.45);
            }

            float puddleField = vn(vec2(roadUv.x * 0.28, roadUv.y * 0.095)) * 0.68
                              + vn(vec2(roadUv.x * 0.72, roadUv.y * 0.22)) * 0.32;
            float puddle = smoothstep(uPuddleThresh, uPuddleThresh + 0.06, puddleField) * clamp(uWetness * 1.15, 0.0, 1.0) * inCarriage;
            float puddleRim = smoothstep(uPuddleThresh - 0.02, uPuddleThresh + 0.01, puddleField) * (1.0 - puddle) * clamp(uWetness * 1.15, 0.0, 1.0) * inCarriage;

            for (int i = 0; i < MAX_WAKES; i++) {
              vec4 w = uTireWakes[i];
              if (w.w < 0.0) continue;
              float bz = w.y - vWorldPos.z;
              if (bz < 0.0 || bz > 26.0) continue;
              float off = abs(abs(vWorldPos.x - w.x) - w.z);
              float wake = smoothstep(0.22, 0.10, off) * (1.0 - bz / 26.0);
              col = mix(col, uRoadBase * 1.25, wake * 0.32 * uWetness);
            }

            col = mix(col, uRoadShade * 0.78, puddle * 0.65);
            col = mix(col, uReflectTint * 0.52, puddleRim * 0.55);

            float ph = fract(roadUv.y / 8.5 + 0.37);
            float fw = fwidth(roadUv.y / 8.5) + 1e-4;
            float dash = smoothstep(0.0, fw, ph) * (1.0 - smoothstep(0.38, 0.38 + fw, ph));

            float whiteOuter = aaBand(absX, halfCarriage - 0.06, 0.12);
            float whiteDash = dash * (aaBand(vWorldPos.x, -uLaneWidth, 0.105) + aaBand(vWorldPos.x, uLaneWidth, 0.105));
            float whiteInk = aaBand(absX, halfCarriage - 0.06, 0.18) + dash * (aaBand(vWorldPos.x, -uLaneWidth, 0.16) + aaBand(vWorldPos.x, uLaneWidth, 0.16));
            float yellowMark = aaBand(vWorldPos.x, -0.17, 0.095) + aaBand(vWorldPos.x, 0.17, 0.095);
            float yellowInk = aaBand(vWorldPos.x, -0.17, 0.145) + aaBand(vWorldPos.x, 0.17, 0.145);

            col = mix(col, uInkColor, clamp(whiteInk, 0.0, 1.0) * 0.65);
            col = mix(col, uDashColor, clamp(whiteOuter + whiteDash, 0.0, 1.0) * (1.0 - puddle * 0.25));
            col = mix(col, uInkColor, clamp(yellowInk, 0.0, 1.0) * 0.72);
            col = mix(col, uCenterColor, clamp(yellowMark, 0.0, 1.0));

            if (uHasReflection > 0.5 && uWetness > 0.15) {
              vec2 rUv = vReflectUv.xy / max(vReflectUv.w, 0.0001);
              vec2 ripple = vec2(sin(roadUv.y * 2.2 + uTime * 7.0) * 0.003, 0.0) * puddle;
              vec3 ref = textureLod(uReflectTex, clamp(rUv + ripple, vec2(0.002), vec2(0.998)), mix(1.4, 0.2, puddle)).rgb;
              vec3 celRef = floor(ref * 6.0 + 0.35) / 6.0;
              float refAmt = mix(0.18, 0.52, puddle) * uWetness;
              col = mix(col, mix(celRef, uReflectTint, 0.14), refAmt * inCarriage);
            }

            vec3 lightAdd = vec3(0.0);
            for (int i = 0; i < MAX_LIGHTS; i++) {
              float lInt = uLightsPosInt[i].w;
              if (lInt <= 0.001) continue;
              vec3 lp = uLightsPosInt[i].xyz;
              vec2 dp = vWorldPos.xz - lp.xz;
              float rad = 2.6 + lInt * 0.14;
              float dNorm = length(dp / vec2(rad * 0.72, rad * 1.45));
              float poolOuter = 1.0 - smoothstep(0.75, 0.85, dNorm);
              float poolInner = 1.0 - smoothstep(0.32, 0.40, dNorm);
              float amt = (poolOuter * 0.18 + poolInner * 0.22) * uRoadLightMult * (0.50 + uWetness * 0.35);
              float dotRim = (poolOuter - poolInner) * benday(gl_FragCoord.xy, 6.0, 0.26) * 0.35;
              lightAdd += uLightsCol[i] * (amt + dotRim * 0.35);
            }
            col += lightAdd / (1.0 + lightAdd * 1.35);

            vec2 dPig = vWorldPos.xz - uPigPos.xz;
            float sr = 0.86 + uPigPos.y * 0.12;
            float sd = length(dPig / vec2(sr * 0.92, sr * 1.25));
            float shFill = 1.0 - smoothstep(0.78, 0.88, sd);
            float shScale = clamp(0.68 - uPigPos.y * 0.18, 0.15, 0.68);
            col = mix(col, uInkColor, shFill * shScale);

            float fogFactor = 1.0 - exp(-pow(camDist * uFogDensity, 2.0));
            col = mix(col, uFogColor, clamp(fogFactor, 0.0, 0.92));
            fragColor = vec4(col, 1.0);
            return;
          }

          // Dual-scale rotated REAL CC0 PBR asphalt photography sampling (zero tiling!)
          vec2 u1 = roadUv / 4.2;
          vec2 u2 = mat2(0.8, 0.6, -0.6, 0.8) * roadUv / 6.3 + 0.37;
          float mixer = smoothstep(0.32, 0.68, vn(roadUv * 0.28));
          vec3 pbrAlb = mix(texture(uAsphaltTex, u1).rgb, texture(uAsphaltTex, u2).rgb, mixer);
          vec3 pbrNor1 = texture(uAsphaltNor, u1).rgb * 2.0 - 1.0;
          vec3 pbrNor2 = texture(uAsphaltNor, u2).rgb * 2.0 - 1.0;
          vec2 pbrSlope = mix(pbrNor1.xy, pbrNor2.xy, mixer);
          float pbrRough = mix(texture(uAsphaltRough, u1).r, texture(uAsphaltRough, u2).r, mixer);
          float grain = dot(pbrAlb, vec3(0.299, 0.587, 0.114));
          float micro = vn(roadUv * 24.0);

          // Lane geometry: worn wet wheel ruts & darkened oil drip centerline!
          float laneF = (vWorldPos.x + halfCarriage) / uLaneWidth;
          float q = (fract(laneF) - 0.5) * uLaneWidth;
          float inCarriage = smoothstep(halfCarriage + 0.35, halfCarriage - 0.25, absX);
          float rut = exp(-pow((abs(q) - 0.88) / 0.29, 2.0)) * inCarriage;
          float oil = exp(-pow(q / 0.34, 2.0)) * inCarriage;

          // Procedural fBM puddles
          float puddleField = fbm(vec2(roadUv.x * 0.21, roadUv.y * 0.075)) + rut * 0.14 + 0.08 * (vn(roadUv * 2.1) - 0.5);
          float puddle = smoothstep(uPuddleThresh, uPuddleThresh + 0.14, puddleField) * clamp(uWetness * 1.15, 0.0, 1.0);

          // Receding dry tire-track wakes behind oncoming vehicles!
          float dryWake = 0.0;
          if (uWetness > 0.15 && camDist < 55.0) {
            float wav = 0.02 * vn(roadUv * vec2(3.0, 8.0));
            for (int i = 0; i < MAX_WAKES; i++) {
              vec4 w = uTireWakes[i];
              if (w.w < 0.0) continue;
              float behindZ = w.y - vWorldPos.z; // oncoming drives toward +Z, wake trails toward -Z!
              if (behindZ < 0.0 || behindZ > 32.0) continue;
              float off = abs(abs(vWorldPos.x - w.x) - w.z);
              float hw = w.z > 1.0 ? 0.24 : 0.13;
              float trk = smoothstep(hw + 0.04, hw - 0.02, off + wav) * exp(-behindZ / 16.0);
              dryWake = max(dryWake, trk);
            }
          }
          puddle *= (1.0 - dryWake * 0.88);
          float wetness = clamp(uWetness * (0.58 + 0.42 * smoothstep(0.32, 0.68, puddleField)) - oil * 0.18, 0.0, 1.0) * (1.0 - dryWake * 0.55);

          // Asphalt repair patches bordered by subtle dark tar seams
          float patchMask = 0.0;
          float tarSeam = 0.0;
          if (camDist < 42.0) {
            vec2 pc = vec2(floor(laneF), floor(roadUv.y / 22.0));
            float h1 = h21(pc + 3.1);
            if (h1 > 0.68) {
              vec2 pCenter = vec2((pc.x + 0.5) * uLaneWidth - halfCarriage, (pc.y + 0.5) * 22.0);
              vec2 hs = vec2(0.85 + 0.5 * fract(h1 * 13.0), 2.2 + 2.8 * fract(h1 * 7.0));
              vec2 dd = abs(roadUv - pCenter) - hs;
              float sd = max(dd.x, dd.y);
              float fade = smoothstep(42.0, 26.0, camDist);
              patchMask = smoothstep(0.02, -0.02, sd) * fade;
              tarSeam = smoothstep(0.045, 0.015, abs(sd)) * fade;
            }
          }

          // Rich moody photographic asphalt albedo (real CC0 Poly Haven asphalt_02 maps!)
          vec3 dryCol = pbrAlb * 0.14 * uBaseBright * (0.86 + micro * 0.18);
          vec3 wetCol = pbrAlb * 0.048 * mix(uBaseBright, 1.0, wetness);
          vec3 albedo = mix(dryCol, wetCol, wetness);
          albedo *= (1.0 - oil * 0.34) * (1.0 - puddle * 0.42);
          albedo *= mix(1.0, 0.68, patchMask);
          albedo = mix(albedo, vec3(0.004, 0.004, 0.005), tarSeam * 0.85);

          // Sand & grit gutter along outer highway shoulders
          float gut = smoothstep(halfCarriage - 0.1, halfCarriage + 1.4, absX) * (0.5 + 0.5 * vn(roadUv * vec2(6.0, 12.0)));
          albedo = mix(albedo, vec3(0.028, 0.024, 0.019) * uBaseBright * (0.55 + micro * 0.9), gut * 0.65);

          // Anti-aliased weathered MATTE highway markings!
          float ph = fract(roadUv.y / 9.0 + 0.37);
          float fw = fwidth(roadUv.y / 9.0) + 1e-5;
          float dash = smoothstep(0.0, fw, ph) * (1.0 - smoothstep(0.333, 0.333 + fw, ph));
          dash = mix(dash, 0.333, clamp(fw * 1.5, 0.0, 1.0));

          float whiteMark = aaBand(absX, halfCarriage - 0.08, 0.075)
                          + dash * (aaBand(vWorldPos.x, -uLaneWidth, 0.07) + aaBand(vWorldPos.x, uLaneWidth, 0.07));
          float yellowMark = aaBand(vWorldPos.x, -0.13, 0.062) + aaBand(vWorldPos.x, 0.13, 0.062);
          float worn = smoothstep(0.22, 0.62, grain * 0.55 + vn(roadUv * 12.0) * 0.45);
          whiteMark = clamp(whiteMark, 0.0, 1.0) * mix(0.42, 0.92, worn);
          yellowMark = clamp(yellowMark, 0.0, 1.0) * mix(0.45, 0.95, worn);

          albedo = mix(albedo, vec3(0.36, 0.37, 0.38) * mix(uBaseBright * 0.85, 1.0, wetness), whiteMark * (1.0 - puddle * 0.44));
          albedo = mix(albedo, vec3(0.50, 0.30, 0.025) * mix(uBaseBright * 0.85, 1.0, wetness), yellowMark * (1.0 - puddle * 0.38));

          // Surface normal from rain ripples & real PBR asphalt normal map
          vec2 rip = (rainRipple(roadUv * 0.9, uTime) + rainRipple(roadUv * 1.5 + 3.7, uTime * 1.15)) * puddle;
          vec2 gritN = pbrSlope * 0.26 * (1.0 - puddle * 0.90);
          vec3 gN = normalize(vec3(rip.x + gritN.x, 1.0, rip.y + gritN.y));

          vec3 toEye = uCamPos - vWorldPos;
          float dist = length(toEye);
          vec3 V = toEye / max(dist, 0.001);
          vec2 along = normalize(V.xz + vec2(1e-5));
          float fT = dot(gN.xz, along);
          float sT = dot(gN.xz, vec2(-along.y, along.x));

          float rgh = mix(mix(0.58, 0.24, wetness) * (0.55 + 0.72 * pbrRough), 0.042, puddle);
          rgh = clamp(rgh + dryWake * 0.16, 0.04, 1.0);

          // TRUE 6-TAP VIEW-RAY-ALIGNED MIPMAPPED textureLod PLANAR REFLECTION!
          vec3 reflectCol = vec3(0.02, 0.028, 0.044);
          if (uHasReflection > 0.5) {
            vec2 rUv = vReflectUv.xy / max(vReflectUv.w, 0.0001);
            float far = smoothstep(4.0, 42.0, dist);
            float roughEff = mix(rgh, max(rgh, 0.20), far);
            float lod = mix(0.35, 3.2, clamp(roughEff * 1.75, 0.0, 1.0));
            vec2 off = vec2(sT * 0.45 * (0.12 + V.y), abs(fT) * 1.05);
            float j = h21(gl_FragCoord.xy);
            vec3 acc = vec3(0.0);
            float wSum = 0.0;
            for (int i = 0; i < 6; i++) {
              float t = (float(i) + j) / 6.0;
              float wt = 1.0 - 0.72 * t;
              vec2 o = off * (0.32 + 1.15 * t) + vec2(0.0, roughEff * 0.08 * t * t);
              acc += textureLod(uReflectTex, clamp(rUv + o, vec2(0.002), vec2(0.998)), lod + t * 1.25).rgb * wt;
              wSum += wt;
            }
            reflectCol = softKnee(acc / wSum, 0.42);
          }

          // Physical Schlick Fresnel (F0 = 0.02)!
          float NdotV = clamp(dot(V, normalize(gN + vec3(0.0, 0.22, 0.0))), 0.0, 1.0);
          float F = (0.02 + 0.98 * pow(1.0 - NdotV, 5.0)) * mix(1.0, 0.62, clamp(rgh * 1.3, 0.0, 1.0));
          float reflScale = mix(0.08 + wetness * 0.52, 0.92, puddle);

          vec3 color = albedo * mix(2.2, 1.25, wetness);
          color = mix(color, reflectCol * 0.95, clamp(F * reflScale * 1.65, 0.02, 0.85));

          // Inverse-square directional headlight & sodium streetlight pools!
          vec3 specAccum = vec3(0.0);
          for (int i = 0; i < MAX_LIGHTS; i++) {
            float lInt = uLightsPosInt[i].w;
            if (lInt <= 0.001) continue;
            vec3 lPos = uLightsPosInt[i].xyz;
            vec3 toLight = lPos - vWorldPos;
            float d2 = dot(toLight, toLight) + 1.8;
            vec3 L = toLight / sqrt(d2);
            vec3 H = normalize(L + V);
            float nl = max(dot(gN, L), 0.0);
            float e = (lInt * 0.20) / d2;
            e = e / (1.0 + e * 0.45) * uRoadLightMult;
            color += albedo * uLightsCol[i] * nl * e * 3.0;

            float hx = H.x / (rgh * 0.52 + 0.024);
            float hz = H.z / (rgh * 2.6 + 0.09);
            float streak = exp(-(hx * hx + hz * hz) * 2.2);
            specAccum += uLightsCol[i] * streak * e * (0.14 + wetness * 0.28 + puddle * 0.42);
          }
          color += softKnee(specAccum, 0.72);

          // Grounded contact shadow beneath the hero pig
          vec2 dPig = vWorldPos.xz - uPigPos.xz;
          float sr = 0.78 + uPigPos.y * 0.18;
          float pigSh = exp(-dot(dPig / vec2(sr * 0.85, sr * 1.15), dPig / vec2(sr * 0.85, sr * 1.15)) * 2.2);
          color *= (1.0 - pigSh * clamp(0.76 - uPigPos.y * 0.25, 0.0, 0.76));

          float fogFactor = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
          color = mix(color, uFogColor, clamp(fogFactor, 0.0, 0.94));
          fragColor = vec4(color, 1.0);
        }
      `,
    });

    this.mesh = new Mesh(geo, this.material);
    this.mesh.position.set(0, 0, 0);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    scene.add(this.mesh);

    if (this.planarEnabled) {
      this.reflectCam = new PerspectiveCamera();
    }
  }

  private ensureRenderTarget(width: number, height: number): void {
    if (!this.planarEnabled) return;
    const rw = Math.max(128, Math.floor(width * this.reflectionScale));
    const rh = Math.max(128, Math.floor(height * this.reflectionScale));
    if (this.reflectRT && rw === this.lastW && rh === this.lastH) return;
    if (this.reflectRT) this.reflectRT.dispose();
    this.reflectRT = new WebGLRenderTarget(rw, rh, {
      minFilter: LinearMipmapLinearFilter,
      magFilter: LinearFilter,
      generateMipmaps: true,
      format: RGBAFormat,
      depthBuffer: true,
    });
    this.lastW = rw;
    this.lastH = rh;
    this.material.uniforms.uReflectTex.value = this.reflectRT.texture;
  }

  setLight(idx: number, x: number, y: number, z: number, intensity: number, r: number, g: number, b: number): void {
    if (idx < 0 || idx >= MAX_ROAD_LIGHTS) return;
    this.lightPosInt[idx].set(x, y, z, intensity);
    this.lightColors[idx].set(r, g, b);
  }

  clearLights(): void {
    for (let i = 0; i < MAX_ROAD_LIGHTS; i++) this.lightPosInt[i].w = 0;
  }

  setTireWake(idx: number, x: number, z: number, halfTrack: number): void {
    if (idx < 0 || idx >= MAX_TIRE_WAKES) return;
    this.tireWakes[idx].set(x, z, halfTrack, 1);
  }

  clearTireWakes(): void {
    for (let i = 0; i < MAX_TIRE_WAKES; i++) this.tireWakes[i].w = -1;
  }

  applyWeather(
    fogColorHex: number,
    fogDensity: number,
    wetness: number,
    roadLightMult: number,
    baseBright: number,
    puddleThresh: number,
    comicScript?: ComicWeatherScript,
    style: ArtStyle = 'real',
  ): void {
    this.material.uniforms.uFogColor.value.setHex(fogColorHex);
    this.material.uniforms.uFogDensity.value = fogDensity;
    this.material.uniforms.uWetness.value = wetness;
    this.material.uniforms.uRoadLightMult.value = roadLightMult;
    this.material.uniforms.uBaseBright.value = baseBright;
    this.material.uniforms.uPuddleThresh.value = puddleThresh;
    this.material.uniforms.uComicMode.value = style === 'comic' ? 1.0 : 0.0;
    if (comicScript) {
      this.material.uniforms.uRoadBase.value.setHex(comicScript.roadBaseColor);
      this.material.uniforms.uRoadShade.value.setHex(comicScript.roadShadeColor);
      this.material.uniforms.uRoadShoulder.value.setHex(comicScript.roadShoulderColor);
      this.material.uniforms.uDashColor.value.setHex(comicScript.roadDashColor);
      this.material.uniforms.uCenterColor.value.setHex(comicScript.roadCenterColor);
      this.material.uniforms.uReflectTint.value.setHex(comicScript.roadReflectTint);
      this.material.uniforms.uInkColor.value.setHex(comicScript.toonInkColor);
    }
  }

  setPbrMaps(asphaltPbr: RoadPbrMaps): void {
    this.material.uniforms.uAsphaltTex.value = asphaltPbr.diff;
    this.material.uniforms.uAsphaltNor.value = asphaltPbr.nor;
    this.material.uniforms.uAsphaltRough.value = asphaltPbr.rough;
  }

  update(dt: number, speed: number, camPos: Vector3, pigPos: Vector3): void {
    this.scrollDist += speed * dt;
    this.material.uniforms.uTime.value += dt;
    this.material.uniforms.uScroll.value = this.scrollDist;
    this.material.uniforms.uCamPos.value.copy(camPos);
    this.material.uniforms.uPigPos.value.copy(pigPos);
  }

  renderReflection(
    renderer: WebGLRenderer,
    scene: Scene,
    mainCam: PerspectiveCamera,
    viewportW: number,
    viewportH: number,
  ): void {
    if (!this.planarEnabled || !this.reflectCam || this.material.uniforms.uWetness.value < 0.12) {
      this.material.uniforms.uHasReflection.value = 0.0;
      return;
    }

    this.ensureRenderTarget(viewportW, viewportH);
    if (!this.reflectRT) return;

    const rCam = this.reflectCam;
    rCam.fov = mainCam.fov;
    rCam.aspect = mainCam.aspect;
    rCam.near = mainCam.near;
    rCam.far = mainCam.far;
    rCam.updateProjectionMatrix();

    mainCam.getWorldDirection(this.tmpDir);
    this.tmpTarget.copy(mainCam.position).addScaledVector(this.tmpDir, 20);

    rCam.position.set(mainCam.position.x, -mainCam.position.y, mainCam.position.z);
    rCam.up.set(0, 1, 0);
    rCam.lookAt(this.tmpTarget.x, -this.tmpTarget.y, this.tmpTarget.z);
    rCam.updateMatrixWorld(true);

    this.textureMatrix.copy(BIAS_MATRIX);
    this.textureMatrix.multiply(rCam.projectionMatrix);
    this.textureMatrix.multiply(rCam.matrixWorldInverse);

    const prevVisible = this.mesh.visible;
    const prevRT = renderer.getRenderTarget();
    const prevClips = renderer.clippingPlanes;
    const prevShadows = renderer.shadowMap.autoUpdate;

    this.mesh.visible = false;
    renderer.clippingPlanes = [this.clipPlane];
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.reflectRT);
    renderer.clear();
    renderer.render(scene, rCam);

    renderer.setRenderTarget(prevRT);
    renderer.clippingPlanes = prevClips;
    renderer.shadowMap.autoUpdate = prevShadows;
    this.mesh.visible = prevVisible;
    this.material.uniforms.uHasReflection.value = 1.0;
  }
}
