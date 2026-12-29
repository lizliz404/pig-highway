/**
 * Stylized Comic-Book Highway Road Shader (`src/world/road.ts`).
 * - Bold graphic cel-shaded asphalt with weather-specific color scripts
 * - Crisp glossy planar cel-reflections in `twilight` & `storm` (stepped sheen + puddle ripples!)
 * - Ben-Day halftone sheen dots inside shadow bands & along shoulder edges
 * - Punchy bold comic white dashes + vibrant double-yellow centerlines + crisp edge stripes
 * - Hard stepped graphic headlight pools cast onto the asphalt by oncoming vehicles!
 * - Ink-ringed stylized contact shadow oval directly beneath the hero pig!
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
import type { QualityProfile } from './quality';
import type { WeatherPreset } from './weather';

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
  private readonly tireWakes: Vector4[];
  private planarEnabled: boolean;
  private reflectionScale: number;
  private lastW = 0;
  private lastH = 0;
  private scrollDist = 0;

  constructor(scene: Scene, quality: QualityProfile, preset: WeatherPreset) {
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
        uHasReflection: { value: 0.0 },
        uTextureMatrix: { value: this.textureMatrix },
        uTime: { value: 0.0 },
        uScroll: { value: 0.0 },
        uCarriageWidth: { value: ROAD_CARRIAGE_WIDTH },
        uLaneWidth: { value: LANE_WIDTH },
        uFogColor: { value: new Color(preset.fogColor) },
        uFogDensity: { value: preset.fogDensity },
        uCamPos: { value: new Vector3(0, 2.2, 4.4) },
        uLightsPosInt: { value: this.lightPosInt },
        uLightsCol: { value: this.lightColors },
        uTireWakes: { value: this.tireWakes },
        uPigPos: { value: new Vector3(0, 0, 0) },
        uWetness: { value: preset.wetness },
        uRoadLightMult: { value: preset.roadLightMult },
        uPuddleThresh: { value: preset.puddleThreshold },
        uRoadBase: { value: new Color(preset.roadBaseColor) },
        uRoadShade: { value: new Color(preset.roadShadeColor) },
        uRoadShoulder: { value: new Color(preset.roadShoulderColor) },
        uDashColor: { value: new Color(preset.roadDashColor) },
        uCenterColor: { value: new Color(preset.roadCenterColor) },
        uReflectTint: { value: new Color(preset.roadReflectTint) },
        uInkColor: { value: new Color(preset.toonInkColor) },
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
        uniform float uPuddleThresh;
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

        float aaBand(float x, float center, float halfW) {
          float aa = fwidth(x) * 0.75 + 1e-4;
          return smoothstep(-halfW - aa, -halfW + aa, x - center)
               - smoothstep( halfW - aa,  halfW + aa, x - center);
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

          // Graphic lane banding (crisp stylized alternating lane tone + subtle speed bands!)
          float laneF = (vWorldPos.x + halfCarriage) / uLaneWidth;
          float laneIdx = floor(laneF);
          float inCarriage = smoothstep(halfCarriage + 0.06, halfCarriage - 0.06, absX);
          float laneAlt = mod(laneIdx, 2.0);

          vec3 col = mix(uRoadShoulder, mix(uRoadBase, uRoadShade, 0.24 + laneAlt * 0.14), inCarriage);

          // Subtle Ben-Day halftone graphic road texture near shoulders & lane edges
          float edgeBand = smoothstep(halfCarriage - 1.6, halfCarriage + 0.2, absX);
          float hd = benday(gl_FragCoord.xy, 6.5, 0.23);
          col = mix(col, uInkColor, hd * edgeBand * 0.26);

          // Bold graphic speed-strip chevrons on outer shoulders for insane speed sensation!
          if (absX > halfCarriage + 0.12 && absX < halfCarriage + 2.2) {
            float chev = fract((roadUv.y + absX * 0.65) / 6.5);
            float chevMask = smoothstep(0.0, 0.08, chev) * (1.0 - smoothstep(0.28, 0.34, chev));
            col = mix(col, mix(uRoadBase, uCenterColor, 0.22), chevMask * 0.45);
          }

          // Crisp stylized wet puddles (graphic hard-edged organic blobs with bright cel rim!)
          float puddleField = vn(vec2(roadUv.x * 0.28, roadUv.y * 0.095)) * 0.68
                            + vn(vec2(roadUv.x * 0.72, roadUv.y * 0.22)) * 0.32;
          float puddle = smoothstep(uPuddleThresh, uPuddleThresh + 0.06, puddleField) * clamp(uWetness * 1.15, 0.0, 1.0) * inCarriage;
          float puddleRim = smoothstep(uPuddleThresh - 0.02, uPuddleThresh + 0.01, puddleField) * (1.0 - puddle) * clamp(uWetness * 1.15, 0.0, 1.0) * inCarriage;

          // Tire wake clearing puddles behind oncoming traffic
          for (int i = 0; i < MAX_WAKES; i++) {
            vec4 w = uTireWakes[i];
            if (w.w < 0.0) continue;
            float bz = w.y - vWorldPos.z;
            if (bz < 0.0 || bz > 26.0) continue;
            float off = abs(abs(vWorldPos.x - w.x) - w.z);
            float wake = smoothstep(0.22, 0.10, off) * (1.0 - bz / 26.0);
            col = mix(col, uRoadBase * 1.25, wake * 0.32 * uWetness);
          }

          // Puddle dark sheen + graphic cel specular reflection!
          col = mix(col, uRoadShade * 0.78, puddle * 0.65);
          col = mix(col, uReflectTint * 0.52, puddleRim * 0.55);

          // Bold graphic comic highway lane markings (ink-bordered crisp stripes!)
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

          // Glossy stylized planar cel-reflection in twilight & storm!
          if (uHasReflection > 0.5 && uWetness > 0.15) {
            vec2 rUv = vReflectUv.xy / max(vReflectUv.w, 0.0001);
            vec2 ripple = vec2(sin(roadUv.y * 2.2 + uTime * 7.0) * 0.003, 0.0) * puddle;
            vec3 ref = textureLod(uReflectTex, clamp(rUv + ripple, vec2(0.002), vec2(0.998)), mix(1.4, 0.2, puddle)).rgb;
            // Posterize slightly for crisp animated-movie cel-reflection vibe!
            vec3 celRef = floor(ref * 6.0 + 0.35) / 6.0;
            float refAmt = mix(0.18, 0.52, puddle) * uWetness;
            col = mix(col, mix(celRef, uReflectTint, 0.14), refAmt * inCarriage);
          }

          // Crisp stepped graphic headlight & sodium streetlight pools!
          for (int i = 0; i < MAX_LIGHTS; i++) {
            float lInt = uLightsPosInt[i].w;
            if (lInt <= 0.001) continue;
            vec3 lp = uLightsPosInt[i].xyz;
            vec2 dp = vWorldPos.xz - lp.xz;
            float rad = 2.6 + lInt * 0.14;
            float dNorm = length(dp / vec2(rad * 0.72, rad * 1.45));
            float poolOuter = 1.0 - smoothstep(0.75, 0.85, dNorm);
            float poolInner = 1.0 - smoothstep(0.32, 0.40, dNorm);
            float amt = (poolOuter * 0.26 + poolInner * 0.34) * uRoadLightMult * (0.55 + uWetness * 0.55);
            // Add subtle Ben-Day dot edge inside outer headlight pool!
            float dotRim = (poolOuter - poolInner) * benday(gl_FragCoord.xy, 6.0, 0.26) * 0.35;
            col += uLightsCol[i] * (amt + dotRim * 0.45);
          }

          // Crisp comic ink-ringed contact shadow oval beneath the hero pig!
          vec2 dPig = vWorldPos.xz - uPigPos.xz;
          float sr = 0.86 + uPigPos.y * 0.12;
          float sd = length(dPig / vec2(sr * 0.92, sr * 1.25));
          float shFill = 1.0 - smoothstep(0.78, 0.88, sd);
          float shScale = clamp(0.68 - uPigPos.y * 0.18, 0.15, 0.68);
          col = mix(col, uInkColor, shFill * shScale);

          float fogFactor = 1.0 - exp(-pow(camDist * uFogDensity, 2.0));
          col = mix(col, uFogColor, clamp(fogFactor, 0.0, 0.92));
          fragColor = vec4(col, 1.0);
          fragColor = linearToOutputTexel(fragColor);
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

  applyWeather(preset: WeatherPreset): void {
    this.material.uniforms.uFogColor.value.setHex(preset.fogColor);
    this.material.uniforms.uFogDensity.value = preset.fogDensity;
    this.material.uniforms.uWetness.value = preset.wetness;
    this.material.uniforms.uRoadLightMult.value = preset.roadLightMult;
    this.material.uniforms.uPuddleThresh.value = preset.puddleThreshold;
    this.material.uniforms.uRoadBase.value.setHex(preset.roadBaseColor);
    this.material.uniforms.uRoadShade.value.setHex(preset.roadShadeColor);
    this.material.uniforms.uRoadShoulder.value.setHex(preset.roadShoulderColor);
    this.material.uniforms.uDashColor.value.setHex(preset.roadDashColor);
    this.material.uniforms.uCenterColor.value.setHex(preset.roadCenterColor);
    this.material.uniforms.uReflectTint.value.setHex(preset.roadReflectTint);
    this.material.uniforms.uInkColor.value.setHex(preset.toonInkColor);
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
    if (!this.planarEnabled || !this.reflectCam || this.material.uniforms.uWetness.value < 0.14) {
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
