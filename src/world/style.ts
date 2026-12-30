/**
 * Live Art-Style Switcher Registry (`src/world/style.ts`).
 * Single source of truth for Sizzle-style `REAL` (hyperreal PBR + HDRI + AgX) ↔ `COMIC` (Spider-Verse cel + Ben-Day + ink outlines).
 *
 * Zero-leak guarantee:
 * - Every mesh caches BOTH its original PBR material(s) and its compiled Toon `ShaderMaterial` + optional ink outline mesh.
 * - Toggling `setActiveStyle()` swaps pointers & toggles `.visible` in O(N) with zero geometry/shader recreation!
 * - Newly created pooled vehicles automatically initialize in the currently active style.
 */
import {
  Color,
  DoubleSide,
  type Material,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  ShaderMaterial,
  Sprite,
} from 'three';
import { addInkOutline, createToonMaterial } from './toonShader';
import { getPigFeedHost } from '../hostBridge';

export type ArtStyle = 'real' | 'comic';

export const STYLE_STORAGE_KEY = 'pig-highway-style';

export function loadArtStyle(): ArtStyle {
  try {
    const store = getPigFeedHost()?.storage ?? window.localStorage;
    const saved = store.getItem(STYLE_STORAGE_KEY);
    return saved === 'real' ? 'real' : 'comic';
  } catch {
    return 'comic';
  }
}

export function saveArtStyle(style: ArtStyle): void {
  try {
    const store = getPigFeedHost()?.storage ?? window.localStorage;
    store.setItem(STYLE_STORAGE_KEY, style);
  } catch {
    // ignore storage quota / privacy mode errors
  }
}

export interface StyleEntryOptions {
  outline?: boolean;
  outlineThickness?: number;
  outlineMaxThickness?: number;
  outlineFadeDist?: number;
  unlit?: boolean;
  rimBoost?: number;
  specIntensity?: number;
  specSize?: number;
  shadowOffset?: number;
  halftoneBoost?: number;
  emissiveBoost?: number;
  /** Optional explicit comic color override for mood tinting (e.g., bright hills in anime sunny). */
  comicColorHex?: number;
}

interface StyleMeshRecord {
  mesh: Mesh;
  realMat: Material | Material[];
  comicMat: Material | Material[];
  outline: Mesh | null;
  comicColorOverride?: number;
}

let currentStyle: ArtStyle = 'comic';
const records: StyleMeshRecord[] = [];
const outlineSet = new WeakSet<Object3D>();
const registeredSet = new WeakSet<Mesh>();
const matCache = new WeakMap<Material, Map<string, ShaderMaterial>>();

export function getActiveStyle(): ArtStyle {
  return currentStyle;
}

function buildToonForMaterial(raw: Material, opts: StyleEntryOptions): ShaderMaterial {
  const key = `${opts.unlit ? 1 : 0}|${opts.rimBoost ?? 1}|${opts.specIntensity ?? 0.18}|${opts.specSize ?? 0.9}|${opts.shadowOffset ?? 0}|${opts.halftoneBoost ?? 1}|${opts.emissiveBoost ?? 1}|${opts.comicColorHex ?? -1}`;
  let byKey = matCache.get(raw);
  if (!byKey) {
    byKey = new Map();
    matCache.set(raw, byKey);
  }
  const cached = byKey.get(key);
  if (cached) return cached;

  const std = raw as MeshStandardMaterial & MeshPhysicalMaterial & MeshBasicMaterial;
  const mn = (std.name || '').toLowerCase();

  let baseColor = std.color ? std.color.clone() : new Color(0xffffff);
  if (opts.comicColorHex !== undefined) {
    baseColor = new Color(opts.comicColorHex);
  }

  // Boost vehicle glass / headlights / red taillights so comic vehicles pop crisply!
  let emissive = std.emissive ? std.emissive.clone() : new Color(0x000000);
  let emissiveIntensity = (std.emissiveIntensity ?? 0) * (opts.emissiveBoost ?? 1);
  let unlit = opts.unlit ?? false;
  let halftoneBoost = opts.halftoneBoost ?? 1.0;
  let specIntensity = opts.specIntensity ?? 0.18;
  let specSize = opts.specSize ?? 0.90;

  if (mn.includes('light_front') || mn === 'lamp') {
    emissive = new Color(0xffe97a);
    emissiveIntensity = Math.max(emissiveIntensity, 1.35);
    unlit = true;
  } else if (mn.includes('lamp_red') || mn.includes('light_rear') || mn === 'red') {
    emissive = new Color(0xff2f4a);
    emissiveIntensity = Math.max(emissiveIntensity, 1.25);
    unlit = true;
  } else if (mn.includes('amber') || mn.includes('beacon')) {
    emissive = new Color(0xffaa20);
    emissiveIntensity = Math.max(emissiveIntensity, 1.15);
    unlit = true;
  } else if (mn.includes('glass') && !mn.includes('mirror')) {
    baseColor = new Color(0x1f365c);
    specIntensity = 0.26;
    specSize = 0.84;
    halftoneBoost = 0.4;
  } else if (mn.includes('tire') || mn.includes('rubber')) {
    baseColor = new Color(0x1c1c28);
    specIntensity = 0.06;
  } else if (mn.includes('paint')) {
    // Slightly punch saturation for Spider-Verse vehicle paint!
    const hsl = { h: 0, s: 0, l: 0 };
    baseColor.getHSL(hsl);
    baseColor.setHSL(hsl.h, Math.min(1, hsl.s * 1.32 + 0.08), Math.min(0.76, hsl.l * 1.22 + 0.05));
    specIntensity = 0.24;
    specSize = 0.88;
  } else if (std.emissiveMap) {
    // Signage / billboards / clearance banner stay crisp and legible!
    emissiveIntensity = Math.min(Math.max(emissiveIntensity, 0.35), 0.72);
    unlit = true;
    halftoneBoost = 0.0;
  }

  // Clamp dark emissive tint on non-unlit materials so it doesn't muddy shadows
  if (!unlit && !std.emissiveMap && emissiveIntensity > 0 && emissive.r + emissive.g + emissive.b > 0.2) {
    emissiveIntensity = Math.min(emissiveIntensity, 0.55);
  }

  const toon = createToonMaterial({
    color: baseColor,
    map: std.map ?? null,
    emissive,
    emissiveIntensity,
    emissiveMap: std.emissiveMap ?? null,
    rimBoost: opts.rimBoost ?? 1.0,
    specIntensity,
    specSize,
    shadowOffset: opts.shadowOffset ?? 0.0,
    halftoneBoost,
    unlit,
    fog: std.fog ?? true,
    transparent: std.transparent ?? false,
    opacity: std.opacity ?? 1.0,
    doubleSide: std.side === DoubleSide,
    depthWrite: std.depthWrite ?? !(std.transparent ?? false),
  });
  byKey.set(key, toon);
  return toon;
}

