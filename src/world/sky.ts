/**
 * Stylized Anime / Comic-Book Sky Dome + Ben-Day Halftone Sky Band + Fluffy 3D Cel-Clouds (`src/world/sky.ts`).
 * Replaces realistic grey fBM fog clouds with bold *Spider-Verse × Hi-Fi Rush* graphic skies:
 * - Crisp stepped sky gradient + upper-sky Ben-Day halftone comic dot fade
 * - Bold stylized graphic sun disc (retro-striped sunset in twilight, blazing starburst in sunny)
 * - Floating chunky 3D cel-shaded cloud clusters in sky matching each weather's palette!
 * - Dynamic storm lightning flash & sparkling angled sunbeams in sunny weather
 */
import {
  AdditiveBlending,
  BackSide,
  Color,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  Vector3,
  type WebGLRenderer,
} from 'three';
import type { WeatherPreset } from './weather';
import { createToonMaterial } from './toonShader';

export class TwilightSky {
  readonly mesh: Mesh;
  readonly material: ShaderMaterial;
  readonly sunDir = new Vector3(0.06, 0.14, -1.0).normalize();

  private readonly cloudGroup = new Group();
  private readonly cloudLitMat: ShaderMaterial;
  private readonly sunbeamGroup = new Group();
  private readonly sunbeamMats: MeshBasicMaterial[] = [];
  private readonly lightningBoltGroup = new Group();
  private lightningBoltTimer = 0;

  constructor(scene: Scene, _renderer: WebGLRenderer, initialPreset: WeatherPreset) {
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
        uSunDisc: { value: new Color(initialPreset.skySunDisc) },
        uCloudCoverage: { value: initialPreset.cloudCoverage },
        uCloudDark: { value: new Color(...initialPreset.cloudDarkColor) },
        uCloudLit: { value: new Color(...initialPreset.cloudLitColor) },
        uLightning: { value: 0.0 },
        uStripedSun: { value: 1.0 },
        uShowSun: { value: 1.0 },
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
        uniform vec3 uSunDisc;
        uniform float uCloudCoverage;
        uniform vec3 uCloudDark;
        uniform vec3 uCloudLit;
        uniform float uLightning;
        uniform float uStripedSun;
        uniform float uShowSun;
        varying vec3 vDir;

        float h21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        // Stylized rotated Ben-Day halftone pattern for upper-sky comic texture
        float benday(vec2 fragPx, float scale, float radius) {
          float cs = 0.70710678;
          vec2 rp = mat2(cs, -cs, cs, cs) * (fragPx / scale);
          float d = length(fract(rp) - 0.5);
          float aa = max(fwidth(d), 0.05);
          return 1.0 - smoothstep(radius - aa, radius + aa, d);
        }

        // Graphic rounded cloud puffs directly inside sky dome shader
        float graphicCloudBand(vec3 d) {
          float h = max(d.y, 0.0);
          if (h < 0.02 || h > 0.65) return 0.0;
          vec2 uv = vec2(atan(d.z, d.x) * 2.2 + uTime * 0.012, h * 3.8);
          float row = floor(uv.y);
          float cell = floor(uv.x * 2.0 + row * 1.7);
          float fx = fract(uv.x * 2.0 + row * 1.7) - 0.5;
          float fy = fract(uv.y) - 0.5;
          float pick = h21(vec2(cell, row * 3.1));
          if (pick > uCloudCoverage) return 0.0;

          float r = 0.24 + pick * 0.14;
          float d0 = length(vec2(fx * 1.25, fy * 1.55)) - r;
          float d1 = length(vec2((fx - 0.22) * 1.35, (fy + 0.06) * 1.65)) - r * 0.72;
          float d2 = length(vec2((fx + 0.21) * 1.35, (fy + 0.08) * 1.65)) - r * 0.68;
          float sdf = min(d0, min(d1, d2));
          float mask = 1.0 - smoothstep(-0.015, 0.015, sdf);
          return mask;
        }

        void main() {
          vec3 d = normalize(vDir);
          float h = clamp(d.y, 0.0, 1.0);

          // Crisp stylized 3-band anime sky gradient!
          vec3 col = mix(uHorizon, uMidSky, smoothstep(0.02, 0.34, h));
          col = mix(col, uZenith, smoothstep(0.28, 0.82, h));

          // Graphic Ben-Day halftone dots sweeping across the mid-to-upper sky band
          float dotBand = smoothstep(0.08, 0.34, h) * (1.0 - smoothstep(0.55, 0.88, h));
          float skyDots = benday(gl_FragCoord.xy, 10.0, mix(0.14, 0.26, dotBand));
          col = mix(col, mix(uZenith, uMidSky, 0.35) * 0.78, skyDots * dotBand * 0.28);

          // Stylized retro-anime horizon sun disc + stepped comic halo rings!
          vec3 sd = normalize(uSunDir);
          float sunDot = dot(d, sd);
          float discAng = 0.986;
          if (uShowSun > 0.5 && d.y > -0.02) {
            float halo1 = smoothstep(0.91, 0.92, sunDot);
            float halo2 = smoothstep(0.955, 0.962, sunDot);
            col = mix(col, mix(col, uAmberGlow, 0.28), halo1);
            col = mix(col, mix(col, uAmberGlow, 0.52), halo2);

            float disc = smoothstep(discAng - 0.0025, discAng + 0.0025, sunDot);
            if (disc > 0.01) {
              vec3 sunCol = mix(uAmberGlow, uSunDisc, smoothstep(0.0, 0.28, h));
              // Classic Outrun / Spider-Verse horizontal stripes across lower half of sunset sun!
              if (uStripedSun > 0.5 && d.y < sd.y + 0.04) {
                float sPhase = fract((sd.y - d.y) * 52.0);
                float gapWidth = clamp((sd.y - d.y) * 4.5 + 0.14, 0.12, 0.48);
                if (sPhase < gapWidth) sunCol = uHorizon;
              }
              col = mix(col, sunCol * 1.15, disc);
            }
          }

          // Subtle cel-shaded horizon graphic cloud layer
          float cMask = graphicCloudBand(d);
          if (cMask > 0.01) {
            float cTop = smoothstep(0.06, 0.28, h);
            vec3 cCol = mix(uCloudDark, uCloudLit, cTop);
            col = mix(col, cCol, cMask * 0.65);
          }

          // Speed-arc sunburst glow behind horizon
          float horizonBand = exp(-h * 9.5);
          col += uAmberGlow * horizonBand * 0.22;

          // Bright cobalt/white comic lightning wash during storm flashes!
          col = mix(col, vec3(0.82, 0.95, 1.0), uLightning * 0.55);

          if (d.y < 0.0) {
            col = mix(col, uHorizon * 0.28, smoothstep(0.0, -0.18, d.y));
          }

          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });

