/**
 * Dual-Mode Highway Sky System (`src/world/sky.ts`):
 * - `REAL`: 7-octave domain-warped 3D fBM storm dome + photographic HDRI PMREM IBL.
 * - `COMIC`: Spider-Verse stepped 3-band sky dome + Ben-Day halftone upper band + striped retro sun
 *   + chunky 3D cel-shaded cloud clusters + diagonal sunbeams + jagged yellow comic lightning bolts!
 * Both rigs are pre-built once and swapped instantaneously via `.visible` with zero shader recompiles.
 */
import {
  AdditiveBlending,
  BackSide,
  Color,
  DoubleSide,
  EquirectangularReflectionMapping,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  ShaderMaterial,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  Vector3,
  type DataTexture,
  type WebGLRenderer,
} from 'three';
import type { ArtStyle } from './style';
import { createToonMaterial } from './toonShader';
import type { WeatherPreset } from './weather';

export class TwilightSky {
  readonly mesh: Mesh;
  readonly material: ShaderMaterial;
  readonly comicMesh: Mesh;
  readonly comicMaterial: ShaderMaterial;
  readonly sunDir = new Vector3(-0.35, 0.14, -1.0).normalize();

  private readonly pmrem: PMREMGenerator;
  private readonly envCache = new Map<string, ReturnType<PMREMGenerator['fromScene']>>();
  private hdriEnv: ReturnType<PMREMGenerator['fromEquirectangular']> | null = null;

  private readonly cloudGroup = new Group();
  private readonly cloudLitMat: ShaderMaterial;
  private readonly sunbeamGroup = new Group();
  private readonly sunbeamMats: MeshBasicMaterial[] = [];
  private readonly lightningBoltGroup = new Group();
  private lightningBoltTimer = 0;

  private style: ArtStyle = 'real';
  private activePreset: WeatherPreset;

  constructor(scene: Scene, renderer: WebGLRenderer, initialPreset: WeatherPreset, hdriTex?: DataTexture) {
    this.activePreset = initialPreset;
    this.pmrem = new PMREMGenerator(renderer);
    this.pmrem.compileEquirectangularShader();
    if (hdriTex) {
      hdriTex.mapping = EquirectangularReflectionMapping;
      this.hdriEnv = this.pmrem.fromEquirectangular(hdriTex);
    }

    const geo = new SphereGeometry(380, 48, 28);

    // 1. REAL sky dome (7-octave domain-warped 3D fBM)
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

          vec3 clearSky = mix(uHorizon, uMidSky, smoothstep(0.0, 0.34, h));
          clearSky = mix(clearSky, uZenith, smoothstep(0.22, 0.88, h));
          clearSky *= mix(0.62, 1.18, west * west);
          clearSky += uAmberGlow * exp(-h * 13.0) * pow(west, 4.5) * 0.55;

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

    // 2. COMIC sky dome (Spider-Verse stepped gradient + Ben-Day dots + retro striped sun)
    const cInit = initialPreset.comic;
    this.comicMaterial = new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTime: { value: 0 },
        uSunDir: { value: this.sunDir.clone() },
        uZenith: { value: new Color(cInit.skyZenith) },
        uMidSky: { value: new Color(cInit.skyMid) },
        uHorizon: { value: new Color(cInit.skyHorizon) },
        uAmberGlow: { value: new Color(cInit.skySunGlow) },
        uSunDisc: { value: new Color(cInit.skySunDisc) },
        uCloudCoverage: { value: cInit.cloudCoverage },
        uCloudDark: { value: new Color(...cInit.cloudDarkColor) },
        uCloudLit: { value: new Color(...cInit.cloudLitColor) },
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

        float benday(vec2 fragPx, float scale, float radius) {
          float cs = 0.70710678;
          vec2 rp = mat2(cs, -cs, cs, cs) * (fragPx / scale);
          float d = length(fract(rp) - 0.5);
          float aa = max(fwidth(d), 0.05);
          return 1.0 - smoothstep(radius - aa, radius + aa, d);
        }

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
          return 1.0 - smoothstep(-0.015, 0.015, min(d0, min(d1, d2)));
        }

