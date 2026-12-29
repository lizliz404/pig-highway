/**
 * Wet Asphalt Highway with 6-Tap Anisotropic Mipmapped Planar Reflections (`src/world/road.ts`).
 * V2 Gritty Realism Upgrade (inspired by wrongwaychicken.ohscene.com/src/gfx/mats.js):
 * - Half-res mipmapped WebGLRenderTarget planar reflection (`LinearMipmapLinearFilter`)
 * - 6-tap view-aligned roughness-driven anisotropic `texture2DLodEXT` / `textureLod` vertical streaking!
 * - Procedural gritty asphalt aggregate + tar crack seams + worn tire ruts
 * - Realistic weathered matte highway paint (no neon white glow!)
 * - HDR soft knee preventing highlight whiteout across all 4 weather presets
 * - Zero wasted render pass when `wetness < 0.12` (Blazing Sunny Day!)
 */
import {
  Color,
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
import { createAsphaltDetailTexture } from '../view/textures';
import type { QualityProfile } from './quality';

export const MAX_ROAD_LIGHTS = 12;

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
  private planarEnabled: boolean;
  private reflectionScale: number;
  private lastW = 0;
  private lastH = 0;
  private scrollDist = 0;

  constructor(scene: Scene, quality: QualityProfile, fogColorHex: number, fogDensity: number) {
    this.planarEnabled = quality.enablePlanarReflection;
    this.reflectionScale = quality.reflectionScale;

    this.lightPosInt = Array.from({ length: MAX_ROAD_LIGHTS }, () => new Vector4(0, -100, 0, 0));
    this.lightColors = Array.from({ length: MAX_ROAD_LIGHTS }, () => new Vector3(1, 1, 1));

    const asphaltTex = createAsphaltDetailTexture();
    const geo = new PlaneGeometry(ROAD_TOTAL_WIDTH + 6.0, 460, 1, 1);
    geo.rotateX(-Math.PI / 2);

    this.material = new ShaderMaterial({
      uniforms: {
        uReflectTex: { value: null },
        uAsphaltTex: { value: asphaltTex },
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
        uPigPos: { value: new Vector3(0, 0, 0) },
        uWetness: { value: 0.80 },
        uRoadLightMult: { value: 1.0 },
        uBaseBright: { value: 1.0 },
        uPuddleThresh: { value: 0.45 },
      },
      vertexShader: /* glsl */ `
        uniform mat4 uTextureMatrix;
        varying vec3 vWorldPos;
        varying vec4 vReflectUv;
        void main() {
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vWorldPos = worldPos.xyz;
          vReflectUv = uTextureMatrix * worldPos;
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: /* glsl */ `
        #define MAX_LIGHTS 12

        uniform sampler2D uReflectTex;
        uniform sampler2D uAsphaltTex;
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
        uniform vec3 uPigPos;
        uniform float uWetness;
        uniform float uRoadLightMult;
        uniform float uBaseBright;
        uniform float uPuddleThresh;

        varying vec3 vWorldPos;
        varying vec4 vReflectUv;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }

        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          mat2 m = mat2(0.8, -0.6, 0.6, 0.8);
          for (int i = 0; i < 4; i++) {
            v += a * noise(p);
            p = m * p * 2.04;
            a *= 0.5;
          }
          return v;
        }

        vec2 rainRipple(vec2 p, float t) {
          vec2 cell = floor(p);
          vec2 f = fract(p) - 0.5;
          float h = hash(cell);
          float phase = fract(t * (0.95 + h * 0.45) + h * 7.3);
          float radius = phase * 0.46;
          vec2 center = (vec2(hash(cell + 1.3), hash(cell + 4.7)) - 0.5) * 0.42;
          vec2 d = f - center;
          float dist = length(d) + 0.0001;
          float ring = sin((dist - radius) * 48.0) * exp(-abs(dist - radius) * 24.0) * (1.0 - phase);
          return (d / dist) * ring * 0.055;
        }

        // HDR soft knee (prevents plastic neon blowout while preserving glint punch!)
        vec3 softKnee(vec3 x, float knee) {
          return x / (1.0 + x * knee);
        }

        void main() {
          vec2 roadUv = vec2(vWorldPos.x, vWorldPos.z - uScroll);
          float absX = abs(vWorldPos.x);
          float halfCarriage = uCarriageWidth * 0.5;

          // Gritty procedural asphalt aggregate + tar cracks texture!
          float texDetail = texture2D(uAsphaltTex, roadUv * 0.095).r;
          float crackMask = smoothstep(0.32, 0.14, texDetail);
          float grain = texDetail * 0.62 + noise(roadUv * 22.0) * 0.38;
          float macroVar = fbm(roadUv * 0.075);

          // Worn damp tire ruts along each lane
          float laneLocal = fract((vWorldPos.x + halfCarriage) / uLaneWidth);
          float tireTrack = exp(-pow((laneLocal - 0.24) * 9.5, 2.0))
                          + exp(-pow((laneLocal - 0.76) * 9.5, 2.0));
          tireTrack *= smoothstep(halfCarriage + 0.4, halfCarriage - 0.3, absX);

          // Procedural fBM puddles (deep mirror pools in Storm/Twilight, dry in Sunny!)
          float puddleField = fbm(vec2(roadUv.x * 0.22, roadUv.y * 0.072));
          float shoulderBias = smoothstep(halfCarriage - 1.2, halfCarriage + 1.8, absX) * 0.24;
          float puddle = smoothstep(uPuddleThresh, uPuddleThresh + 0.17, puddleField + tireTrack * 0.16 + shoulderBias) * clamp(uWetness * 1.15, 0.0, 1.0);

          // Gritty dark weathered asphalt albedo
          vec3 dryAsphalt = vec3(0.020, 0.022, 0.027) * uBaseBright * (0.76 + grain * 0.48) * (0.82 + macroVar * 0.32);
          vec3 wetAsphalt = vec3(0.007, 0.009, 0.013) * mix(uBaseBright, 1.0, uWetness) * (0.85 + grain * 0.28);
          vec3 albedo = mix(dryAsphalt, wetAsphalt, clamp(uWetness * 0.56 + puddle * 0.44 + tireTrack * 0.20 * uWetness, 0.0, 1.0));
          albedo *= (1.0 - crackMask * 0.58 * (1.0 - puddle * 0.7));

          // Gritty gravel shoulder
          float onShoulder = smoothstep(halfCarriage + 0.12, halfCarriage + 0.55, absX);
          albedo = mix(albedo, vec3(0.017, 0.018, 0.020) * uBaseBright * (0.65 + grain * 0.65), onShoulder * 0.85);

          // Realistic weathered MATTE highway markings (NOT neon glowing!)
          float chipNoise = noise(roadUv * 9.5) * 0.55 + noise(roadUv * 3.1) * 0.45;
          float paintWear = smoothstep(0.24, 0.68, chipNoise) * 0.82;
          float edgeLine = smoothstep(0.105, 0.055, abs(absX - (halfCarriage - 0.08)));
          float centerLineA = smoothstep(0.075, 0.035, abs(vWorldPos.x - 0.14));
          float centerLineB = smoothstep(0.075, 0.035, abs(vWorldPos.x + 0.14));
          float centerLines = max(centerLineA, centerLineB);
          float dashMask = smoothstep(0.0, 0.10, sin(roadUv.y * 0.72));
          float divLeft = smoothstep(0.085, 0.04, abs(vWorldPos.x + uLaneWidth)) * dashMask;
          float divRight = smoothstep(0.085, 0.04, abs(vWorldPos.x - uLaneWidth)) * dashMask;
          float rumble = smoothstep(0.16, 0.08, abs(absX - (halfCarriage + 0.36)))
                       * step(0.46, fract(roadUv.y * 0.85));

          float whitePaint = max(max(edgeLine, divLeft), max(divRight, rumble * 0.35));
          // Matte weathered concrete-white & faded highway ochre-yellow
          vec3 whiteMatte = vec3(0.30, 0.31, 0.33) * mix(uBaseBright * 0.85, 1.0, uWetness);
          vec3 yellowMatte = vec3(0.42, 0.25, 0.04) * mix(uBaseBright * 0.85, 1.0, uWetness);
          albedo = mix(albedo, whiteMatte, whitePaint * paintWear * (1.0 - puddle * 0.45));
          albedo = mix(albedo, yellowMatte, centerLines * paintWear * (1.0 - puddle * 0.40));

          // Surface normal from rain ripples + gritty asphalt aggregate bumps
          vec2 rippleN = (rainRipple(roadUv * 0.85, uTime) + rainRipple(roadUv * 1.45 + 3.7, uTime * 1.13)) * puddle;
          vec2 gritN = (vec2(noise(roadUv * 26.0), noise(roadUv * 26.0 + 7.1)) - 0.5) * 0.085 * (1.0 - puddle * 0.90);
          vec3 N = normalize(vec3(rippleN.x + gritN.x, 1.0, rippleN.y + gritN.y));
          vec3 V = normalize(uCamPos - vWorldPos);
          float NdotV = max(dot(N, V), 0.001);

          // Schlick Fresnel (F0 = 0.02 realistic dielectric water/tarmac!)
          float F0 = mix(0.02, 0.065, puddle);
          float fresnel = F0 + (1.0 - F0) * pow(1.0 - NdotV, 4.0);

          // wrongwaychicken-style 6-TAP ANISOTROPIC MIPMAPPED PLANAR REFLECTION STREAKING!
          vec3 reflectCol = vec3(0.02, 0.024, 0.036);
          if (uHasReflection > 0.5) {
            vec2 rUv = vReflectUv.xy / max(vReflectUv.w, 0.0001);
            float roughAniso = mix(0.016, 0.0016, puddle);
            float jitter = (hash(gl_FragCoord.xy) - 0.5) * roughAniso;
            vec3 acc = vec3(0.0);
            float wSum = 0.0;
            for (int i = 0; i < 6; i++) {
              float fi = (float(i) / 5.0) - 0.5;
              vec2 off = vec2(gritN.x * 0.25 + rippleN.x * 0.45, fi * roughAniso * 3.8 + jitter + rippleN.y * 0.35);
              vec2 suv = clamp(rUv + off, vec2(0.002), vec2(0.998));
              float w = 1.0 - abs(fi) * 0.65;
              acc += texture2D(uReflectTex, suv).rgb * w;
              wSum += w;
            }
            reflectCol = softKnee(acc / wSum, 0.48);
          }

          float reflWeight = mix(0.05 + uWetness * (0.20 + tireTrack * 0.22), 0.92, puddle);
          vec3 color = mix(albedo * 1.4, reflectCol * 0.86, clamp(fresnel * reflWeight * 1.32, 0.02, 0.80));
          color += albedo * mix(1.55, 0.78, uWetness);

          // Dynamic headlights, taillights & sodium streetlights with anisotropic GGX ribbons!
          float rough = mix(0.46 - uWetness * 0.16 - tireTrack * 0.10, 0.058, puddle);
          vec3 specAccum = vec3(0.0);
          for (int i = 0; i < MAX_LIGHTS; i++) {
            float lInt = uLightsPosInt[i].w;
            if (lInt <= 0.001) continue;
            vec3 lPos = uLightsPosInt[i].xyz;
            vec3 toLight = lPos - vWorldPos;
            float distSq = dot(toLight, toLight) + 3.5;
            vec3 L = toLight / sqrt(distSq);
            vec3 H = normalize(L + V);

            float NdotL = max(dot(N, L), 0.0);
            float atten = min(1.8, (lInt * 0.14) / (1.0 + distSq * 0.025)) * uRoadLightMult;
            color += albedo * uLightsCol[i] * NdotL * atten * 2.0;

            float hx = H.x / (rough * 0.58 + 0.024);
            float hz = H.z / (rough * 2.75 + 0.09);
            float streak = exp(-(hx * hx + hz * hz) * 2.4);
            specAccum += uLightsCol[i] * streak * atten * (0.05 + uWetness * 0.16 + puddle * 0.38 + tireTrack * 0.14);
          }
          color += softKnee(specAccum, 0.88);

          // Grounded contact shadow directly beneath the hero pig
          vec2 dPig = (vWorldPos.xz - uPigPos.xz);
          float shadowRadius = 0.78 + uPigPos.y * 0.18;
          float pigShadow = exp(-dot(dPig / vec2(shadowRadius * 0.85, shadowRadius * 1.15), dPig / vec2(shadowRadius * 0.85, shadowRadius * 1.15)) * 2.2);
          color *= (1.0 - pigShadow * clamp(0.76 - uPigPos.y * 0.25, 0.0, 0.76));

          // Exponential atmospheric fog synced cleanly to linear fog color
          float dist = length(uCamPos - vWorldPos);
          float fogFactor = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
          color = mix(color, uFogColor, clamp(fogFactor, 0.0, 0.94));

          gl_FragColor = vec4(color, 1.0);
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
    for (let i = 0; i < MAX_ROAD_LIGHTS; i++) {
      this.lightPosInt[i].w = 0;
    }
  }

  applyWeather(
    fogColorHex: number,
    fogDensity: number,
    wetness: number,
    roadLightMult: number,
    baseBright: number,
    puddleThresh: number,
  ): void {
    this.material.uniforms.uFogColor.value.setHex(fogColorHex);
    this.material.uniforms.uFogDensity.value = fogDensity;
    this.material.uniforms.uWetness.value = wetness;
    this.material.uniforms.uRoadLightMult.value = roadLightMult;
    this.material.uniforms.uBaseBright.value = baseBright;
    this.material.uniforms.uPuddleThresh.value = puddleThresh;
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
    // Early-out on dry sunny tarmac (zero wasted second scene render pass!)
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