/** Register a single Mesh with both its PBR and Toon material + optional black ink outline. */
export function registerStyleMesh(mesh: Mesh, opts: StyleEntryOptions = {}): ShaderMaterial | null {
  if (registeredSet.has(mesh) || outlineSet.has(mesh)) return null;
  if ((mesh as unknown as Sprite).isSprite) return null;
  registeredSet.add(mesh);

  const realMat = mesh.material;
  const isTransparent = Array.isArray(realMat)
    ? realMat.some((m) => m.transparent)
    : realMat.transparent;

  const comicMat = Array.isArray(realMat)
    ? realMat.map((m) => buildToonForMaterial(m, opts))
    : buildToonForMaterial(realMat, opts);

  let outline: Mesh | null = null;
  const wantOutline = opts.outline ?? !isTransparent;
  if (wantOutline) {
    outline = addInkOutline(
      mesh,
      opts.outlineThickness ?? 0.026,
      opts.outlineMaxThickness ?? 0.08,
      opts.outlineFadeDist ?? 115,
    );
    outlineSet.add(outline);
    outline.visible = currentStyle === 'comic';
  }

  if (currentStyle === 'comic') {
    mesh.material = comicMat;
  }

  records.push({
    mesh,
    realMat,
    comicMat,
    outline,
    comicColorOverride: opts.comicColorHex,
  });

  return Array.isArray(comicMat) ? comicMat[0] : comicMat;
}

/** Register every non-sprite, non-outline Mesh inside an Object3D subtree (e.g. a loaded GLB). */
export function registerStyleSubtree(root: Object3D, opts: StyleEntryOptions = {}): void {
  const meshes: Mesh[] = [];
  root.traverse((obj) => {
    if ((obj as Mesh).isMesh && !outlineSet.has(obj) && !registeredSet.has(obj as Mesh)) {
      meshes.push(obj as Mesh);
    }
  });
  for (const m of meshes) {
    const mat = Array.isArray(m.material) ? m.material[0] : m.material;
    // Skip transparent contact shadows / glow quads automatically
    if (mat && mat.transparent && !mat.depthWrite) continue;
    const meshName = (m.name || '').toLowerCase();
    const matName = ((mat && mat.name) || '').toLowerCase();
    const skipOutline =
      meshName.includes('glass') || meshName.includes('window') || meshName.includes('mirror') ||
      meshName.includes('grille') || meshName.includes('lamp') || meshName.includes('light') ||
      matName.includes('glass') || matName.includes('mirror') || matName.includes('grille') ||
      matName.includes('lamp') || matName.includes('light') || matName.includes('interior');
    registerStyleMesh(m, skipOutline ? { ...opts, outline: false } : opts);
  }
}

/** Swap every registered mesh in the entire scene between `REAL` and `COMIC` in O(N). */
export function applyGlobalStyle(style: ArtStyle): void {
  currentStyle = style;
  const isComic = style === 'comic';
  for (let i = 0; i < records.length; i++) {
    const r = records[i];
    r.mesh.material = isComic ? r.comicMat : r.realMat;
    if (r.outline) {
      r.outline.visible = isComic;
    }
  }
}
