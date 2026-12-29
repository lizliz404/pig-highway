/**
 * Lightweight *The Witness* 2D Impact-Frame Shift ShaderPass (`src/world/impactPass.ts`).
 * Sits between UnrealBloomPass and OutputPass in EffectComposer.
 * Zero allocations per frame; idle cost is a single branch-less texture fetch when uIntensity == 0!
 */
export const ImpactShiftShader = {
  uniforms: {
    tDiffuse: { value: null },
    uSplit: { value: 0.0 },        // 0..0.025 UV chromatic RGB split
    uPosterize: { value: 0.0 },    // 0..1 brief 2D high-contrast posterization flash
    uEdgeInk: { value: 0.0 },      // 0..1 radial neo-brutalist edge vignette kick
    uComicMode: { value: 0.0 },    // 0 = REAL subtle lens kick, 1 = FULL The Witness mashup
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

    void main() {
      vec2 centered = vUv - 0.5;
      float r2 = dot(centered, centered);

      // Calm REAL fast-path (zero overhead when idle!)
      float activeSplit = uSplit + uComicMode * 0.0012;
      if (activeSplit < 0.0002 && uPosterize < 0.005 && uEdgeInk < 0.005 && uComicMode < 0.5) {
        gl_FragColor = texture2D(tDiffuse, vUv);
        return;
      }

      // Radial + horizontal silkscreen RGB Misregister bleed (subtle always-on in COMIC, loud on impacts!)
      vec2 dir = centered * (0.45 + uComicMode * 0.75) + vec2(0.55, 0.0);
      vec2 off = dir * activeSplit;
      float cr = texture2D(tDiffuse, clamp(vUv + off, vec2(0.001), vec2(0.999))).r;
      vec4 base = texture2D(tDiffuse, vUv);
      float cb = texture2D(tDiffuse, clamp(vUv - off, vec2(0.001), vec2(0.999))).b;
      vec3 col = vec3(cr, base.g, cb);

      // Subtle analog film/paper grain in COMIC mode (matches The Witness stills!)
      if (uComicMode > 0.5 && uPosterize <= 0.005) {
        float fineGrain = (h21(gl_FragCoord.xy + floor(uTime * 12.0) * 19.3) - 0.5) * 0.032;
        col += fineGrain;
      }

      // Brief 140-200ms *The Witness* 2D high-contrast impact-frame posterization!
      if (uPosterize > 0.005 && uComicMode > 0.5) {
        float lum = dot(col, vec3(0.299, 0.587, 0.114));
        // Graphic 3-step silkscreen value snap with electric magenta / acid yellow / cyan duotone flash
        vec3 darkInk = vec3(0.035, 0.015, 0.09);
        vec3 midNeo = mix(vec3(0.98, 0.06, 0.44), vec3(0.04, 0.85, 0.96), step(0.5, fract(uTime * 11.0)));
        vec3 hiAcid = vec3(0.95, 1.0, 0.12);
        vec3 post = lum < 0.18 ? darkInk : lum < 0.52 ? mix(col * 1.15, midNeo, 0.55) : mix(col, hiAcid, 0.45);
        // Subtle painted paper grain during impact frame
        float grain = (h21(floor(gl_FragCoord.xy * 0.5) + uTime * 37.0) - 0.5) * 0.08;
        col = mix(col, post + grain, clamp(uPosterize * 0.82, 0.0, 0.82));
      }

      // Punchy edge vignette ink pulse
      if (uEdgeInk > 0.005) {
        float vig = smoothstep(0.18, 0.72, r2 * 2.4);
        vec3 vigCol = mix(vec3(0.02, 0.02, 0.04), vec3(0.08, 0.01, 0.12), uComicMode);
        col = mix(col, vigCol, vig * uEdgeInk * (0.28 + uComicMode * 0.34));
      }

      gl_FragColor = vec4(col, base.a);
    }
  `,
};
