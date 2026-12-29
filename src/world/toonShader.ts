/**
 * Unified 3-Band Comic Cel-Shading + Ben-Day Halftone + Distance-Compensated Ink Outlines (`src/world/toonShader.ts`).
 *
 * Adapted directly from `feat/art-b-comic-celshaded` with added `SkinnedMesh` bone-skinning support
 * so the real sculpted CC0 `pig.glb` (31-bone skeleton) animates seamlessly alongside its ink outline!
 * All cel materials share global weather-reactive uniforms (`TOON_GLOBALS`).
 */
import {
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  FrontSide,
  Mesh,
  ShaderMaterial,
  SkinnedMesh,
  Vector2,
  Vector3,
  type Texture,
} from 'three';

export interface ToonWeatherGlobals {
  keyDir: [number, number, number];
  keyColor: number;
  midTint: number;
  shadowTint: number;
  rimColor: number;
  rimStrength: number;
  inkColor: number;
  fogColor: number;
  fogDensity: number;
  dotScale: number;
  dotStrength: number;
  lightning: number;
}

export const TOON_GLOBALS = {
  uLightDir: { value: new Vector3(0.45, 0.72, -0.52).normalize() },
  uKeyColor: { value: new Color(0xfff1dc) },
  uMidTint: { value: new Color(0x7c5da6) },
  uShadowTint: { value: new Color(0x281847) },
  uRimColor: { value: new Color(0xffb87a) },
  uRimStrength: { value: 0.75 },
  uInkColor: { value: new Color(0x110c1c) },
  uFogColor: { value: new Color(0x3a245e) },
  uFogDensity: { value: 0.0068 },
  uDotScale: { value: 5.5 },
  uDotStrength: { value: 0.42 },
  uLightning: { value: 0.0 },
  uResolution: { value: new Vector2(1366, 820) },
};

export function updateToonWeather(g: ToonWeatherGlobals): void {
  TOON_GLOBALS.uLightDir.value.set(...g.keyDir).normalize();
  TOON_GLOBALS.uKeyColor.value.setHex(g.keyColor);
  TOON_GLOBALS.uMidTint.value.setHex(g.midTint);
  TOON_GLOBALS.uShadowTint.value.setHex(g.shadowTint);
  TOON_GLOBALS.uRimColor.value.setHex(g.rimColor);
  TOON_GLOBALS.uRimStrength.value = g.rimStrength;
  TOON_GLOBALS.uInkColor.value.setHex(g.inkColor);
  TOON_GLOBALS.uFogColor.value.setHex(g.fogColor);
  TOON_GLOBALS.uFogDensity.value = g.fogDensity;
  TOON_GLOBALS.uDotScale.value = g.dotScale;
  TOON_GLOBALS.uDotStrength.value = g.dotStrength;
  TOON_GLOBALS.uLightning.value = g.lightning;
}

export function setToonLightning(amount: number): void {
  TOON_GLOBALS.uLightning.value = amount;
}

export function setToonResolution(w: number, h: number): void {
  TOON_GLOBALS.uResolution.value.set(Math.max(1, w), Math.max(1, h));
}

export interface ToonMaterialOptions {
  color?: number | Color;
  map?: Texture | null;
  emissive?: number | Color;
  emissiveIntensity?: number;
  emissiveMap?: Texture | null;
  rimBoost?: number;
  specIntensity?: number;
  specSize?: number;
  shadowOffset?: number;
  halftoneBoost?: number;
  unlit?: boolean;
  fog?: boolean;
  transparent?: boolean;
  opacity?: number;
  doubleSide?: boolean;
  depthWrite?: boolean;
}

const TOON_VERT = /* glsl */ `
  #include <skinning_pars_vertex>
  varying vec3 vNormalW;
  varying vec3 vViewPos;
  varying vec3 vWorldPos;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec3 objectNormal = vec3(normal);
    vec3 transformed = vec3(position);
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #include <skinning_vertex>
    vec4 wp = modelMatrix * vec4(transformed, 1.0);
    vWorldPos = wp.xyz;
    vNormalW = normalize(mat3(modelMatrix) * objectNormal);
    vec4 mvPos = viewMatrix * wp;
    vViewPos = -mvPos.xyz;
    gl_Position = projectionMatrix * mvPos;
  }
`;

