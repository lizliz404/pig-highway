# Third-Party Asset Notices

All external 3D models, PBR textures, and HDRIs bundled in `public/assets/` are released under **CC0 1.0 Universal (Public Domain)** — free for personal and commercial use with no attribution required (listed here for provenance and transparency).

## 3D Models (`public/assets/models/` — CC0 1.0)
Source: [tevy.dev](https://tevy.dev/) (meshopt + BasisU KTX2 glTF 2.0)

| File | Source Slug & Version | License |
| --- | --- | --- |
| `pig.glb` | `pig` v1 (`lod1.glb`, 5,500 tris, rigged + `idle`/`walk` anims) — `https://tevy.dev/models/pig/v1/lod1.glb` | CC0 1.0 |
| `sedan.glb` | `family-sedan` v1 (`lod2.glb`, 5,632 tris) — `https://tevy.dev/models/family-sedan/v1/lod2.glb` | CC0 1.0 |
| `suv.glb` | `suv` v1 (`lod1.glb`, 10,902 tris) — `https://tevy.dev/models/suv/v1/lod1.glb` | CC0 1.0 |
| `van.glb` | `delivery-van` v1 (`lod1.glb`, 12,034 tris) — `https://tevy.dev/models/delivery-van/v1/lod1.glb` | CC0 1.0 |
| `semi.glb` | `semi-truck` v1 (`lod2.glb`, 11,042 tris) — `https://tevy.dev/models/semi-truck/v1/lod2.glb` | CC0 1.0 |
| `pickup.glb` | `pickup-truck` v1 (`lod1.glb`, 11,702 tris) — `https://tevy.dev/models/pickup-truck/v1/lod1.glb` | CC0 1.0 |
| `cone.glb` | `traffic-cone` v1 (`lod1.glb`, 775 tris) — `https://tevy.dev/models/traffic-cone/v1/lod1.glb` | CC0 1.0 |

## PBR Textures (`public/assets/pbr/` — CC0 1.0)
Source: [Poly Haven](https://polyhaven.com/) (1K maps resized/compressed to WebP for web delivery)

| Files | Source Asset | License |
| --- | --- | --- |
| `asphalt_diff.webp`, `asphalt_nor.webp`, `asphalt_rough.webp` | `asphalt_02` — `https://polyhaven.com/a/asphalt_02` (768×768 WebP) | CC0 1.0 |
| `concrete_diff.webp`, `concrete_nor.webp`, `concrete_rough.webp` | `concrete_floor_worn_001` — `https://polyhaven.com/a/concrete_floor_worn_001` (512×512 WebP) | CC0 1.0 |

## HDRI Environment (`public/assets/hdri/` — CC0 1.0)
Source: [Poly Haven](https://polyhaven.com/)

| File | Source Asset | License |
| --- | --- | --- |
| `evening_road_01_puresky_1k.hdr` | `evening_road_01_puresky` (1K HDR) — `https://polyhaven.com/a/evening_road_01_puresky` | CC0 1.0 |

## Runtime Decoders (`public/basis/`)
Bundled directly from the installed `three` npm package (MIT / Apache-2.0 Basis Universal transcoder):
- `basis_transcoder.js` and `basis_transcoder.wasm` (`node_modules/three/examples/jsm/libs/basis/`)
