/**
 * 3D Domain-Warped 7-Octave fBM Sky Dome + Town-Light Under-Haze + Cached PMREM IBL (`src/world/sky.ts`).
 * Original TypeScript/GLSL inspired by optical twilight/storm rendering:
 * - True 3D domain-warped multi-octave clouds with sunlit/westward edges & heavy storm bellies
 * - Warm sodium town-glow lighting the low overcast haze from below
 * - Supports all 4 swappable weather presets (`twilight`, `storm`, `sunny`, `fog`) + lightning flash
 */
import {
  BackSide,
  Color,
  EquirectangularReflectionMapping,
  Mesh,
  PMREMGenerator,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  type DataTexture,
  type WebGLRenderer,
} from 'three';
import type { WeatherPreset } from './weather';

export class TwilightSky {
  readonly mesh: Mesh;
  readonly material: ShaderMaterial;
  readonly sunDir = new Vector3(-0.35, 0.14, -1.0).normalize();
  private pmrem: PMREMGenerator;
  private readonly envCache = new Map<string, ReturnType<PMREMGenerator['fromScene']>>();
  private hdriEnv: ReturnType<PMREMGenerator['fromEquirectangular']> | null = null;

  constructor(scene: Scene, renderer: WebGLRenderer, initialPreset: WeatherPreset, hdriTex?: DataTexture) {
    this.pmrem = new PMREMGenerator(renderer);
    this.pmrem.compileEquirectangularShader();
    if (hdriTex) {
      hdriTex.mapping = EquirectangularReflectionMapping;
      this.hdriEnv = this.pmrem.fromEquirectangular(hdriTex);
    }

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
        uTownHaze: { value: new Vector3(0.22, 0.10, 0.035) },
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
        uniform vec3 uTownHaze;
        uniform float uLightning;
        varying vec3 vDir;

        float h31(vec3 p) {
          p = fract(p * 0.3183099 + 0.1);
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }

        float n3(vec3 x) {
          vec3 i = floor(x);
          vec3 f = fract(x);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(
              mix(h31(i), h31(i + vec3(1.0, 0.0, 0.0)), f.x),
              mix(h31(i + vec3(0.0, 1.0, 0.0)), h31(i + vec3(1.0, 1.0, 0.0)), f.x),
              f.y
            ),
            mix(
              mix(h31(i + vec3(0.0, 0.0, 1.0)), h31(i + vec3(1.0, 0.0, 1.0)), f.x),
              mix(h31(i + vec3(0.0, 1.0, 1.0)), h31(i + vec3(1.0, 1.0, 1.0)), f.x),
              f.y
            ),
            f.z
          );
        }

        // 7-octave domain-warped 3D fBM for deep volumetric storm decks!
        float fb7(vec3 p) {
          float acc = 0.0;
          float amp = 0.5;
          for (int i = 0; i < 7; i++) {
            acc += amp * n3(p);
            p = p * 2.03 + vec3(1.7, 9.2, 3.1);
            amp *= 0.5;
          }
          return acc;
        }

        void main() {
          vec3 d = normalize(vDir);
          float h = max(d.y, 0.0);
          vec2 sunXZ = normalize(uSunDir.xz + vec2(1e-5));
          float west = 0.5 + 0.5 * dot(normalize(d.xz + vec2(1e-5)), sunXZ);

          // Rich blue-hour clear sky gradient + subtle horizon glow
          vec3 clearSky = mix(uHorizon, uMidSky, smoothstep(0.0, 0.34, h));
          clearSky = mix(clearSky, uZenith, smoothstep(0.22, 0.88, h));
          clearSky *= mix(0.62, 1.18, west * west);
          clearSky += uAmberGlow * exp(-h * 13.0) * pow(west, 4.5) * 0.55;

          // 3D domain-warped storm-cloud ceiling with directional self-shadowing edges!
          float drift = uTime * 0.008;
          vec3 p = vec3(d.x, 0.0, d.z) / (h + 0.16) * 1.12 + vec3(4.3 + drift, 0.0, 1.7 + drift * 1.4);
          vec3 warp = vec3(fb7(p * 0.85 + 3.0), fb7(p * 0.85 + 11.0), 0.0);
          float n = fb7(p * vec3(0.75, 1.0, 1.25) + warp * 1.65);
          float nEdge = fb7(p * vec3(0.75, 1.0, 1.25) + warp * 1.65 + vec3(0.13, 0.0, 0.05));

          float lowEdge = mix(0.56, 0.34, uCloudCoverage);
          float highEdge = mix(0.76, 0.52, uCloudCoverage);
          float cov = smoothstep(lowEdge, highEdge, n);
          float thick = smoothstep(lowEdge + 0.04, highEdge + 0.18, n);
          float edgeLit = clamp((n - nEdge) * 5.0 + 0.5, 0.0, 1.0);

          vec3 cloudCol = mix(uCloudLit, uCloudDark, thick) * mix(0.72, 1.32, edgeLit) * mix(0.65, 1.15, west);
          cloudCol = mix(cloudCol, clearSky * 0.55, exp(-h * 14.0) * 0.48);
          cloudCol += vec3(0.58, 0.72, 1.0) * uLightning * (0.35 + 0.65 * edgeLit);

          vec3 col = mix(clearSky, cloudCol, cov * mix(0.95, 0.68, exp(-h * 9.0)));

          // Sodium town lights warming the low mist from below!
          col += uTownHaze * exp(-h * 7.8) * 0.72;
          col += vec3(0.28, 0.38, 0.58) * uLightning * 0.32;

          if (d.y < 0.0) {
            col = mix(col, uHorizon * 0.18, smoothstep(0.0, -0.14, d.y));
          }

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
    this.material.uniforms.uLightning.value = 0.0;

    // Warm sodium town glow under-haze in wet dusk/storm/fog, neutral clear sky in sunny
    if (preset.id === 'sunny') {
      this.material.uniforms.uTownHaze.value.set(0.08, 0.10, 0.12);
    } else if (preset.id === 'storm') {
      this.material.uniforms.uTownHaze.value.set(0.16, 0.085, 0.032);
    } else if (preset.id === 'fog') {
      this.material.uniforms.uTownHaze.value.set(0.24, 0.19, 0.12);
    } else {
      this.material.uniforms.uTownHaze.value.set(0.24, 0.11, 0.038);
    }

    // Use real photographic overcast twilight HDRI PMREM for wet dusk/storm/fog specular reflections!
    if (this.hdriEnv && preset.id !== 'sunny') {
      scene.environment = this.hdriEnv.texture;
      scene.environmentIntensity = preset.envIntensity * (preset.id === 'storm' ? 0.85 : 1.25);
      return;
    }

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