const TOON_FRAG = /* glsl */ `
  uniform vec3 uBaseColor;
  uniform sampler2D uMap;
  uniform float uHasMap;
  uniform vec3 uEmissive;
  uniform float uEmissiveInt;
  uniform sampler2D uEmissiveMap;
  uniform float uHasEmissiveMap;

  uniform float uRimBoost;
  uniform float uSpecIntensity;
  uniform float uSpecSize;
  uniform float uShadowOffset;
  uniform float uHalftoneBoost;
  uniform float uUnlit;
  uniform float uUseFog;
  uniform float uOpacity;

  // Shared global comic weather uniforms
  uniform vec3 uLightDir;
  uniform vec3 uKeyColor;
  uniform vec3 uMidTint;
  uniform vec3 uShadowTint;
  uniform vec3 uRimColor;
  uniform float uRimStrength;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform float uDotScale;
  uniform float uDotStrength;
  uniform float uLightning;

  varying vec3 vNormalW;
  varying vec3 vViewPos;
  varying vec3 vWorldPos;
  varying vec2 vUv;

  // Screen-space rotated Ben-Day comic halftone dots (zero moire, crisp AA!)
  float bendayDot(vec2 fragPx, float radius) {
    float cs = 0.70710678;
    float sn = 0.70710678;
    vec2 rp = mat2(cs, -sn, sn, cs) * (fragPx / max(uDotScale, 2.0));
    vec2 cell = fract(rp) - 0.5;
    float d = length(cell);
    float aa = max(fwidth(d), 0.04);
    return 1.0 - smoothstep(radius - aa, radius + aa, d);
  }

  // Procedural painterly brush-stroke grain (*The Witness* 3D×2D hand-painted oil/gouache feel!)
  float brushHash(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 41.3);
    return fract(p.x * p.y);
  }

  float brushNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(brushHash(i), brushHash(i + vec2(1.0, 0.0)), f.x),
      mix(brushHash(i + vec2(0.0, 1.0)), brushHash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  float painterlyStroke(vec2 wp, vec2 uv) {
    vec2 p = mat2(0.86, -0.51, 0.51, 0.86) * (uv * vec2(18.0, 5.5) + wp * 0.45);
    return brushNoise(p) * 0.62 + brushNoise(p * 2.3 + 4.1) * 0.38;
  }

  void main() {
    vec3 base = uBaseColor;
    float alpha = uOpacity;
    if (uHasMap > 0.5) {
      vec4 tex = texture2D(uMap, vUv);
      base *= tex.rgb;
      alpha *= tex.a;
    }
    if (alpha < 0.02) discard;

    vec3 col;
    if (uUnlit > 0.5) {
      col = base;
    } else {
      vec3 N = normalize(vNormalW);
      vec3 V = normalize(vViewPos);
      vec3 L = normalize(uLightDir);
      vec3 H = normalize(L + V);

      // Broad painterly gouache strokes + dry-brush flecks (*The Witness* ref 03/04 surface feel!)
      float stroke = painterlyStroke(vWorldPos.xz + vWorldPos.yy, vUv);
      float ndl = dot(N, L) * 0.5 + 0.5 + uShadowOffset + (stroke - 0.5) * 0.16;

      // Crisp 3-band stepped Cel shading with grounded watercolor pigment pooling
      float litBand = smoothstep(0.57, 0.66, ndl);
      float midBand = smoothstep(0.30, 0.39, ndl);
      float pigment = 0.88 + stroke * 0.22;

      vec3 shadowCol = mix(base * uShadowTint * 1.45, uShadowTint, 0.42) * pigment;
      vec3 midCol    = mix(base * mix(vec3(1.0), uMidTint, 0.34), base * 0.88, 0.20) * pigment;
      vec3 litCol    = base * mix(vec3(1.0), uKeyColor, 0.20) * (0.96 + stroke * 0.12);

      col = mix(shadowCol, midCol, midBand);
      col = mix(col, litCol, litBand);

      // Subtle dry-brush paint fleck accent on vertical planes (inspired by witness-ref-02/04!)
      float fleck = smoothstep(0.86, 0.94, brushNoise(vWorldPos.xy * 1.9 + vWorldPos.yz * 1.7 + 11.3));
      col = mix(col, mix(uRimColor, vec3(0.98, 0.14, 0.55), step(0.5, fract(vWorldPos.z * 0.37))), fleck * 0.08 * uHalftoneBoost * (1.0 - litBand * 0.5));

      // Subtle magenta/cyan edge bleed on shadow terminator (inkwell Misregister feel)
      float termBand = (midBand - midBand * midBand) * 4.0;
      col += vec3(0.42, 0.05, 0.24) * termBand * 0.09 * uHalftoneBoost;

      // Ben-Day halftone dots strictly inside shadow & low-mid comic band!
      float inShadow = (1.0 - midBand) * 0.85 + (midBand - litBand) * 0.30;
      if (inShadow > 0.02 && uDotStrength * uHalftoneBoost > 0.01) {
        float dotRadius = mix(0.16, 0.32, 1.0 - clamp(ndl, 0.0, 1.0));
        float dots = bendayDot(gl_FragCoord.xy, dotRadius);
        vec3 dotInk = uShadowTint * 0.36;
        col = mix(col, dotInk, dots * inShadow * uDotStrength * uHalftoneBoost);
      }

      // Crisp stepped graphic specular cel highlight (never blow out to bloom white!)
      float specVal = max(dot(N, H), 0.0) + (stroke - 0.5) * 0.06;
      float specBand = smoothstep(uSpecSize, uSpecSize + 0.03, specVal);
      col += mix(uKeyColor, vec3(1.0), 0.35) * specBand * min(uSpecIntensity, 0.26);

      // Surgical colored Fresnel rim-light (tight crisp edge — never floods the whole mesh!)
      float fres = 1.0 - max(dot(N, V), 0.0);
      float rimMask = smoothstep(0.66, 0.74, fres) * (0.45 + 0.55 * clamp(dot(N, L) + 0.45, 0.0, 1.0));
      col += uRimColor * rimMask * uRimStrength * uRimBoost * 0.56;

      // Subtle opposite-side magenta rim bounce on silhouettes
      float oppRim = smoothstep(0.72, 0.80, fres) * smoothstep(0.1, -0.5, dot(N, L));
      col += vec3(0.95, 0.10, 0.50) * oppRim * uRimBoost * 0.18 * uHalftoneBoost;

      // Storm lightning rim flash (crisp highlight, zero nuclear whiteout!)
      col += vec3(0.32, 0.88, 1.0) * uLightning * (0.12 + 0.34 * fres);

      // Soft cap lit non-emissive surfaces below bloom threshold so pig & cars stay vivid!
      col = min(col, vec3(0.98));
    }

    // Emissive accent (headlights, signs, neon billboards, pig lift)
    if (uEmissiveInt > 0.001) {
      vec3 em = uEmissive;
      if (uHasEmissiveMap > 0.5) {
        em *= texture2D(uEmissiveMap, vUv).rgb;
      }
      col += em * uEmissiveInt;
    }

    if (uUseFog > 0.5) {
      float dist = length(vViewPos);
      float fogFactor = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
      col = mix(col, uFogColor, clamp(fogFactor, 0.0, 0.92));
    }

    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createToonMaterial(opts: ToonMaterialOptions = {}): ShaderMaterial {
  const baseCol = opts.color instanceof Color ? opts.color.clone() : new Color(opts.color ?? 0xffffff);
  const emCol = opts.emissive instanceof Color ? opts.emissive.clone() : new Color(opts.emissive ?? 0x000000);
  return new ShaderMaterial({
    transparent: opts.transparent ?? false,
    depthWrite: opts.depthWrite ?? !(opts.transparent ?? false),
    side: opts.doubleSide ? DoubleSide : FrontSide,
    uniforms: {
      uBaseColor: { value: baseCol },
      uMap: { value: opts.map ?? null },
      uHasMap: { value: opts.map ? 1.0 : 0.0 },
      uEmissive: { value: emCol },
      uEmissiveInt: { value: opts.emissiveIntensity ?? 0.0 },
      uEmissiveMap: { value: opts.emissiveMap ?? null },
      uHasEmissiveMap: { value: opts.emissiveMap ? 1.0 : 0.0 },
      uRimBoost: { value: opts.rimBoost ?? 1.0 },
      uSpecIntensity: { value: opts.specIntensity ?? 0.18 },
      uSpecSize: { value: opts.specSize ?? 0.90 },
      uShadowOffset: { value: opts.shadowOffset ?? 0.0 },
      uHalftoneBoost: { value: opts.halftoneBoost ?? 1.0 },
      uUnlit: { value: opts.unlit ? 1.0 : 0.0 },
      uUseFog: { value: (opts.fog ?? true) ? 1.0 : 0.0 },
      uOpacity: { value: opts.opacity ?? 1.0 },
      // Shared global comic uniforms
      uLightDir: TOON_GLOBALS.uLightDir,
      uKeyColor: TOON_GLOBALS.uKeyColor,
      uMidTint: TOON_GLOBALS.uMidTint,
      uShadowTint: TOON_GLOBALS.uShadowTint,
      uRimColor: TOON_GLOBALS.uRimColor,
      uRimStrength: TOON_GLOBALS.uRimStrength,
      uFogColor: TOON_GLOBALS.uFogColor,
      uFogDensity: TOON_GLOBALS.uFogDensity,
      uDotScale: TOON_GLOBALS.uDotScale,
      uDotStrength: TOON_GLOBALS.uDotStrength,
      uLightning: TOON_GLOBALS.uLightning,
    },
    vertexShader: TOON_VERT,
    fragmentShader: TOON_FRAG,
  });
}

// =========================================================================
// CRISP DISTANCE-COMPENSATED BLACK INK OUTLINES (Inverted-Hull BackSide)
// =========================================================================

const OUTLINE_VERT = /* glsl */ `
  #include <skinning_pars_vertex>
  attribute vec3 aSmoothNormal;
  uniform float uThickness;
  uniform float uMinDist;
  uniform float uMaxThickness;
  varying float vDist;

  void main() {
    vec3 nrm = length(aSmoothNormal) > 0.001 ? normalize(aSmoothNormal) : normalize(normal);
    vec3 objectNormal = nrm;
    vec3 transformed = vec3(position);
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #include <skinning_vertex>

    vec4 mvPos = modelViewMatrix * vec4(transformed, 1.0);
    float dist = max(-mvPos.z, uMinDist);
    vDist = dist;

    // Distance-compensated world extrusion so outlines stay crisp ~2-3 px at close AND mid range!
    float scale = clamp(uThickness * (0.45 + dist * 0.072), uThickness * 0.55, uMaxThickness);
    vec3 outN = length(objectNormal) > 0.001 ? normalize(objectNormal) : vec3(0.0, 1.0, 0.0);
    vec3 extruded = transformed + outN * scale;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(extruded, 1.0);
  }
