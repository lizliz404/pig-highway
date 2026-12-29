/**
 * Authentic *The Witness* (`witness-vfx-05-bang-2d-pink-flash.jpg`) 2D Impact-Frame Shift (`src/world/impactPass.ts`).
 * - Calm `REAL` mode: true zero-cost bypass.
 * - Calm `COMIC` mode: subtle `inkwell`-style RGB `Misregister` bleed + fine analog film grain.
 * - 100-160ms adrenaline impact frame: **grainy hot-magenta/pink flat 2D graphic flash**,
 *   stark white jagged diagonal slash burst, high-contrast emerald-green / crimson / dark-plum
 *   graphic silhouettes, and crisp RGB split — then snaps cleanly back to 3D!
 */
export const ImpactShiftShader = {
  uniforms: {
    tDiffuse: { value: null },
    uSplit: { value: 0.0 },
    uPosterize: { value: 0.0 },
    uEdgeInk: { value: 0.0 },
    uComicMode: { value: 0.0 },
    uTime: { value: 0.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uSplit;
    uniform float uPosterize;
    uniform float uEdgeInk;
    uniform float uComicMode;
    uniform float uTime;
    varying vec2 vUv;

    float h21(vec2 p) {
      p = fract(p * vec2(127.1, 311.7));
      p += dot(p, p + 34.23);
      return fract(p.x * p.y);
    }

    // Razor-sharp angular white jagged slash echoing witness-vfx-05 (tight upper burst, NOT a flower!)
    float jaggedSlash(vec2 uv) {
      vec2 p = uv - vec2(0.5, 0.77);
      // Angular triangular spikes using hard modulo fold instead of smooth sin petals!
      float ang = atan(p.y * 1.35, p.x * 0.72);
      float tri1 = abs(fract(ang * 1.59155 + 0.18) * 2.0 - 1.0); // 10-point sharp sawtooth
      float tri2 = abs(fract(ang * 0.79577 - 0.12) * 2.0 - 1.0);
      float maxR = 0.08 + tri1 * 0.19 + tri2 * 0.12;
      float r = length(p * vec2(0.75, 1.45));
      float shard = 1.0 - smoothstep(maxR - 0.004, maxR + 0.002, r);
      // Razor diagonal ribbon slash cutting right behind the ALL-CAPS word!
      float diag = abs((uv.y - 0.76) - (uv.x - 0.50) * 0.14);
      float ribbon = (1.0 - smoothstep(0.055, 0.060, diag)) * smoothstep(0.46, 0.24, abs(uv.x - 0.50));
      return clamp(max(shard * 0.92, ribbon * 0.85), 0.0, 1.0);
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float r2 = dot(centered, centered);

      // Calm REAL fast-path (zero overhead when idle!)
      float activeSplit = uSplit + uComicMode * 0.0012;
      if (activeSplit < 0.0002 && uPosterize < 0.005 && uEdgeInk < 0.005 && uComicMode < 0.5) {
        gl_FragColor = texture2D(tDiffuse, vUv);
        return;
      }

      // Silkscreen RGB Misregister bleed
      vec2 dir = centered * (0.45 + uComicMode * 0.75) + vec2(0.55, 0.0);
      vec2 off = dir * activeSplit;
      float cr = texture2D(tDiffuse, clamp(vUv + off, vec2(0.001), vec2(0.999))).r;
      vec4 base = texture2D(tDiffuse, vUv);
      float cb = texture2D(tDiffuse, clamp(vUv - off, vec2(0.001), vec2(0.999))).b;
      vec3 col = vec3(cr, base.g, cb);

      // Subtle analog film/paper grain in calm COMIC mode
      if (uComicMode > 0.5 && uPosterize <= 0.005) {
        float fineGrain = (h21(gl_FragCoord.xy + floor(uTime * 12.0) * 19.3) - 0.5) * 0.032;
        col += fineGrain;
      }

      // TRUE *The Witness* grainy hot-pink 2D flat-color impact flash (witness-vfx-05-bang-2d-pink-flash.jpg)!
      if (uPosterize > 0.005 && uComicMode > 0.5) {
        float lum = dot(col, vec3(0.299, 0.587, 0.114));
        // Heavy film print grain baked directly across flat color planes!
        float g1 = h21(floor(gl_FragCoord.xy) + floor(uTime * 24.0) * 43.7);
        float g2 = h21(floor(gl_FragCoord.xy * 0.5) + floor(uTime * 18.0) * 17.1);
        float heavyGrain = ((g1 * 0.65 + g2 * 0.35) - 0.5) * 0.22;

        vec3 hotPink   = vec3(0.96, 0.12, 0.54); // iconic witness-vfx-05 background pink!
        vec3 deepPlum  = vec3(0.14, 0.04, 0.14); // dark graphic ink silhouette
        vec3 acidGreen = vec3(0.16, 0.64, 0.22); // witness-vfx-05 green accent silhouette
        vec3 crimson   = vec3(0.84, 0.09, 0.20); // crimson edge silhouette
        vec3 starkWht  = vec3(0.99, 0.99, 0.95);

        // Flat posterized graphic silhouette separation — vibrant hot-pink dominant!
        float edge = abs(dFdx(lum)) + abs(dFdy(lum));
        vec3 graphic;
        if (lum < 0.12) {
          graphic = deepPlum;
        } else if (lum < 0.24) {
          graphic = edge > 0.045 ? crimson : mix(acidGreen, deepPlum, 0.28);
        } else if (lum < 0.68) {
          graphic = hotPink;
        } else {
          graphic = mix(hotPink * 1.14, starkWht, smoothstep(0.76, 0.94, lum));
        }

        // Stark white jagged diagonal flash bursting behind the impact word!
        float slash = jaggedSlash(vUv);
        graphic = mix(graphic, starkWht, slash * 0.88);
        graphic += heavyGrain;

        col = mix(col, graphic, clamp(uPosterize * 0.88, 0.0, 0.88));
      }

      // Edge ink vignette kick
      if (uEdgeInk > 0.005) {
        float vig = smoothstep(0.20, 0.76, r2 * 2.4);
        vec3 vigCol = mix(vec3(0.02, 0.02, 0.04), vec3(0.12, 0.01, 0.10), uComicMode);
        col = mix(col, vigCol, vig * uEdgeInk * (0.24 + uComicMode * 0.28));
      }

      gl_FragColor = vec4(col, base.a);
    }
  `,
};
