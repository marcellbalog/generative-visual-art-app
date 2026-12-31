// Renderer-level shaders: fullscreen helpers, backdrop, layer compositor and final grade.
// All shaders work in display-referred colour (no automatic colour-space conversion), which
// keeps colours predictable across preview, thumbnails and PNG export.

export const QUAD_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`

export const BG_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform vec3 gBg;
uniform float gAspect;
uniform float gZoom;

float hash21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  vec2 uvc = (vUv - 0.5) / max(gZoom, 0.2) + 0.5;
  vec2 p = (uvc - 0.5) * vec2(gAspect, 1.0) * (2.0 / max(gAspect, 1.0));
  float r = length(p);
  // Soft studio backdrop: a deep field with a gentle lift in the centre.
  vec3 col = gBg * (0.58 + 0.82 * exp(-r * r * 1.35));
  col += gBg * 0.5 + vec3(0.012, 0.013, 0.02);
  col *= 0.35 + 0.65 * exp(-r * r * 2.2);
  // Dither to avoid banding in the dark gradient.
  col += (hash21(gl_FragCoord.xy) - 0.5) / 255.0;
  gl_FragColor = vec4(max(col, 0.0), 1.0);
}
`

export const COMPOSITE_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tDst;
uniform sampler2D tSrc;
uniform float uOpacity;
uniform int uMode;
uniform float uPremult;

void main() {
  vec3 d = texture2D(tDst, vUv).rgb;
  vec4 s = texture2D(tSrc, vUv);
  float op = clamp(uOpacity, 0.0, 1.0);
  vec3 rgb;

  if (uPremult > 0.5) {
    // Emission layers: s.rgb is light, s.a is coverage.
    float a = clamp(s.a * op, 0.0, 1.0);
    if (uMode == 0) {
      rgb = d * (1.0 - a) + s.rgb * op;
    } else if (uMode == 1) {
      rgb = d + s.rgb * op;
    } else if (uMode == 2) {
      rgb = d + s.rgb * op * (1.0 - clamp(d, 0.0, 1.0));
    } else {
      vec3 tint = clamp(s.rgb / max(vec3(s.a), vec3(1e-3)), 0.0, 1.3);
      rgb = d * mix(vec3(1.0), tint, a);
    }
  } else {
    // Straight-colour layers (fields).
    vec3 src = max(s.rgb, 0.0);
    float a = clamp(s.a * op, 0.0, 1.0);
    if (uMode == 0) {
      rgb = mix(d, src, a);
    } else if (uMode == 1) {
      rgb = d + src * a;
    } else if (uMode == 2) {
      rgb = d + src * a * (1.0 - clamp(d, 0.0, 1.0));
    } else {
      rgb = mix(d, d * src, a);
    }
  }
  gl_FragColor = vec4(clamp(rgb, 0.0, 12.0), 1.0);
}
`

export const FIELD_FRAG_TEMPLATE = (
  paramUniforms: string,
  commonGlsl: string,
  effectGlsl: string,
): string => /* glsl */ `
precision highp float;
varying vec2 vUv;

uniform vec2 gResolution;
uniform float gPhase;
uniform float gSeed;
uniform float gAspect;
uniform vec2 gPointer;
uniform float gInteraction;
uniform float gPulse;
uniform vec2 gPulsePos;
uniform float gZoom;
uniform float gWarp;
uniform vec3 gPalette[5];
uniform int gPaletteCount;
uniform float gAudioBass;
uniform float gAudioMid;
uniform float gAudioHigh;
uniform float gAudioLevel;
uniform float gAudioBeat;
uniform float gAudioFlux;
${paramUniforms}

${commonGlsl}

${effectGlsl}

