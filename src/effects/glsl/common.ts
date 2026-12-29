// Shared GLSL building blocks used by every procedural effect.
// Written for GLSL ES 1.00 (WebGL2 via Three.js ShaderMaterial) — no dynamic uniform array indexing.

export const GLSL_COMMON = /* glsl */ `
#define TAU 6.28318530718
#define PI 3.14159265359

mat2 rot(float a) {
  float c = cos(a);
  float s = sin(a);
  return mat2(c, s, -s, c);
}

vec2 circ(float a, float r) {
  return vec2(cos(a), sin(a)) * r;
}

// --- Hash functions (Dave Hoskins, "Hash without Sine") -----------------------
float hash11(float p) {
  p = fract(p * 0.1031);
  p *= p + 33.33;
  p *= p + p;
  return fract(p);
}

float hash21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

// --- Gradient noise ----------------------------------------------------------
vec2 hashG(vec2 p) {
  vec2 h = hash22(p) * 2.0 - 1.0;
  return normalize(h + vec2(1e-4, 2e-4));
}

float gnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = dot(hashG(i), f);
  float b = dot(hashG(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0));
  float c = dot(hashG(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0));
  float d = dot(hashG(i + vec2(1.0, 1.0)), f - vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y) * 1.65;
}

float fbm(vec2 p, int oct) {
  float s = 0.0;
  float a = 0.5;
  float n = 0.0;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 8; i++) {
    if (i >= oct) break;
    s += a * gnoise(p);
    n += a;
    p = m * p + vec2(13.7, 7.1);
    a *= 0.5;
  }
  return s / max(n, 1e-4);
}

float ridged(vec2 p, int oct) {
  float s = 0.0;
  float a = 0.5;
  float n = 0.0;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 8; i++) {
    if (i >= oct) break;
    float v = 1.0 - abs(gnoise(p));
    s += a * v * v;
    n += a;
    p = m * p + vec2(7.3, 11.9);
    a *= 0.5;
  }
  return s / max(n, 1e-4);
}

// --- Palette -----------------------------------------------------------------
vec3 palAt(int i) {
  if (i <= 0) return gPalette[0];
  if (i == 1) return gPalette[1];
  if (i == 2) return gPalette[2];
  if (i == 3) return gPalette[3];
  return gPalette[4];
}

vec3 pal(float t) {
  float n = float(gPaletteCount - 1);
  t = clamp(t, 0.0, 1.0) * n;
  float fi = floor(t);
  int i = int(fi);
  float f = t - fi;
  vec3 a = palAt(i);
  vec3 b = palAt(min(i + 1, int(n + 0.5)));
  return mix(a, b, f);
}

float luma(vec3 c) {
  return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

// --- Pointer / interaction ---------------------------------------------------
vec2 toDesign(vec2 uv) {
  return (uv - 0.5) * vec2(gAspect, 1.0) * (2.0 / max(gAspect, 1.0));
}

// Expanding ripple emitted on canvas click. gPulse decays from 1 → 0.
float pulseRing(vec2 p, float speed, float width) {
  if (gPulse <= 0.001) return 0.0;
  float age = 1.0 - gPulse;
  float radius = age * 1.55 * speed;
  float d = length(p - gPulsePos);
  float ring = exp(-pow((d - radius) / width, 2.0));
  float fade = smoothstep(0.0, 0.07, age) * gPulse;
  return ring * fade;
}
`

export const FULLSCREEN_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`
