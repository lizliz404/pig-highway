/**
 * Dynamic Weather-Aware Sky Dome + Volumetric fBM Clouds + PMREMGenerator IBL (`src/world/sky.ts`).
 * Seamlessly swaps between Storm, Wet Twilight, Blazing Sunny Day, and Foggy Dawn!
 */
import {
  BackSide,
  Color,
  Mesh,
  PMREMGenerator,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  type WebGLRenderer,
} from 'three';
import type { WeatherPreset } from './weather';

export class TwilightSky {
  readonly mesh: Mesh;
  readonly material: ShaderMaterial;
  readonly sunDir = new Vector3(0.08, 0.14, -1.0).normalize();
  private pmrem: PMREMGenerator;
  private readonly envCache = new Map<string, ReturnType<PMREMGenerator['fromScene']>>();

  constructor(scene: Scene, renderer: WebGLRenderer, initialPreset: WeatherPreset) {
    this.pmrem = new PMREMGenerator(renderer);

    const geo = new SphereGeometry(380, 48, 28);
    this.material = new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTime: { value: 0 },
        uSunDir: { value: this.sunDir.clone() },
        uZenith: { value: new Color(initialPreset.skyZenith) },
        uMidSky: { value: new Color(initialPreset.skyMid) },
        uHorizon: { value: new Color(initialPreset.skyHorizon) },
        uAmberGlow: { value: new Color(initialPreset.skySunGlow) },
        uCloudCoverage: { value: initialPreset.cloudCoverage },
        uCloudDark: { value: new Vector3(...initialPreset.cloudDarkColor) },
        uCloudLit: { value: new Vector3(...initialPreset.cloudLitColor) },
        uRoseBand: { value: initialPreset.roseBandStrength },
        uLightning: { value: 0.0 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uZenith;
        uniform vec3 uMidSky;
        uniform vec3 uHorizon;
        uniform vec3 uAmberGlow;
        uniform float uCloudCoverage;
        uniform vec3 uCloudDark;
        uniform vec3 uCloudLit;
        uniform float uRoseBand;
        uniform float uLightning;
        varying vec3 vDir;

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
          mat2 m = mat2(0.80, -0.60, 0.60, 0.80);
          for (int i = 0; i < 5; i++) {
            v += a * noise(p);
            p = m * p * 2.03;
            a *= 0.5;
          }
          return v;
        }

        void main() {
          vec3 d = normalize(vDir);
          float h = clamp(d.y, 0.0, 1.0);

          vec3 col = mix(uHorizon, uMidSky, smoothstep(0.0, 0.30, h));
          col = mix(col, uZenith, smoothstep(0.24, 0.88, h));

          float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
          float horizonBand = exp(-abs(d.y - 0.06) * 9.0);
          col += uAmberGlow * (pow(sunDot, 5.0) * 0.42 + pow(sunDot, 28.0) * 0.92) * (0.4 + 0.6 * horizonBand);

          // Optional twilight rose band
          if (uRoseBand > 0.01) {
            float rose = exp(-abs(d.y - 0.16) * 10.0) * smoothstep(-0.4, 0.8, -d.z);
            col += vec3(0.28, 0.11, 0.18) * rose * uRoseBand;
          }

          // Volumetric drifting cloud deck (sparse bright cumulus on Sunny, thick overcast on Storm/Fog!)
          if (d.y > 0.01) {
            vec2 cloudUv = d.xz / (d.y + 0.16) * 1.35;
            vec2 drift = vec2(uTime * 0.008, uTime * 0.016);
            float n1 = fbm(cloudUv + drift);
            float n2 = fbm(cloudUv * 2.1 - drift * 0.7 + vec2(3.1, 1.7));
            float lowEdge = mix(0.62, 0.24, uCloudCoverage);
            float highEdge = mix(0.86, 0.68, uCloudCoverage);
            float cloud = smoothstep(lowEdge, highEdge, n1 * 0.72 + n2 * 0.34);

            float rim = smoothstep(lowEdge, highEdge + 0.1, n1) * (1.0 - smoothstep(0.55, 0.95, n2));
            vec3 lit = mix(uCloudLit, uAmberGlow * 1.15, pow(sunDot, 3.0) * 0.55);
            vec3 cloudCol = mix(uCloudDark, lit, rim * (0.45 + 0.55 * pow(sunDot, 1.5)));

            // Lightning internal cloud flash
            cloudCol += vec3(0.58, 0.72, 1.0) * uLightning * (0.4 + 0.6 * rim);

            float cloudFade = smoothstep(0.01, 0.16, d.y);
            col = mix(col, cloudCol, cloud * cloudFade * mix(0.65, 0.90, uCloudCoverage));
          } else {
            col = mix(col, uHorizon * 0.22, smoothstep(0.0, -0.18, d.y));
          }

          col += vec3(0.32, 0.42, 0.62) * uLightning * 0.35;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    this.mesh = new Mesh(geo, this.material);
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);

    this.applyWeather(scene, initialPreset);
  }

  applyWeather(scene: Scene, preset: WeatherPreset): void {
    this.sunDir.set(...preset.sunDir).normalize();
    this.material.uniforms.uSunDir.value.copy(this.sunDir);
    this.material.uniforms.uZenith.value.setHex(preset.skyZenith);
    this.material.uniforms.uMidSky.value.setHex(preset.skyMid);
    this.material.uniforms.uHorizon.value.setHex(preset.skyHorizon);
    this.material.uniforms.uAmberGlow.value.setHex(preset.skySunGlow);
    this.material.uniforms.uCloudCoverage.value = preset.cloudCoverage;
    this.material.uniforms.uCloudDark.value.set(...preset.cloudDarkColor);
    this.material.uniforms.uCloudLit.value.set(...preset.cloudLitColor);
    this.material.uniforms.uRoseBand.value = preset.roseBandStrength;
    this.material.uniforms.uLightning.value = 0.0;

    // Cache PMREM environment maps per weather preset so WX cycling is instantaneous with zero hitch!
    let cached = this.envCache.get(preset.id);
    if (!cached) {
      const envScene = new Scene();
      const envGeo = new SphereGeometry(12, 24, 16);
      const envMesh = new Mesh(envGeo, this.material);
      envScene.add(envMesh);
      cached = this.pmrem.fromScene(envScene, 0.03);
      this.envCache.set(preset.id, cached);
      envGeo.dispose();
    }
    scene.environment = cached.texture;
    scene.environmentIntensity = preset.envIntensity;
  }

  setLightning(amount: number): void {
    this.material.uniforms.uLightning.value = amount;
  }

  update(dt: number, camPos: Vector3): void {
    this.material.uniforms.uTime.value += dt;
    this.mesh.position.set(camPos.x, 0, camPos.z);
  }
}