`;

const OUTLINE_FRAG = /* glsl */ `
  uniform vec3 uInkColor;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform float uFadeDist;
  varying float vDist;

  void main() {
    vec3 col = uInkColor;
    float fogFactor = 1.0 - exp(-pow(vDist * uFogDensity, 2.0));
    col = mix(col, uFogColor, clamp(fogFactor * 0.92, 0.0, 0.92));
    // Gently recede ink thickness/contrast far down the horizon so silhouettes stay clean
    float far = smoothstep(uFadeDist * 0.55, uFadeDist, vDist);
    col = mix(col, uFogColor, far * 0.55);
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const smoothGeoCache = new WeakMap<BufferGeometry, BufferGeometry>();

/**
 * Clones a geometry and attaches welded `aSmoothNormal` so flat-shaded boxes,
 * beveled vehicles, and extruded barriers get GAP-FREE comic ink outlines!
 */
export function getSmoothOutlineGeometry(src: BufferGeometry): BufferGeometry {
  const cached = smoothGeoCache.get(src);
  if (cached) return cached;

  const clone = src.clone();
  const pos = clone.attributes.position;
  const nrm = clone.attributes.normal;
  if (!pos || !nrm) {
    smoothGeoCache.set(src, clone);
    return clone;
  }

  const accum = new Map<string, [number, number, number]>();
  for (let i = 0; i < pos.count; i++) {
    const key = `${Math.round(pos.getX(i) * 1000)},${Math.round(pos.getY(i) * 1000)},${Math.round(pos.getZ(i) * 1000)}`;
    let entry = accum.get(key);
    if (!entry) {
      entry = [0, 0, 0];
      accum.set(key, entry);
    }
    entry[0] += nrm.getX(i);
    entry[1] += nrm.getY(i);
    entry[2] += nrm.getZ(i);
  }

  const smoothArr = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const key = `${Math.round(pos.getX(i) * 1000)},${Math.round(pos.getY(i) * 1000)},${Math.round(pos.getZ(i) * 1000)}`;
    const e = accum.get(key)!;
    const len = Math.hypot(e[0], e[1], e[2]) || 1;
    smoothArr[i * 3] = e[0] / len;
    smoothArr[i * 3 + 1] = e[1] / len;
    smoothArr[i * 3 + 2] = e[2] / len;
  }

  clone.setAttribute('aSmoothNormal', new BufferAttribute(smoothArr, 3));
  smoothGeoCache.set(src, clone);
  return clone;
}

