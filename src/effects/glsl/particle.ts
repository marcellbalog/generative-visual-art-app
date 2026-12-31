// Particle Constellation shaders.
// Stateless, deterministic particle system: every trail vertex integrates a
// time-periodic flow field (differential swirl + periodic gradient noise +
// pointer attraction/repulsion + pulse rings) from phase 0 to its own time, so
// scrubbing, snapshots, thumbnails and exports are all reproducible.

export const PARTICLE_NOISE = /* glsl */ `
#ifndef TAU
#define TAU 6.28318530718
#endif
vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}
float hash21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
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
`

export const PARTICLE_VERT = /* glsl */ `
${PARTICLE_NOISE}

#ifndef FLOW_STEPS
#define FLOW_STEPS 16
#endif

attribute vec4 aSeed;
attribute float aK;
attribute float aHead;

uniform float gPhase;
uniform float gAspect;
uniform float gZoom;
uniform vec2 gResolution;
uniform vec2 gPointerDesign;
uniform float gInteraction;
uniform float gPulse;
uniform vec2 gPulsePos;
uniform float gAudioBass;
uniform float gAudioMid;
uniform float gAudioHigh;
uniform float gAudioLevel;
uniform float gAudioBeat;
uniform float gAudioFlux;

uniform float u_trail;
uniform float u_flow;
uniform float u_wobble;
uniform float u_attract;
uniform float u_size;
uniform float u_structure;
uniform float u_twinkle;
uniform float u_trailSegments;

varying vec2 vUv;
varying float vK;
varying float vHead;
varying float vSeedMix;
varying float vFade;
varying float vFlicker;

vec2 designToClip(vec2 p) {
  return p * max(gAspect, 1.0) / vec2(gAspect, 1.0);
}

vec2 basePosition(vec4 s) {
  float arm = floor(s.z * 3.0);
  float rad = pow(s.y, 0.62) * 0.8 + 0.04;
  float ang = arm * TAU / 3.0 + rad * 2.7 + (s.w - 0.5) * 0.85 * (0.35 + rad);
  vec2 spiral = vec2(cos(ang), sin(ang)) * rad;
  vec2 scatter = (vec2(s.x, fract(s.y * 7.31 + s.z * 3.17)) - 0.5) * vec2(1.85, 1.45);
  return mix(scatter, spiral, u_structure);
}

vec2 flowField(vec2 p, float phase, float seedPhase) {
  float ang = phase * TAU;
  float r2 = dot(p, p);
  // Differential rotation: inner orbits are faster.
  float omega = u_flow * TAU * (0.13 + 0.4 / (0.3 + r2 * 2.4));
  vec2 v = vec2(-p.y, p.x) * omega;
  // Periodic noise-driven curl wobble.
  vec2 n = vec2(
    gnoise(p * 2.1 + vec2(cos(ang), sin(ang)) * 0.85 + seedPhase * 0.37),
    gnoise(p * 2.1 + vec2(5.2, 8.1) + vec2(cos(ang + 2.0), sin(ang + 2.0)) * 0.85 + seedPhase * 0.21)
  );
  v += vec2(n.y, -n.x) * u_wobble * 1.15;
  // Audio: bass pushes the constellation outward, highs add sparkling turbulence.
  float rad2 = dot(p, p);
  v += normalize(p + vec2(1e-4)) * gAudioBass * (0.8 + 2.4 * rad2);
  v += vec2(n.y, -n.x) * gAudioHigh * 0.55;
  // Gentle radial breathing.
  v += normalize(p + vec2(1e-4)) * 0.16 * u_wobble * sin(ang + r2 * 2.5 + seedPhase);
  // Pointer attraction (+) / repulsion (-).
  vec2 dp = gPointerDesign - p;
  float d2 = dot(dp, dp);
  v += dp * gInteraction * u_attract * 8.0 * exp(-d2 * 4.5);
  // Expanding pulse ring pushes particles outward.
  vec2 pp = p - gPulsePos;
  float pr = length(pp);
  float age = 1.0 - gPulse;
  float ringRadius = age * 1.55;
  float ring = exp(-pow((pr - ringRadius) / 0.16, 2.0)) * gPulse;
  v += (pp / max(pr, 1e-4)) * ring * 10.0;
  // Clamp speed for stability.
  float sp = length(v);
  v *= min(1.0, 16.0 / max(sp, 1e-4));
  return v;
}

vec2 positionAt(float phase, vec4 s) {
  float ph = clamp(phase, 0.0, 1.0);
  vec2 p = basePosition(s);
  float dt = ph / float(FLOW_STEPS);
  float seedPhase = s.x * 9.0 + s.y * 4.0;
  for (int i = 0; i < FLOW_STEPS; i++) {
    p += flowField(p, float(i) * dt, seedPhase) * dt;
  }
  return p;
}

void main() {
  vec4 s = aSeed;
  float segs = max(u_trailSegments, 1.0);
  float span = u_trail * 0.26;
  float rnd = fract(s.x * 7.13 + s.z * 3.7 + s.w * 1.9);
  float fadeLoop = smoothstep(0.0, 0.035, gPhase) * (1.0 - smoothstep(0.965, 1.0, gPhase));
  vSeedMix = rnd;
  vFlicker = 1.0 + u_twinkle * 0.45 * sin(gPhase * TAU * 2.0 + rnd * 40.0);

  vec2 cPos;
  float alphaFade = 1.0;
  vUv = uv;
  vK = 0.0;
  vHead = 0.0;

  if (aHead > 0.5) {
    vec2 p = positionAt(gPhase, s);
    cPos = designToClip(p);
    float sizePx = u_size * (5.5 + 9.0 * s.y) * (0.75 + 0.5 * rnd) * (1.0 + 0.7 * gAudioBeat + 0.35 * gAudioHigh + 0.15 * gAudioBass);
    vHead = 1.0;
    cPos += position.xy * 2.0 * sizePx / gResolution;
  } else {
    float k0 = aK / segs;
    float k1 = (aK + 1.0) / segs;
    float phaseA = gPhase - k0 * span;
    float phaseB = gPhase - k1 * span;
    vec2 cA = designToClip(positionAt(phaseA, s));
    vec2 cB = designToClip(positionAt(phaseB, s));
    vec2 dPx = (cB - cA) * gResolution * 0.5;
    float lenPx = length(dPx);
    vec2 nPx = lenPx > 1e-4 ? vec2(-dPx.y, dPx.x) / lenPx : vec2(0.0, 1.0);
    float thick = u_size * (1.7 + 2.8 * s.w) * mix(1.0, 0.4, k0) * (0.6 + 0.6 * rnd) * (1.0 + 0.5 * gAudioLevel + 0.25 * gAudioHigh);
    vec2 nOff = nPx * position.y * 2.0 * thick / gResolution;
    cPos = mix(cA, cB, uv.x) + nOff;
    vK = k0;
    alphaFade = 1.0 - smoothstep(0.9, 1.0, k0);
    if (phaseA <= 0.0 || lenPx < 0.05) {
      cPos = vec2(4.0);
      alphaFade = 0.0;
    }
  }
  vFade = fadeLoop * alphaFade;
  // Framing zoom (base + breathing + music pulse): scales positions and sprite/trail sizes together.
  gl_Position = vec4(cPos * gZoom, 0.0, 1.0);
}
`

