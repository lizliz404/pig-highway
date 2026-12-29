/**
 * Wet Asphalt Highway with Real-Time Planar Reflections & fBM Puddles (`src/world/road.ts`).
 * Signature 100X visual module:
 * - Real-time half-res WebGLRenderTarget planar reflection mirrored across Y=0
 * - Procedural gritty asphalt, glossy worn tire tracks, crisp painted lane lines & chevrons
 * - fBM puddles dropping roughness to mirror-finish so headlights, gantry signs, sky & pink pig reflect crisply
 * - Animated raindrop ripple rings inside puddles
 * - Dynamic elongated GGX specular streaks for headlights, taillights, and sodium streetlights
 */
import {
  Color,
  LinearFilter,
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

    const geo = new PlaneGeometry(ROAD_TOTAL_WIDTH + 6.0, 460, 1, 1);
    geo.rotateX(-Math.PI / 2);

    this.material = new ShaderMaterial({
      uniforms: {
        uReflectTex: { value: null },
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

        // Animated raindrop ripple normal perturbation inside puddles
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
          return (d / dist) * ring * 0.06;
        }

        void main() {
          vec2 roadUv = vec2(vWorldPos.x, vWorldPos.z - uScroll);
          float absX = abs(vWorldPos.x);
          float halfCarriage = uCarriageWidth * 0.5;

          // Multi-scale asphalt aggregate grain
          float grain = noise(roadUv * 18.0) * 0.55 + noise(roadUv * 44.0) * 0.45;
          float macroVar = fbm(roadUv * 0.09);

          // Worn damp tire tracks along each lane center (x = ±1.6, ±4.8)
          float laneLocal = fract((vWorldPos.x + halfCarriage) / uLaneWidth);
          float tireTrack = exp(-pow((laneLocal - 0.24) * 9.5, 2.0))
                          + exp(-pow((laneLocal - 0.76) * 9.5, 2.0));
          tireTrack *= smoothstep(halfCarriage + 0.4, halfCarriage - 0.3, absX);

          // Procedural fBM puddles (deep mirror in Storm/Twilight, nearly dry in Sunny!)
          float puddleField = fbm(vec2(roadUv.x * 0.22, roadUv.y * 0.075));
          float shoulderBias = smoothstep(halfCarriage - 1.2, halfCarriage + 1.8, absX) * 0.22;
          float puddle = smoothstep(uPuddleThresh, uPuddleThresh + 0.18, puddleField + tireTrack * 0.14 + shoulderBias) * clamp(uWetness * 1.15, 0.0, 1.0);

          // Base asphalt adapts cleanly between Storm obsidian wet & Sunny warm dry slate!
          vec3 dryAsphalt = vec3(0.022, 0.024, 0.030) * uBaseBright * (0.82 + grain * 0.36) * (0.85 + macroVar * 0.28);
          vec3 wetAsphalt = vec3(0.008, 0.010, 0.014) * mix(uBaseBright, 1.0, uWetness) * (0.9 + grain * 0.2);
          vec3 albedo = mix(dryAsphalt, wetAsphalt, clamp(uWetness * 0.55 + puddle * 0.45 + tireTrack * 0.22 * uWetness, 0.0, 1.0));

          // Subtle gravel shoulder beyond carriage edge
          float onShoulder = smoothstep(halfCarriage + 0.15, halfCarriage + 0.6, absX);
          albedo = mix(albedo, vec3(0.018, 0.020, 0.023) * (0.7 + grain * 0.55), onShoulder * 0.8);

          // Painted highway markings (linear colors — crisp without triggering bloom washout!)
          float edgeLine = smoothstep(0.11, 0.055, abs(absX - (halfCarriage - 0.08)));
          float centerLineA = smoothstep(0.08, 0.035, abs(vWorldPos.x - 0.14));
          float centerLineB = smoothstep(0.08, 0.035, abs(vWorldPos.x + 0.14));
          float centerLines = max(centerLineA, centerLineB);
          float dashMask = smoothstep(0.0, 0.12, sin(roadUv.y * 0.72));
          float divLeft = smoothstep(0.09, 0.04, abs(vWorldPos.x + uLaneWidth)) * dashMask;
          float divRight = smoothstep(0.09, 0.04, abs(vWorldPos.x - uLaneWidth)) * dashMask;
          float rumble = smoothstep(0.16, 0.08, abs(absX - (halfCarriage + 0.36)))
                       * step(0.45, fract(roadUv.y * 0.85));

          float whitePaint = max(max(edgeLine, divLeft), max(divRight, rumble * 0.4));
          float wear = 0.76 + 0.24 * noise(roadUv * 4.5);
          albedo = mix(albedo, vec3(0.46, 0.48, 0.50), whitePaint * wear * (1.0 - puddle * 0.38));
          albedo = mix(albedo, vec3(0.68, 0.38, 0.04), centerLines * wear * (1.0 - puddle * 0.32));

          // Surface normal with subtle rain ripples inside puddles & grit outside
          vec2 rippleN = (rainRipple(roadUv * 0.85, uTime) + rainRipple(roadUv * 1.45 + 3.7, uTime * 1.13)) * puddle;
          vec2 gritN = (vec2(noise(roadUv * 24.0), noise(roadUv * 24.0 + 7.1)) - 0.5) * 0.055 * (1.0 - puddle * 0.90);
          vec3 N = normalize(vec3(rippleN.x + gritN.x, 1.0, rippleN.y + gritN.y));
          vec3 V = normalize(uCamPos - vWorldPos);
          float NdotV = max(dot(N, V), 0.001);

          // Schlick Fresnel (water puddles mirror brightly; damp tarmac stays rich dark!)
          float F0 = mix(0.03, 0.085, puddle);
          float fresnel = F0 + (1.0 - F0) * pow(1.0 - NdotV, 3.6);

          // Real-time planar reflection sample
          vec3 reflectCol = vec3(0.025, 0.030, 0.045);
          if (uHasReflection > 0.5) {
            vec2 rUv = vReflectUv.xy / max(vReflectUv.w, 0.0001);
            rUv += (rippleN * 0.42 + gritN * 0.18);
            rUv = clamp(rUv, vec2(0.002), vec2(0.998));
            reflectCol = texture2D(uReflectTex, rUv).rgb;
            // Subtle glossy blur outside puddles
            float dampBlur = (1.0 - puddle) * 0.004;
            if (dampBlur > 0.0006) {
              vec3 s1 = texture2D(uReflectTex, clamp(rUv + vec2(0.0, dampBlur * 3.0), 0.002, 0.998)).rgb;
              vec3 s2 = texture2D(uReflectTex, clamp(rUv - vec2(0.0, dampBlur * 3.0), 0.002, 0.998)).rgb;
              reflectCol = reflectCol * 0.5 + (s1 + s2) * 0.25;
            }
            // Clamp super-bright bloomed reflections so asphalt never turns into a white sheet
            reflectCol = reflectCol / (1.0 + reflectCol * 0.45);
          }

          float reflWeight = mix(0.06 + uWetness * (0.18 + tireTrack * 0.20), 0.90, puddle);
          vec3 color = mix(albedo * 1.45, reflectCol * 0.84, clamp(fresnel * reflWeight * 1.28, 0.02, 0.80));

          // Crisp ambient sky bounce so road markings are readable in every weather!
          color += albedo * mix(1.6, 0.82, uWetness);

          // Controlled dynamic headlights, taillights & sodium streetlights
          float rough = mix(0.42 - uWetness * 0.14 - tireTrack * 0.10, 0.060, puddle);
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
            color += albedo * uLightsCol[i] * NdotL * atten * 2.1;

            // Anisotropic wet-asphalt reflection ribbon along Z axis
            float hx = H.x / (rough * 0.65 + 0.028);
            float hz = H.z / (rough * 2.4 + 0.09);
            float streak = exp(-(hx * hx + hz * hz) * 2.4);
            specAccum += uLightsCol[i] * streak * atten * (0.06 + uWetness * 0.14 + puddle * 0.36 + tireTrack * 0.12);
          }
          // Soft shoulder clamp on accumulated headlight sheen so lanes never blow out to pure white
          color += specAccum / (1.0 + specAccum * 0.85);

          // Grounded contact shadow directly beneath the hero pig
          vec2 dPig = (vWorldPos.xz - uPigPos.xz);
          float shadowRadius = 0.76 + uPigPos.y * 0.18;
          float pigShadow = exp(-dot(dPig / vec2(shadowRadius * 0.85, shadowRadius * 1.15), dPig / vec2(shadowRadius * 0.85, shadowRadius * 1.15)) * 2.2);
          color *= (1.0 - pigShadow * clamp(0.75 - uPigPos.y * 0.25, 0.0, 0.75));

          // Exponential atmospheric fog synced cleanly to linear fog color
          float dist = length(uCamPos - vWorldPos);
          float fogFactor = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
          color = mix(color, uFogColor, clamp(fogFactor, 0.0, 0.94));

          gl_FragColor = vec4(color, 1.0);
        }
      `,
    });

    this.mesh = new Mesh(geo, this.material);
    this.mesh.position.set(0, 0, 0); // symmetric [-230, +230] for both +Z title truck & -Z oncoming play!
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
      minFilter: LinearFilter,
      magFilter: LinearFilter,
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
    if (!this.planarEnabled || !this.reflectCam) {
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

    // Mirror camera position & look target across Y = 0
    mainCam.getWorldDirection(this.tmpDir);
    this.tmpTarget.copy(mainCam.position).addScaledVector(this.tmpDir, 20);

    rCam.position.set(mainCam.position.x, -mainCam.position.y, mainCam.position.z);
    rCam.up.set(0, 1, 0);
    rCam.lookAt(this.tmpTarget.x, -this.tmpTarget.y, this.tmpTarget.z);
    rCam.updateMatrixWorld(true);

    // Compute exact texture projection matrix onto road plane Y = 0
    this.textureMatrix.copy(BIAS_MATRIX);
    this.textureMatrix.multiply(rCam.projectionMatrix);
    this.textureMatrix.multiply(rCam.matrixWorldInverse);

    // Render scene into reflection RT with road hidden & clipping below Y = 0
    const prevVisible = this.mesh.visible;
    const prevRT = renderer.getRenderTarget();
    const prevClips = renderer.clippingPlanes;
    const prevTone = renderer.toneMapping;
    const prevShadows = renderer.shadowMap.autoUpdate;

    this.mesh.visible = false;
    renderer.clippingPlanes = [this.clipPlane];
    renderer.shadowMap.autoUpdate = false;
    renderer.toneMapping = prevTone;
    renderer.setRenderTarget(this.reflectRT);
    renderer.clear();
    renderer.render(scene, rCam);

    // Restore renderer state cleanly
    renderer.setRenderTarget(prevRT);
    renderer.clippingPlanes = prevClips;
    renderer.shadowMap.autoUpdate = prevShadows;
    this.mesh.visible = prevVisible;
    this.material.uniforms.uHasReflection.value = 1.0;
  }

  getScrollDist(): number {
    return this.scrollDist;
  }
}
