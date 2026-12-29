/**
 * Moody Overcast Twilight Sky + Volumetric fBM Storm Clouds + PMREMGenerator IBL (`src/world/sky.ts`).
 * Creates the rich amber-horizon-meets-storm-slate mood so wet asphalt puddles glow with cinema color.
 */
import {
  BackSide,
  Color,
  PMREMGenerator,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Mesh,
  Vector3,
  type WebGLRenderer,
} from 'three';

export class TwilightSky {
  readonly mesh: Mesh;
  readonly material: ShaderMaterial;
  readonly fogColor = new Color('#262834');
  readonly sunDir = new Vector3(0.08, 0.14, -1.0).normalize();

  constructor(scene: Scene, renderer: WebGLRenderer) {
    const geo = new SphereGeometry(380, 48, 28);
    this.material = new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTime: { value: 0 },
        uSunDir: { value: this.sunDir.clone() },
        uZenith: { value: new Color('#0c1322') },
        uMidSky: { value: new Color('#232a3e') },
        uHorizon: { value: new Color('#5c4138') },
        uAmberGlow: { value: new Color('#ff8e3c') },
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

          // Base moody twilight gradient
          vec3 col = mix(uHorizon, uMidSky, smoothstep(0.0, 0.28, h));
          col = mix(col, uZenith, smoothstep(0.22, 0.85, h));

          // Warm amber sunset band directly ahead along highway (-Z)
          float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
          float horizonBand = exp(-abs(d.y - 0.05) * 9.5);
          col += uAmberGlow * (pow(sunDot, 5.0) * 0.62 + pow(sunDot, 24.0) * 0.85) * (0.45 + 0.55 * horizonBand);
          col += vec3(0.42, 0.22, 0.14) * horizonBand * smoothstep(-0.2, 0.9, -d.z) * 0.55;

          // Subtle rose/magenta dusk band
          float roseBand = exp(-abs(d.y - 0.16) * 10.0) * smoothstep(-0.4, 0.8, -d.z);
          col += vec3(0.28, 0.11, 0.18) * roseBand * 0.55;

          // Volumetric drifting storm-cloud deck
          if (d.y > 0.01) {
            vec2 cloudUv = d.xz / (d.y + 0.16);
            cloudUv *= 1.35;
            vec2 drift = vec2(uTime * 0.008, uTime * 0.016);
            float n1 = fbm(cloudUv + drift);
            float n2 = fbm(cloudUv * 2.1 - drift * 0.7 + vec2(3.1, 1.7));
            float cloud = smoothstep(0.36, 0.78, n1 * 0.72 + n2 * 0.35);

            // Silver/amber cloud under-rim lit by setting sun
            float rim = smoothstep(0.35, 0.82, n1) * (1.0 - smoothstep(0.55, 0.95, n2));
            vec3 cloudDark = vec3(0.06, 0.08, 0.13);
            vec3 cloudLit = mix(vec3(0.34, 0.28, 0.33), uAmberGlow * 1.15, pow(sunDot, 3.0) * 0.85 + 0.15);
            vec3 cloudCol = mix(cloudDark, cloudLit, rim * (0.4 + 0.6 * pow(sunDot, 1.6)));

            float cloudFade = smoothstep(0.01, 0.18, d.y) * (1.0 - smoothstep(0.75, 1.0, d.y) * 0.15);
            col = mix(col, cloudCol, cloud * cloudFade * 0.82);
          } else {
            // Ground hemisphere reflection base
            col = mix(col, vec3(0.05, 0.06, 0.09), smoothstep(0.0, -0.18, d.y));
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    this.mesh = new Mesh(geo, this.material);
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);

    // Bake PMREM environment map from a mini sky-only scene so chrome bumpers, wet pig skin & windshields reflect dusk sky
    this.bakeIBL(scene, renderer);
  }

  private bakeIBL(scene: Scene, renderer: WebGLRenderer): void {
    const pmrem = new PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const envScene = new Scene();
    const envGeo = new SphereGeometry(12, 24, 16);
    const envMesh = new Mesh(envGeo, this.material);
    envScene.add(envMesh);
    const envRT = pmrem.fromScene(envScene, 0.03);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.72;
    envGeo.dispose();
    pmrem.dispose();
  }

  update(dt: number, camPos: Vector3): void {
    this.material.uniforms.uTime.value += dt;
    this.mesh.position.set(camPos.x, 0, camPos.z);
  }
}