export const PARTICLE_FRAG = /* glsl */ `
precision highp float;

uniform vec3 gPalette[5];
uniform int gPaletteCount;
uniform float u_twinkle;
uniform float gAudioLevel;
uniform float gAudioBeat;
uniform float gAudioHigh;

varying vec2 vUv;
varying float vK;
varying float vHead;
varying float vSeedMix;
varying float vFade;
varying float vFlicker;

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
  vec3 a = palAt(i);
  vec3 b = palAt(min(i + 1, int(n + 0.5)));
  return mix(a, b, t - fi);
}

void main() {
  vec3 c1 = pal(0.42 + 0.44 * vSeedMix);
  vec3 c2 = mix(pal(0.9), vec3(1.0), 0.5);
  vec3 col;
  float coverage;
  if (vHead > 0.5) {
    vec2 q = vUv - 0.5;
    float d = length(q) * 2.0;
    float core = exp(-d * d * 16.0);
    float glow = exp(-d * d * 3.8) * smoothstep(1.0, 0.2, d);
    float flare = (exp(-abs(q.x) * 90.0) * exp(-abs(q.y) * 7.0) + exp(-abs(q.y) * 90.0) * exp(-abs(q.x) * 7.0)) * u_twinkle * 0.55;
    col = mix(c1, c2, 0.45) * core * 1.7 + c1 * glow * 0.36 + c2 * flare;
    coverage = clamp(core + glow * 0.4, 0.0, 1.0);
  } else {
    float side = abs(vUv.y - 0.5) * 2.0;
    float line = exp(-side * side * 5.5) * smoothstep(1.0, 0.3, side);
    float taper = pow(1.0 - vK, 1.55);
    col = mix(c1, c2, (1.0 - vK) * 0.35) * line * taper * 1.25;
    coverage = clamp(line * taper, 0.0, 1.0) * 0.55;
  }
  col *= vFade * vFlicker;
  col *= 1.0 + gAudioLevel * 0.4 + gAudioBeat * 0.55 + gAudioHigh * 0.35;
  float cov = coverage * vFade;
  gl_FragColor = vec4(col, cov);
}
`