void main() {
  vec2 uv = vUv;
  vec2 uvc = (uv - 0.5) / max(gZoom, 0.2) + 0.5;
  float ang = gPhase * (2.0 * 3.14159265359);

  // Audio-reactive framing: bass pumps the zoom, highs add a tiny spectral shimmer.
  uvc = (uvc - 0.5) * (1.0 + gAudioBass * 0.05 + gAudioLevel * 0.016) + 0.5;

  // Global liquid warp (rendered artwork only - never the UI).
  vec2 wuv = uvc + gWarp * 0.04 * vec2(
    sin(uv.y * 9.0 + ang + gSeed * 0.01),
    cos(uv.x * 8.5 - ang + gSeed * 0.013)
  );
  wuv += vec2(
    sin(uv.y * 23.0 + ang * 2.0 + gSeed * 0.01),
    cos(uv.x * 19.0 - ang * 2.0 + gSeed * 0.013)
  ) * (gAudioHigh * 0.0028 + gAudioFlux * 0.0018);

  vec2 p = (wuv - 0.5) * vec2(gAspect, 1.0) * (2.0 / max(gAspect, 1.0));
  vec4 c = renderEffect(wuv, p);

  // Global audio envelope: loudness lifts exposure, beats add a soft flash,
  // highs add palette sparkle to already-lit areas (never lifts black).
  vec3 rgb = max(c.rgb, 0.0);
  rgb *= 1.0 + gAudioLevel * 0.24 + gAudioBeat * 0.18;
  float lit = smoothstep(0.05, 0.55, dot(rgb, vec3(0.2126, 0.7152, 0.0722)));
  rgb += pal(0.86) * gAudioHigh * 0.28 * lit;
  rgb += pal(0.9) * gAudioBeat * 0.07 * smoothstep(0.02, 0.4, lit);
  gl_FragColor = vec4(rgb, clamp(c.a, 0.0, 1.0));
}
`

export const FINAL_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tDiffuse;
uniform float uIntensity;
uniform float uContrast;
uniform float uSaturation;
uniform float uVignette;
uniform float uGrain;
uniform float uPhase;
uniform float uFrame;
uniform float uHueShift;
uniform float uLift;
uniform float uSatBoost;

float hash21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

// Rotate the colour around the grey axis (Rodrigues): a hue shift that keeps
// luminance and leaves greys untouched. Exact identity at whole turns.
vec3 hueRotate(vec3 col, float turns) {
  float a = turns * 6.28318530718;
  float c = cos(a);
  float s = sin(a);
  vec3 axis = vec3(0.57735027);
  return col * c + cross(axis, col) * s + axis * dot(axis, col) * (1.0 - c);
}

void main() {
  vec3 col = texture2D(tDiffuse, vUv).rgb;
  col = max(col * uIntensity, vec3(0.0));

  // Music reactivity: exposure lift chosen by the active reaction style.
  col *= uLift;

  // Soft highlight shoulder keeps additive layers and bloom from clipping harshly.
  vec3 over = max(col - 0.82, vec3(0.0));
  col = min(col, vec3(0.82)) + 0.18 * (1.0 - exp(-over / 0.18));

  // Contrast around a filmic pivot.
  col = (col - 0.36) * uContrast + 0.36;

  // Colour cycle: slow hue drift across the whole frame.
  col = hueRotate(col, uHueShift);

  // Saturation (music highs can add a touch of extra colour shimmer).
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(l), col, uSaturation + uSatBoost);

  // Vignette.
  vec2 q = (vUv - 0.5) * vec2(1.0, 0.94);
  float v = smoothstep(0.24, 0.82, length(q) * 1.3);
  col *= 1.0 - uVignette * v;

  // Film grain + sub-LSB dithering. Deterministic per frame when paused.
  vec2 gp = gl_FragCoord.xy + vec2(uPhase * 1913.0 + uFrame * 37.0, uPhase * 977.0 + uFrame * 13.0);
  float n = hash21(floor(gp)) - 0.5;
  col += n * (uGrain * 0.75 + 0.01);

  col = clamp(col, 0.0, 1.0);
  gl_FragColor = vec4(col, 1.0);
}
`