const outlineMatCache = new Map<string, ShaderMaterial>();

export function getOutlineMaterial(thickness = 0.028, maxThickness = 0.085, fadeDist = 115): ShaderMaterial {
  const key = `${thickness.toFixed(4)}|${maxThickness.toFixed(4)}|${fadeDist}`;
  let mat = outlineMatCache.get(key);
  if (!mat) {
    mat = new ShaderMaterial({
      side: BackSide,
      uniforms: {
        uThickness: { value: thickness },
        uMinDist: { value: 1.5 },
        uMaxThickness: { value: maxThickness },
        uFadeDist: { value: fadeDist },
        uInkColor: TOON_GLOBALS.uInkColor,
        uFogColor: TOON_GLOBALS.uFogColor,
        uFogDensity: TOON_GLOBALS.uFogDensity,
      },
      vertexShader: OUTLINE_VERT,
      fragmentShader: OUTLINE_FRAG,
    });
    outlineMatCache.set(key, mat);
  }
  return mat;
}

/**
 * Attach a crisp black comic ink outline child mesh directly onto any Mesh or SkinnedMesh!
 * For `SkinnedMesh` (like the animated GLB pig), attaches a bound `SkinnedMesh` outline so it
 * bends in lockstep with every bone animation frame!
 */
export function addInkOutline(
  mesh: Mesh,
  thickness = 0.028,
  maxThickness = 0.085,
  fadeDist = 115,
): Mesh {
  const outGeo = getSmoothOutlineGeometry(mesh.geometry);
  const outMat = getOutlineMaterial(thickness, maxThickness, fadeDist);
  let outline: Mesh;
  if ((mesh as SkinnedMesh).isSkinnedMesh && mesh.parent) {
    const src = mesh as SkinnedMesh;
    const skOut = new SkinnedMesh(outGeo, outMat);
    skOut.bind(src.skeleton, src.bindMatrix);
    skOut.frustumCulled = src.frustumCulled;
    skOut.position.copy(src.position);
    skOut.quaternion.copy(src.quaternion);
    skOut.scale.copy(src.scale);
    skOut.castShadow = false;
    skOut.receiveShadow = false;
    skOut.raycast = () => {};
    mesh.parent.add(skOut);
    outline = skOut;
  } else {
    outline = new Mesh(outGeo, outMat);
    outline.castShadow = false;
    outline.receiveShadow = false;
    outline.raycast = () => {};
    mesh.add(outline);
  }
  return outline;
}