export const HAZE_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;

uniform float gPhase;
uniform float gSeed;
uniform float gAspect;
uniform float gZoom;
uniform float u_haze;
uniform float u_structure;
uniform vec3 gPalette[5];
uniform int gPaletteCount;
uniform float gAudioBass;
uniform float gAudioLevel;

#define TAU 6.28318530718
vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}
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
float fbm4(vec2 p, int oct) {
  float s = 0.0;
  float a = 0.5;
  float n = 0.0;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 5; i++) {
    if (i >= oct) break;
    s += a * gnoise(p);
    n += a;
    p = m * p + vec2(13.7, 7.1);
    a *= 0.5;
  }
  return s / max(n, 1e-4);
}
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
  vec3 a = palAt(i);
  vec3 b = palAt(min(i + 1, int(n + 0.5)));
  return mix(a, b, t - fi);
}

void main() {
  float ang = gPhase * TAU;
  float sd = gSeed * 0.011 + 2.0;
  vec2 p = ((vUv - 0.5) / max(gZoom, 0.2)) * vec2(gAspect, 1.0) * (2.0 / max(gAspect, 1.0));
  vec2 q = p * 1.2 + vec2(sd);
  vec2 w = vec2(
    fbm4(q * 0.8 + vec2(cos(ang), sin(ang)) * 0.3, 4),
    fbm4(q * 0.8 + vec2(5.2, 2.1) + vec2(cos(ang + 2.0), sin(ang + 2.0)) * 0.3, 4)
  );
  float n1 = fbm4(q * 1.1 + w * 1.1, 4);
  float n2 = fbm4(q * 2.3 - w * 0.8 + vec2(7.0), 3);
  float r = length(p * vec2(0.85, 1.15));
  vec3 cA = pal(0.12 + 0.1 * n1);
  vec3 cB = pal(0.34 + 0.15 * n2);
  float fall = exp(-r * r * 1.4);
  vec3 col = cA * (0.22 + 0.78 * fall) * (0.3 + 0.7 * smoothstep(-0.35, 0.6, n1));
  col += cB * pow(smoothstep(0.05, 0.75, n1 * 0.6 + n2 * 0.5), 2.0) * fall * 0.55;
  col += pal(0.72) * exp(-r * r * 9.0) * 0.24;
  col *= u_haze * 0.8 * (0.65 + 0.35 * u_structure) * (1.0 + 0.35 * gAudioBass + 0.2 * gAudioLevel);
  float lum = clamp(dot(col, vec3(0.2126, 0.7152, 0.0722)) * 2.2, 0.0, 1.0);
  gl_FragColor = vec4(col, lum);
}
`
