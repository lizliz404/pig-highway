/**
 * Lean Progressive CC0 Asset Loader (`src/assets/loaders.ts`).
 * - ZERO HDRI download (procedural 7-octave sky + PMREM bakes locally in ~8ms at 0 KB!).
 * - ZERO KTX2/Basis WASM transcoder (all GLBs now use native browser `EXT_texture_webp`!).
 * - Progressive 2-stage non-blocking boot:
 *   1. `loadPriorityAssets(onProgress)` -> `pig.glb` + `semi.glb` with real byte-stage progress (20% -> 88%).
 *   2. `loadBackgroundAssets()` -> streams `sedan`, `suv`, `van` + PBR asphalt/concrete maps silently!
 */
import {
  CanvasTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  SRGBColorSpace,
  TextureLoader,
  type Texture,
} from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

export interface RoadPbrMaps {
  diff: Texture;
  nor: Texture;
  rough: Texture;
}

export interface PriorityAssets {
  pig: GLTF;
  semi: GLTF;
}

export interface BackgroundAssets {
  sedan: GLTF;
  suv: GLTF;
  van: GLTF;
  asphalt: RoadPbrMaps;
  concrete: RoadPbrMaps;
}

function configureMap(tex: Texture, srgb: boolean, repeatX = 1, repeatY = 1): Texture {
  if (srgb) tex.colorSpace = SRGBColorSpace;
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.magFilter = LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

/** Tiny synchronous 64×64 procedural PBR placeholder so the wet motorway renders on Frame 1 (<50ms)! */
export function createFallbackPbrMaps(baseHex = '#3a3d42'): RoadPbrMaps {
  const mk = (fill: string, srgb: boolean) => {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 420; i++) {
      const v = srgb ? 48 + ((i * 37) % 36) : 120 + ((i * 53) % 24);
      ctx.fillStyle = srgb ? `rgb(${v},${v},${v + 2})` : `rgb(${v},${v},255)`;
      ctx.fillRect((i * 19) % 64, (i * 29) % 64, 2, 2);
    }
    const tex = new CanvasTexture(c);
    return configureMap(tex, srgb, 1, 1);
  };
  return {
    diff: mk(baseHex, true),
    nor: mk('#8080ff', false),
    rough: mk('#999999', false),
  };
}

let sharedLoader: GLTFLoader | null = null;
async function getGltfLoader(): Promise<GLTFLoader> {
  await MeshoptDecoder.ready;
  if (!sharedLoader) {
    sharedLoader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  }
  return sharedLoader;
}

async function loadGltfWithRetry(
  url: string,
  retries = 2,
  onProgress?: (loaded: number, total: number) => void,
): Promise<GLTF> {
  const loader = await getGltfLoader();
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await loader.loadAsync(url, (evt) => {
        if (onProgress && evt.lengthComputable && evt.total > 0) {
          onProgress(evt.loaded, evt.total);
        }
      });
    } catch (err) {
      lastErr = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 350 * (attempt + 1)));
      }
    }
  }
  throw lastErr;
}

/**
 * Loads `pig.glb` + `semi.glb` in parallel and reports monotonic progress
 * across real boot stages (`20%` → `65%` → `90%`; caller emits `100%` on mount).
 */
export async function loadPriorityAssets(
  onProgress?: (pct: number) => void,
): Promise<PriorityAssets> {
  const totals = [198_000, 166_000];
  const loaded = [0, 0];
  let finished = 0;
  let lastPct = 20;

  const emit = (floorPct: number) => {
    const sumLoaded = loaded[0] + loaded[1];
    const sumTotal = Math.max(1, totals[0] + totals[1]);
    const ratio = Math.min(1, sumLoaded / sumTotal);
    const pct = Math.max(lastPct, floorPct, Math.round(20 + ratio * 70));
    lastPct = Math.min(92, pct);
    onProgress?.(lastPct);
  };

  onProgress?.(20);

  const [pig, semi] = await Promise.all([
    loadGltfWithRetry('./assets/models/pig.glb', 2, (l, t) => {
      loaded[0] = l;
      totals[0] = t;
      emit(20);
    }).then((gltf) => {
      loaded[0] = totals[0];
      finished += 1;
      emit(finished === 1 ? 65 : 90);
      return gltf;
    }),
    loadGltfWithRetry('./assets/models/semi.glb', 2, (l, t) => {
      loaded[1] = l;
      totals[1] = t;
      emit(20);
    }).then((gltf) => {
      loaded[1] = totals[1];
      finished += 1;
      emit(finished === 1 ? 65 : 90);
      return gltf;
    }),
  ]);

  return { pig, semi };
}

export async function loadBackgroundAssets(): Promise<BackgroundAssets> {
  const texLoader = new TextureLoader();
  const loadTex = (url: string, srgb: boolean, rx = 1, ry = 1) =>
    texLoader.loadAsync(url).then((t) => configureMap(t, srgb, rx, ry));

  const [
    sedan,
    suv,
    van,
    asphaltDiff,
    asphaltNor,
    asphaltRough,
    concreteDiff,
    concreteNor,
    concreteRough,
  ] = await Promise.all([
    loadGltfWithRetry('./assets/models/sedan.glb'),
    loadGltfWithRetry('./assets/models/suv.glb'),
    loadGltfWithRetry('./assets/models/van.glb'),
    loadTex('./assets/pbr/asphalt_diff.webp', true, 1, 1),
    loadTex('./assets/pbr/asphalt_nor.webp', false, 1, 1),
    loadTex('./assets/pbr/asphalt_rough.webp', false, 1, 1),
    loadTex('./assets/pbr/concrete_diff.webp', true, 6, 1),
    loadTex('./assets/pbr/concrete_nor.webp', false, 6, 1),
    loadTex('./assets/pbr/concrete_rough.webp', false, 6, 1),
  ]);

  return {
    sedan,
    suv,
    van,
    asphalt: { diff: asphaltDiff, nor: asphaltNor, rough: asphaltRough },
    concrete: { diff: concreteDiff, nor: concreteNor, rough: concreteRough },
  };
}
