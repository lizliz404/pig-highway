/**
 * Thin CC0 Asset Loader (`src/assets/loaders.ts`).
 * Reuses Three.js built-in GLTFLoader + MeshoptDecoder + KTX2Loader + RGBELoader + TextureLoader.
 * Zero custom decoders, zero CDN calls — loads directly from `./assets/` & `./basis/`.
 */
import {
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  SRGBColorSpace,
  TextureLoader,
  type DataTexture,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

export interface RoadPbrMaps {
  diff: Texture;
  nor: Texture;
  rough: Texture;
}

export interface HighwayAssets {
  pig: GLTF;
  sedan: GLTF;
  suv: GLTF;
  van: GLTF;
  semi: GLTF;
  pickup: GLTF;
  cone: GLTF;
  asphalt: RoadPbrMaps;
  concrete: RoadPbrMaps;
  twilightHdri: DataTexture;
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

export async function loadHighwayAssets(renderer: WebGLRenderer): Promise<HighwayAssets> {
  const ktx2 = new KTX2Loader()
    .setTranscoderPath('./basis/')
    .detectSupport(renderer);

  const gltfLoader = new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .setKTX2Loader(ktx2);

  const texLoader = new TextureLoader();
  const rgbeLoader = new RGBELoader();

  const loadTex = (url: string, srgb: boolean, rx = 1, ry = 1) =>
    texLoader.loadAsync(url).then((t) => configureMap(t, srgb, rx, ry));

  const [
    pig,
    sedan,
    suv,
    van,
    semi,
    pickup,
    cone,
    asphaltDiff,
    asphaltNor,
    asphaltRough,
    concreteDiff,
    concreteNor,
    concreteRough,
    twilightHdri,
  ] = await Promise.all([
    gltfLoader.loadAsync('./assets/models/pig.glb'),
    gltfLoader.loadAsync('./assets/models/sedan.glb'),
    gltfLoader.loadAsync('./assets/models/suv.glb'),
    gltfLoader.loadAsync('./assets/models/van.glb'),
    gltfLoader.loadAsync('./assets/models/semi.glb'),
    gltfLoader.loadAsync('./assets/models/pickup.glb'),
    gltfLoader.loadAsync('./assets/models/cone.glb'),
    loadTex('./assets/pbr/asphalt_diff.webp', true, 1, 1),
    loadTex('./assets/pbr/asphalt_nor.webp', false, 1, 1),
    loadTex('./assets/pbr/asphalt_rough.webp', false, 1, 1),
    loadTex('./assets/pbr/concrete_diff.webp', true, 6, 1),
    loadTex('./assets/pbr/concrete_nor.webp', false, 6, 1),
    loadTex('./assets/pbr/concrete_rough.webp', false, 6, 1),
    rgbeLoader.loadAsync('./assets/hdri/evening_road_01_puresky_1k.hdr'),
  ]);

  // Pre-dispose worker only after all GLTF BasisU textures are transcoded
  ktx2.dispose();

  return {
    pig,
    sedan,
    suv,
    van,
    semi,
    pickup,
    cone,
    asphalt: { diff: asphaltDiff, nor: asphaltNor, rough: asphaltRough },
    concrete: { diff: concreteDiff, nor: concreteNor, rough: concreteRough },
    twilightHdri,
  };
}