        void main() {
          vec3 d = normalize(vDir);
          float h = clamp(d.y, 0.0, 1.0);

          // Crisp stylized 3-band anime sky gradient
          vec3 col = mix(uHorizon, uMidSky, smoothstep(0.03, 0.24, h));
          col = mix(col, uZenith, smoothstep(0.28, 0.68, h));

          // Ben-Day halftone pattern fading gently into the upper zenith!
          float dotZone = smoothstep(0.20, 0.65, h);
          float dots = benday(gl_FragCoord.xy, 9.0, 0.24 + dotZone * 0.12);
          col = mix(col, uZenith * 0.65, dots * dotZone * 0.34);

          // Soft graphic horizon glow band
          col += uAmberGlow * exp(-h * 11.0) * 0.28;

          // Bold retro-striped sunset / blazing anime sun disc!
          if (uShowSun > 0.5) {
            float sunDot = dot(d, normalize(uSunDir));
            float disc = smoothstep(0.986, 0.989, sunDot);
            float halo = smoothstep(0.945, 0.986, sunDot) * 0.22;
            vec3 sCol = uSunDisc;
            if (uStripedSun > 0.5) {
              float stripe = smoothstep(0.32, 0.38, fract(d.y * 28.0));
              float sliceZone = smoothstep(0.18, 0.02, d.y);
              disc *= mix(1.0, stripe, sliceZone);
              sCol = mix(uHorizon, uSunDisc, smoothstep(0.0, 0.22, d.y));
            }
            col += uAmberGlow * halo;
            col = mix(col, sCol, disc);
          }

          // Distant graphic cloud silhouettes inside dome
          float gc = graphicCloudBand(d);
          if (gc > 0.01) {
            vec3 cc = mix(uCloudDark, uCloudLit, smoothstep(0.08, 0.38, h));
            col = mix(col, cc, gc * 0.55);
          }

          col += vec3(0.55, 0.80, 1.0) * uLightning * 0.42;
          if (d.y < 0.0) {
            col = mix(col, uZenith * 0.35, smoothstep(0.0, -0.14, d.y));
          }

          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });

    this.comicMesh = new Mesh(geo, this.comicMaterial);
    this.comicMesh.frustumCulled = false;
    this.comicMesh.visible = false;
    scene.add(this.comicMesh);

    // 3. Chunky 3D Cel-Shaded Cloud Clusters (COMIC only!)
    this.cloudLitMat = createToonMaterial({
      color: 0xffffff,
      fog: false,
      rimBoost: 0.9,
      specIntensity: 0.08,
      halftoneBoost: 0.65,
      shadowOffset: 0.14,
    });
    const puffGeo = new IcosahedronGeometry(1, 1);
    const buildCloudCluster = (scale: number, seed: number): Group => {
      const cg = new Group();
      const puffs: Array<[number, number, number, number]> = [
        [0, 0, 0, 5.2],
        [-4.2, -0.9, 0.4, 3.8],
        [4.5, -0.7, -0.3, 4.1],
        [-1.8, 2.2, 0.2, 3.4],
        [2.0, 1.7, -0.2, 3.2],
      ];
      puffs.forEach(([x, y, z, r], i) => {
        const m = new Mesh(puffGeo, this.cloudLitMat);
        m.position.set(x + Math.sin(seed + i) * 0.6, y, z);
        m.scale.set(r * 1.15, r * 0.72, r * 0.8);
        cg.add(m);
      });
      cg.scale.setScalar(scale);
      return cg;
    };
    const cloudSpots: Array<[number, number, number, number]> = [
      [-55, 36, -155, 3.2],
      [48, 32, -165, 3.0],
      [-10, 44, -195, 3.8],
      [-82, 24, -125, 2.4],
      [76, 27, -210, 3.6],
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
    this.cloudGroup.visible = false;
    scene.add(this.cloudGroup);

    // 4. Sparkling diagonal graphic sunbeams for `sunny` in COMIC mode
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
    this.sunbeamGroup.visible = false;
    scene.add(this.sunbeamGroup);

    // 5. Bright yellow jagged comic lightning bolts for `storm` in COMIC mode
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

    this.applyWeather(scene, initialPreset, 'real');
  }

  applyWeather(scene: Scene, preset: WeatherPreset, style: ArtStyle = this.style): void {
    this.activePreset = preset;
    this.style = style;
    const isComic = style === 'comic';

    // Update REAL sky dome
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

    if (preset.id === 'sunny') {
      this.material.uniforms.uTownHaze.value.set(0.08, 0.10, 0.12);
    } else if (preset.id === 'storm') {
      this.material.uniforms.uTownHaze.value.set(0.16, 0.085, 0.032);
    } else if (preset.id === 'fog') {
      this.material.uniforms.uTownHaze.value.set(0.24, 0.19, 0.12);
    } else {
      this.material.uniforms.uTownHaze.value.set(0.24, 0.11, 0.038);
    }

    // Update COMIC sky dome
    const c = preset.comic;
    this.comicMaterial.uniforms.uSunDir.value.copy(this.sunDir);
    this.comicMaterial.uniforms.uZenith.value.setHex(c.skyZenith);
    this.comicMaterial.uniforms.uMidSky.value.setHex(c.skyMid);
    this.comicMaterial.uniforms.uHorizon.value.setHex(c.skyHorizon);
    this.comicMaterial.uniforms.uAmberGlow.value.setHex(c.skySunGlow);
    this.comicMaterial.uniforms.uSunDisc.value.setHex(c.skySunDisc);
    this.comicMaterial.uniforms.uCloudCoverage.value = c.cloudCoverage;
    this.comicMaterial.uniforms.uCloudDark.value.setRGB(...c.cloudDarkColor);
    this.comicMaterial.uniforms.uCloudLit.value.setRGB(...c.cloudLitColor);
    this.comicMaterial.uniforms.uLightning.value = 0.0;
    this.comicMaterial.uniforms.uStripedSun.value = preset.id === 'twilight' ? 1.0 : 0.0;
    this.comicMaterial.uniforms.uShowSun.value = preset.id === 'storm' ? 0.0 : 1.0;
    this.cloudLitMat.uniforms.uBaseColor.value.setHex(c.cloudHex);

    // Toggle visibility cleanly with zero allocations
    this.mesh.visible = !isComic;
    this.comicMesh.visible = isComic;
    this.cloudGroup.visible = isComic;
    this.sunbeamGroup.visible = isComic && c.hasSunbeams;
    this.lightningBoltGroup.visible = false;

    if (isComic) {
      scene.environment = null;
      return;
    }

    // REAL mode: photographic overcast twilight HDRI PMREM for dusk/storm/fog, cached procedural for sunny!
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

  setStyle(scene: Scene, style: ArtStyle): void {
    this.applyWeather(scene, this.activePreset, style);
  }

  setLightning(amount: number): void {
    this.material.uniforms.uLightning.value = amount;
    this.comicMaterial.uniforms.uLightning.value = amount;
    if (this.style === 'comic' && amount > 0.25) {
      this.lightningBoltGroup.visible = true;
      this.lightningBoltTimer = 0.14;
    } else if (this.lightningBoltTimer <= 0 || this.style !== 'comic') {
      this.lightningBoltGroup.visible = false;
    }
  }

  update(dt: number, camPos: Vector3): void {
    const t = (this.material.uniforms.uTime.value += dt);
    this.comicMaterial.uniforms.uTime.value = t;
    this.mesh.position.set(camPos.x, 0, camPos.z);
    this.comicMesh.position.set(camPos.x, 0, camPos.z);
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