    this.mesh = new Mesh(geo, this.material);
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);

    // Chunky 3D cel-shaded fluffy puff clouds floating in the anime sky!
    this.cloudLitMat = createToonMaterial({
      color: 0xffffff,
      rimBoost: 0.45,
      specIntensity: 0.0,
      halftoneBoost: 0.65,
      shadowOffset: 0.12,
      fog: false,
    });
    const puffGeo = new IcosahedronGeometry(1, 2);

    const buildCloudCluster = (scale: number, seed: number): Group => {
      const g = new Group();
      const puffs = [
        [0, 0.5, 0, 2.2],
        [-2.0, 0.0, 0.2, 1.65],
        [2.1, -0.05, -0.15, 1.75],
        [-1.0, 0.95, -0.25, 1.4],
        [1.15, 0.85, 0.35, 1.35],
        [-3.3, -0.3, 0.0, 1.15],
        [3.35, -0.3, 0.1, 1.2],
      ];
      for (const [px, py, pz, pr] of puffs) {
        const m = new Mesh(puffGeo, this.cloudLitMat);
        m.position.set(px + Math.sin(seed + px) * 0.25, py, pz);
        m.scale.set(pr * 1.15, pr * 0.78, pr * 0.92);
        g.add(m);
      }
      g.scale.setScalar(scale);
      return g;
    };

    const cloudSpots: Array<[number, number, number, number]> = [
      [-34, 29, -110, 2.6],
      [28, 34, -140, 3.0],
      [-14, 42, -175, 3.3],
      [48, 25, -95, 2.2],
      [-55, 22, -88, 2.4],
      [8, 27, -210, 3.6],
      // Also behind Title camera (+Z) so Title sky is packed with dreamy anime clouds!
      [-28, 28, 125, 2.8],
      [24, 32, 150, 3.1],
      [-6, 36, 178, 3.4],
      [42, 24, 105, 2.2],
    ];
    cloudSpots.forEach(([x, y, z, s], idx) => {
      const c = buildCloudCluster(s, idx * 2.1);
      c.position.set(x, y, z);
      this.cloudGroup.add(c);
    });
    scene.add(this.cloudGroup);

    // Sparkling diagonal graphic sunbeams for `sunny` weather!
    const beamGeo = new PlaneGeometry(14, 140);
    for (let i = 0; i < 4; i++) {
      const mat = new MeshBasicMaterial({
        color: 0xfff8c4,
        transparent: true,
        opacity: 0.14,
        blending: AdditiveBlending,
        side: DoubleSide,
        depthWrite: false,
        fog: false,
      });
      const beam = new Mesh(beamGeo, mat);
      beam.position.set(-48 + i * 32, 42, -125 - (i % 2) * 35);
      beam.rotation.z = -0.48;
      this.sunbeamMats.push(mat);
      this.sunbeamGroup.add(beam);
    }
    scene.add(this.sunbeamGroup);

    // Bright yellow jagged continuous comic lightning bolts for `storm`!
    const boltMat = new MeshBasicMaterial({ color: 0xffe938, side: DoubleSide, fog: false });
    const boltCoreMat = new MeshBasicMaterial({ color: 0xffffff, side: DoubleSide, fog: false });
    const buildBolt = (x: number, z: number, scale: number): Group => {
      const g = new Group();
      const makeZigShape = (halfW: number): Shape => {
        const sh = new Shape();
        const pts: Array<[number, number]> = [
          [2.0, 48], [-3.8, 28], [1.8, 25], [-4.8, 6], [0.4, 3], [-6.2, -16],
        ];
        sh.moveTo(pts[0][0] - halfW, pts[0][1]);
        for (let i = 1; i < pts.length; i++) sh.lineTo(pts[i][0] - halfW * (1 - i * 0.12), pts[i][1]);
        for (let i = pts.length - 1; i >= 0; i--) sh.lineTo(pts[i][0] + halfW * (1 - i * 0.12), pts[i][1]);
        sh.closePath();
        return sh;
      };
      const outer = new Mesh(new ShapeGeometry(makeZigShape(2.1)), boltMat);
      const inner = new Mesh(new ShapeGeometry(makeZigShape(0.8)), boltCoreMat);
      inner.position.z = 0.2;
      g.add(outer, inner);
      g.position.set(x, 6, z);
      g.scale.setScalar(scale);
      return g;
    };
    this.lightningBoltGroup.add(buildBolt(-32, -120, 1.25));
    this.lightningBoltGroup.add(buildBolt(36, -145, 1.1));
    this.lightningBoltGroup.add(buildBolt(6, -180, 1.45));
    this.lightningBoltGroup.visible = false;
    scene.add(this.lightningBoltGroup);

    this.applyWeather(scene, initialPreset);
  }

  applyWeather(scene: Scene, preset: WeatherPreset): void {
    this.sunDir.set(...preset.sunDir).normalize();
    this.material.uniforms.uSunDir.value.copy(this.sunDir);
    this.material.uniforms.uZenith.value.setHex(preset.skyZenith);
    this.material.uniforms.uMidSky.value.setHex(preset.skyMid);
    this.material.uniforms.uHorizon.value.setHex(preset.skyHorizon);
    this.material.uniforms.uAmberGlow.value.setHex(preset.skySunGlow);
    this.material.uniforms.uSunDisc.value.setHex(preset.skySunDisc);
    this.material.uniforms.uCloudCoverage.value = preset.cloudCoverage;
    this.material.uniforms.uCloudDark.value.setRGB(...preset.cloudDarkColor);
    this.material.uniforms.uCloudLit.value.setRGB(...preset.cloudLitColor);
    this.material.uniforms.uLightning.value = 0.0;
    this.material.uniforms.uStripedSun.value = preset.id === 'twilight' ? 1.0 : 0.0;
    this.material.uniforms.uShowSun.value = preset.id === 'storm' ? 0.0 : 1.0;

    // Tint 3D fluffy cel-clouds to match weather color script!
    const cloudHex =
      preset.id === 'sunny' ? 0xffffff
      : preset.id === 'twilight' ? 0xffc6a8
      : preset.id === 'storm' ? 0x5d8fff
      : 0xf5e8f8;
    this.cloudLitMat.uniforms.uBaseColor.value.setHex(cloudHex);
    this.cloudGroup.visible = true;

    this.sunbeamGroup.visible = preset.hasSunbeams;
    this.lightningBoltGroup.visible = false;
    scene.environment = null;
  }

  setLightning(amount: number): void {
    this.material.uniforms.uLightning.value = amount;
    if (amount > 0.25) {
      this.lightningBoltGroup.visible = true;
      this.lightningBoltTimer = 0.14;
    } else if (this.lightningBoltTimer <= 0) {
      this.lightningBoltGroup.visible = false;
    }
  }

  update(dt: number, camPos: Vector3): void {
    const t = (this.material.uniforms.uTime.value += dt);
    this.mesh.position.set(camPos.x, 0, camPos.z);
    this.cloudGroup.position.x = Math.sin(t * 0.06) * 6.0;
    if (this.lightningBoltTimer > 0) {
      this.lightningBoltTimer -= dt;
      if (this.lightningBoltTimer <= 0) this.lightningBoltGroup.visible = false;
    }
    if (this.sunbeamGroup.visible) {
      this.sunbeamMats.forEach((m, i) => {
        m.opacity = 0.11 + Math.sin(t * 1.4 + i * 1.7) * 0.04;
      });
    }
  }
}
