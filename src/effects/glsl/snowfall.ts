// Snowfall — a true 3D GPU snowstorm over a polar night.
//
// Thousands of world-space snowflakes fall through a wide volume and stream
// toward the camera while wind gusts curl them sideways and tumbling flakes
// drift past. Each flake is projected through a gently gliding camera in
// perspective: far flakes are tiny soft dots, mid-distance flakes resolve into
// six-armed snow crystals that rotate as they tumble, and the few flakes that
// drift right up to the lens dissolve into soft, rimless out-of-focus puffs.
// The fullscreen backdrop mirrors the
// camera drift/roll and paints an aurora sky, a haloed moon, layered snowy
// mountain ridges and a pine forest with warm distant cabin lights. Every term
// is analytic and periodic, so scrubbing, snapshots and exports are
// deterministic and the 14-second loop closes without a seam.
export const SNOW_VERT = /* glsl */ `
const float TAU = 6.28318530718;
const float PI = 3.14159265359;
const float FOCAL = 1.22;

attribute vec4 aSeed;

uniform float gPhase;
uniform float gAspect;
uniform float gZoom;
uniform vec2 gResolution;
uniform vec2 gPointerDesign;
uniform float gInteraction;
uniform float gPulse;
uniform float gSeed;
uniform float gAudioBass;
uniform float gAudioMid;
uniform float gAudioHigh;
uniform float gAudioLevel;
uniform float gAudioBeat;
uniform float gAudioFlux;
uniform float u_wind;
uniform float u_glide;
uniform float u_drift;
uniform float u_size;
uniform float u_density;
uniform float u_glints;
uniform float u_haze;
uniform float u_trailSegments;

varying vec2 vUv;
varying float vTint;
varying float vBright;
varying float vFlicker;
varying float vFade;
varying float vRot;
varying float vSizePx;

vec3 rotX(vec3 p, float a) {
  float c = cos(a);
  float s = sin(a);
  return vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z);
}
vec3 rotY(vec3 p, float a) {
  float c = cos(a);
  float s = sin(a);
  return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z);
}
vec3 rotZ(vec3 p, float a) {
  float c = cos(a);
  float s = sin(a);
  return vec3(c * p.x - s * p.y, s * p.x + c * p.y, p.z);
}

// ---- Gliding camera rig (mirrored by the haze fragment shader) --------------
vec3 snowCamPos(float t) {
  float a = t * TAU;
  return vec3(0.95 * sin(a + 0.3), 0.42 * sin(a * 2.0 + 0.8), 0.85 * sin(a + 1.9)) * u_glide;
}
void snowCamAngles(float t, out float yaw, out float pitch, out float roll) {
  float a = t * TAU;
  yaw = (0.10 * sin(a + 0.4) + 0.05 * sin(a * 2.0 + 1.3)) * u_glide
      + gPointerDesign.x * 0.36 * gInteraction + 0.06 * gPulse * sin(a + 0.5);
  pitch = (0.065 * sin(a * 2.0 + 0.6) + 0.035 * sin(a * 3.0 + 2.0)) * u_glide
        - gPointerDesign.y * 0.28 * gInteraction;
  roll = (0.085 * sin(a + 1.0) + 0.04 * sin(a * 2.0 + 2.4)) * u_glide
       + gPointerDesign.x * 0.15 * gInteraction + 0.05 * gPulse * sin(a + 1.0);
}
vec3 worldToView(vec3 P, float t) {
  float yaw, pitch, roll;
  snowCamAngles(t, yaw, pitch, roll);
  vec3 q = P - snowCamPos(t);
  q = rotY(q, yaw);
  q = rotX(q, pitch);
  q = rotZ(q, roll);
  return q;
}
vec2 projectView(vec3 V) {
  float iz = 1.0 / max(-V.z, 0.05);
  float a = max(gAspect, 1.0);
  return vec2(V.x * FOCAL / a, V.y * FOCAL) * iz;
}

// ---- Analytic world-space snow ----------------------------------------------
vec3 snowPos(float t, vec4 s) {
  float a = t * TAU;
  float wind = max(floor(u_wind + 0.5), 1.0);
  float fx = fract(s.x * 7.31 + s.y * 3.17 + s.w * 1.41);
  float fy = fract(s.y * 4.73 + s.z * 2.11 + s.x * 0.83);
  float fz = fract(s.z * 6.19 + s.w * 3.37 + s.y * 0.57);
  float fs = fract(s.w * 3.31 + s.x * 1.9);

  // Whole integer falls and streams per loop keep every flake periodic.
  float u = fract(fy + t * wind);
  float y = 4.7 - u * 9.4;
  // Stream toward the camera from far to near, biased toward the foreground.
  float z = mix(1.4, -12.6, pow(fract(fz - t * wind), 1.45));
  float x = (fx - 0.5) * 18.0;

  // Wind gusts: layered periodic waves curl the fall sideways and up/down.
  float gust = u_drift * (0.45 + 0.26 * (wind - 1.0));
  float gx = 1.25 * sin(a + fy * TAU + s.x * 9.0)
           + 0.70 * sin(a * 2.0 + fz * TAU + s.z * 7.0)
           + 0.45 * sin(a * 3.0 + u * 6.0 + s.y * 11.0);
  x += gust * gx;
  y += gust * (0.50 * sin(a * 2.0 + fx * TAU + s.y * 5.0) + 0.25 * sin(a * 3.0 + fz * TAU + s.w * 9.0));
  // Flutter spiral of each individual flake.
  x += u_drift * 0.22 * sin(a * 2.0 + fs * TAU + u * 14.0);
  z += u_drift * 0.55 * sin(a * 2.0 + fx * TAU + s.z * 5.0);

  // Clicking puffs the snow outward through the volume.
  float puff = gPulse * sin((1.0 - gPulse) * PI);
  x += (fx - 0.5) * 2.4 * puff * (0.5 + u_drift);
  y += (fs - 0.5) * 1.2 * puff;
  return vec3(x, y, z);
}

void main() {
  vec4 s = aSeed;
  float a = gPhase * TAU;
  float rnd = fract(s.z * 7.13 + s.w * 3.7 + s.y * 1.9);
  float fs = fract(s.w * 3.31 + s.x * 1.9);
  vec3 P = snowPos(gPhase, s);
  vec3 V = worldToView(P, gPhase);
  float front = -V.z;

  // Tint: mostly ice-cyan into warm snow white, with a few glacier-teal jewels.
  float tealFlake = step(0.74, fract(s.y * 5.3 + s.w * 2.1));
  vTint = clamp(mix(0.55 + 0.4 * rnd, 0.25 + 0.22 * rnd, tealFlake), 0.0, 1.0);
  vBright = (0.72 + 0.5 * fract(s.x * 3.7 + s.z * 1.3)) * mix(1.0, 0.72, step(0.9, fract(s.y * 7.1 + s.w * 1.9)));
  // Whole integer tumble turns per loop (six-fold crystal stays periodic).
  float spinTurns = floor(fract(s.x * 4.7 + s.w * 2.3) * 3.0) - 1.0;
  vRot = rnd * TAU + a * spinTurns;
  vFlicker = max(0.25, 1.0 + u_glints * (0.24 + 0.42 * gAudioHigh) * sin(a * 3.0 + rnd * 50.0));

  vUv = uv;
  vSizePx = 1.0;
  vFade = 0.0;
  vec2 cPos = vec2(4.0, 4.0);

  // Depth fog + soft edge curtains so wrapping flakes never pop in view.
  float fade = smoothstep(0.22, 0.85, front) * (1.0 - smoothstep(7.8, 12.6, front));
  fade *= (1.0 - smoothstep(7.4, 9.0, abs(P.x)));
  fade *= smoothstep(-4.9, -3.6, P.y) * (1.0 - smoothstep(3.6, 4.9, P.y));

  if (front > 0.08 && fade > 0.002) {
    float iz = 1.0 / max(front, 0.05);
    vec2 ndc = projectView(V);
    float basePx = mix(15.0, 42.0, pow(fs, 2.0)) * u_size;
    // Flakes that drift close to the lens swell gently, capped so no huge orbs
    // ever dominate the frame.
    float nearBoost = 1.0 + 0.32 * smoothstep(2.2, 0.9, front);
    float sizePx = clamp(basePx * nearBoost * iz * (0.8 + 0.4 * rnd)
                       * (1.0 + 0.18 * gAudioHigh + 0.15 * gAudioBeat + 0.06 * gAudioLevel), 2.0, 64.0);
    cPos = ndc + position.xy * 2.0 * sizePx / gResolution;
    vSizePx = sizePx * gZoom;
    vFade = fade * smoothstep(0.08, 0.45, front);
  }
  // Framing zoom (base + breathing + music pulse): zooms flakes and their sizes together.
  gl_Position = vec4(cPos * gZoom, 0.0, 1.0);
}
`

export const SNOW_FRAG = /* glsl */ `
precision highp float;

uniform vec3 gPalette[5];
uniform int gPaletteCount;
uniform float gAudioLevel;
uniform float gAudioBeat;
uniform float gAudioHigh;
uniform float u_glints;

varying vec2 vUv;
varying float vTint;
varying float vBright;
varying float vFlicker;
varying float vFade;
varying float vRot;
varying float vSizePx;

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

// Six-armed crystal with a bright core, radial spokes, curved side twigs and a
// faint inner ring. Evaluated on the billboard UV (q in [-0.5, 0.5]).
float crystalShape(vec2 q) {
  float r = length(q) * 2.0;
  float ang = atan(q.y, q.x) + vRot;
  float arms = pow(abs(cos(ang * 3.0)), 16.0);
  float spoke = arms * smoothstep(1.0, 0.9, r) * smoothstep(0.02, 0.12, r);
  float twig = pow(abs(cos(ang * 3.0 - 1.15 * r + 0.4)), 22.0)
             * smoothstep(0.94, 0.8, r) * smoothstep(0.14, 0.26, r);
  float core = exp(-r * r * 15.0);
  float ring = exp(-pow((r - 0.46) / 0.04, 2.0)) * 0.5;
  return clamp(core * 1.15 + spoke * 0.95 + twig * 0.7 + ring * 0.55, 0.0, 1.4);
}

void main() {
  vec2 q = vUv - 0.5;
  float d = length(q) * 2.0;

  // Depth-of-field look driven by the on-screen flake size: tiny far flakes are
  // soft dots, mid-size flakes resolve into crystals, and large near flakes
  // dissolve into soft, rimless out-of-focus puffs (never hard-edged orbs).
  float crystalMix = smoothstep(6.0, 12.5, vSizePx) * (1.0 - smoothstep(26.0, 46.0, vSizePx));
  float crisp = 1.0 - smoothstep(24.0, 42.0, vSizePx);
  float softBlob = exp(-d * d * 5.2) * smoothstep(1.0, 0.15, d) * 0.85
                 + exp(-d * d * 2.4) * smoothstep(1.0, 0.0, d) * 0.26;
  float crystal = crystalShape(q) * crisp;
  float shape = mix(softBlob, crystal + softBlob * 0.35, crystalMix);

  vec3 c1 = pal(vTint);
  vec3 c2 = mix(pal(min(vTint + 0.25, 1.0)), vec3(1.0), 0.65);
  vec3 col = mix(c1, c2, clamp(softBlob * 1.3 + crystal * 0.6, 0.0, 1.0)) * shape;

  // Four-point sparkle on the brightest mid-size crystals only.
  float glint = (exp(-abs(q.x) * 130.0) * exp(-abs(q.y) * 18.0)
               + exp(-abs(q.y) * 130.0) * exp(-abs(q.x) * 18.0))
              * smoothstep(12.0, 24.0, vSizePx) * (1.0 - smoothstep(30.0, 46.0, vSizePx)) * 0.32 * u_glints;
  col += c2 * glint * (0.6 + 0.6 * gAudioHigh);

  col *= vBright * vFade * vFlicker;
  col *= 1.0 + gAudioLevel * 0.22 + gAudioBeat * 0.25 + gAudioHigh * 0.2;
  gl_FragColor = vec4(max(col, 0.0), clamp(shape * 0.9, 0.0, 1.0) * vFade);
}
`

export const SNOW_HAZE_FRAG = /* glsl */ `
precision highp float;

varying vec2 vUv;

uniform float gPhase;
uniform float gSeed;
uniform float gAspect;
uniform float gZoom;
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
uniform float u_wind;
uniform float u_glide;
uniform float u_drift;
uniform float u_size;
uniform float u_density;
uniform float u_glints;
uniform float u_haze;
uniform vec3 gPalette[5];
uniform int gPaletteCount;

#define TAU 6.28318530718
#define PI 3.14159265359

vec2 rot2(vec2 p, float a) {
  float c = cos(a);
  float s = sin(a);
  return vec2(c * p.x - s * p.y, s * p.x + c * p.y);
}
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
float fbm(vec2 p, int oct) {
  float s = 0.0;
  float a = 0.5;
  float n = 0.0;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 6; i++) {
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
  for (int i = 0; i < 6; i++) {
    if (i >= oct) break;
    float v = 1.0 - abs(gnoise(p));
    s += a * v * v;
    n += a;
    p = m * p + vec2(7.3, 11.9);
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

// ---- Gliding camera mirror (must match the vertex shader) -------------------
void snowCam(float t, out vec3 pos, out float yaw, out float pitch, out float roll) {
  float a = t * TAU;
  pos = vec3(0.95 * sin(a + 0.3), 0.42 * sin(a * 2.0 + 0.8), 0.85 * sin(a + 1.9)) * u_glide;
  yaw = (0.10 * sin(a + 0.4) + 0.05 * sin(a * 2.0 + 1.3)) * u_glide
      + gPointerDesign.x * 0.36 * gInteraction + 0.06 * gPulse * sin(a + 0.5);
  pitch = (0.065 * sin(a * 2.0 + 0.6) + 0.035 * sin(a * 3.0 + 2.0)) * u_glide
        - gPointerDesign.y * 0.28 * gInteraction;
  roll = (0.085 * sin(a + 1.0) + 0.04 * sin(a * 2.0 + 2.4)) * u_glide
       + gPointerDesign.x * 0.15 * gInteraction + 0.05 * gPulse * sin(a + 1.0);
}

// One procedural conifer in cell units: tp.x is offset from the centre line,
// tp.y runs 0 (base) to 1 (tip). The silhouette is a tapered spire with
// tiered branch skirts, a slight lean and a soft antialiased edge. rimMix
// reports snow-laden branch tops on the moonlit (left) side.
float conifer(vec2 tp, float w0, float lean, float tiers, float phase, float soft, out float rimMix) {
  float py = tp.y;
  float vis = step(py, 1.0);
  float pc = clamp(py, 0.0, 1.0);
  float spine = lean * pc * (0.4 + 0.6 * pc);
  float dx = tp.x - spine;
  // Sawtooth bough tiers: each tier flares out at its skirt and tapers upward.
  float tierF = fract(pc * tiers + phase * 1.7);
  float taper = pow(max(1.0 - pc, 0.0), 1.0);
  float skirt = 0.48 + 0.52 * (1.0 - tierF);
  float halfW = w0 * taper * skirt * (0.88 + 0.12 * sin(pc * 31.0 + phase * 23.0));
  float sdEdge = abs(dx) - halfW;
  float body = smoothstep(soft, -soft, sdEdge) * vis;
  float brim = smoothstep(-0.085, 0.0, sdEdge) * smoothstep(0.45, 0.92, 1.0 - tierF)
             * smoothstep(0.2, -0.7, dx / max(w0, 0.05));
  rimMix = clamp(brim * vis * step(0.0, py), 0.0, 1.0);
  return body;
}

void main() {
  float ang = gPhase * TAU;
  float sd = gSeed * 0.013 + 2.3;
  vec2 p = ((vUv - 0.5) / max(gZoom, 0.2)) * vec2(gAspect, 1.0) * (2.0 / max(gAspect, 1.0));
  vec3 cpos;
  float yawC, pitchC, rollC;
  snowCam(gPhase, cpos, yawC, pitchC, rollC);
  vec2 q = rot2(p, -rollC) + vec2(yawC, -pitchC) * 1.25;
  float waveX = q.x + cpos.x * 0.10;
  float auf = u_drift;

  // ---- Polar night sky --------------------------------------------------------
  vec3 col = mix(pal(0.17), pal(0.025), smoothstep(-0.35, 0.85, q.y));
  col += pal(0.26) * 0.26 * exp(-abs(q.y + 0.24) * 4.2);
  col += pal(0.42) * 0.10 * exp(-abs(q.y + 0.30) * 11.0);

  // Stars above the horizon.
  vec2 sq = vec2(q.x + cpos.x * 0.10, q.y + cpos.y * 0.08) * 27.0 + vec2(sd * 3.1, sd * 1.7);
  vec2 sc = floor(sq);
  vec2 sf = fract(sq) - 0.5;
  float sh = hash21(sc + 4.3);
  vec2 so = (hash22(sc * 1.3 + 2.1) - 0.5) * 0.66;
  float star = smoothstep(0.085, 0.0, length(sf - so)) * step(0.82, sh);
  float stw = 0.55 + 0.45 * sin(ang * 2.0 + sh * 70.0);
  col += mix(pal(0.8), vec3(1.0), 0.55) * star * stw * smoothstep(-0.34, -0.06, q.y)
       * (0.55 + 0.5 * gAudioHigh) * u_haze * 0.75;

  // ---- Aurora curtains --------------------------------------------------------
  float y1 = 0.34 + 0.15 * sin(waveX * 2.5 + 0.55 * sin(ang + 0.4) + 0.7)
                  + 0.05 * sin(waveX * 6.2 + ang * 2.0 + sd);
  float d1 = q.y - y1;
  float env1 = exp(-max(d1, 0.0) * 4.6 + min(d1, 0.0) * 24.0);
  float edge1 = exp(-abs(d1) * 26.0);
  float rays1 = 0.55 + 0.45 * fbm(vec2(waveX * 6.5 + 0.45 * sin(ang * 2.0 + 0.6) + sd * 1.7, 1.7 + 0.3 * sin(ang + 0.2)), 3);
  float auMask = smoothstep(-0.02, 0.16, q.y) * (1.0 - smoothstep(0.78, 1.05, q.y));
  vec3 auCol = mix(pal(0.3), pal(0.52), smoothstep(0.0, 0.35, d1 + 0.16));
  auCol = mix(auCol, pal(0.66), smoothstep(0.16, 0.5, d1));
  col += auCol * (env1 * rays1 * (0.72 + 0.18 * (auf - 1.0)) + edge1 * 0.35) * auMask * u_haze
       * (0.85 + 0.18 * gAudioMid + 0.12 * gAudioBeat);

  float y2 = 0.60 + 0.10 * sin(waveX * 3.3 - 0.6 * sin(ang + 1.7) + 2.3) + 0.04 * sin(waveX * 7.0 - ang * 2.0 + sd);
  float d2 = q.y - y2;
  float env2 = exp(-max(d2, 0.0) * 6.0 + min(d2, 0.0) * 28.0);
  float rays2 = 0.5 + 0.5 * fbm(vec2(waveX * 8.0 + 0.4 * sin(ang * 2.0 + 2.1) + sd * 1.3, 5.1), 2);
  col += mix(pal(0.38), pal(0.58), smoothstep(0.0, 0.3, d2)) * env2 * rays2 * 0.52 * auMask * u_haze;

  // ---- Haloed moon ------------------------------------------------------------
  vec2 mv = q - vec2(-0.42, 0.50);
  float mr = length(mv);
  vec3 moonCol = mix(pal(0.86), vec3(1.0), 0.55);
  float disc = smoothstep(0.071, 0.062, mr);
  float shade = 0.72 + 0.28 * smoothstep(-0.06, 0.06, dot(mv, vec2(0.7, 0.5)));
  float craters = 0.86 + 0.14 * fbm(mv * 26.0 + 3.0, 3);
  col = mix(col, moonCol * shade * craters, disc * 0.95 * smoothstep(0.05, 0.2, u_haze));
  float halo = exp(-mr * 7.5) * 0.40 + exp(-mr * 24.0) * 0.35;
  col += moonCol * halo * u_haze * (0.8 + 0.12 * gAudioBass + 0.15 * gAudioBeat);

  // Thin drifting cloud bands.
  float cloud = fbm(vec2(waveX * 1.6 + 0.25 * sin(ang * 2.0 + 0.3) + sd, q.y * 4.2 + 0.2 * sin(ang + 1.2)), 4);
  float cloudMask = smoothstep(-0.02, 0.5, cloud) * smoothstep(-0.34, -0.1, q.y) * (1.0 - smoothstep(0.35, 0.9, q.y));
  col = mix(col, mix(pal(0.24), pal(0.4), cloud) * 0.9, cloudMask * 0.35 * u_haze);

  // ---- Snowy mountain ridges --------------------------------------------------
  float ridge1 = fbm(vec2(waveX * 1.15 + 2.2 + sd + cpos.x * 0.18, 7.3), 4) * 0.55
               + ridged(vec2(waveX * 2.3 + sd + cpos.x * 0.22, 2.8), 3) * 0.45;
  float h1 = -0.12 + 0.19 * ridge1;
  float m1 = smoothstep(h1 + 0.003, h1 - 0.004, q.y);
  vec3 mCol1 = mix(pal(0.075), pal(0.16), smoothstep(-0.32, -0.05, q.y));
  col = mix(col, mCol1, m1 * 0.94);
  col += mix(pal(0.55), vec3(1.0), 0.3) * exp(-abs(q.y - h1) * 110.0) * 0.22 * u_haze;

  float ridge2 = fbm(vec2(waveX * 1.8 - 1.4 + sd * 0.6 + cpos.x * 0.3, 4.1), 4) * 0.5
               + ridged(vec2(waveX * 3.1 + 0.9 + sd, 6.4), 3) * 0.5;
  float h2 = -0.25 + 0.14 * ridge2;
  float m2 = smoothstep(h2 + 0.004, h2 - 0.005, q.y);
  vec3 mCol2 = mix(pal(0.04), pal(0.085), smoothstep(-0.4, -0.14, q.y));
  col = mix(col, mCol2, m2 * 0.97);
  col += pal(0.5) * exp(-abs(q.y - h2) * 90.0) * 0.16 * u_haze;

  // Moonlit snow valley behind the treeline so the forest reads as a silhouette.
  float valley = smoothstep(-0.22, -0.42, q.y);
  col = mix(col, mix(pal(0.17), pal(0.36), 0.55) * 0.95, valley * 0.62 * u_haze);
  col += pal(0.42) * 0.16 * exp(-abs(q.y + 0.37) * 8.0) * u_haze * (0.9 + 0.15 * sin(ang + 1.0));

  // ---- Layered conifer forest + warm cabin lights -----------------------------
  vec3 valleyCol = mix(pal(0.17), pal(0.36), 0.55) * 0.95;

  // Far forest belt: a dense, hazy line of tiny spires fading into the valley.
  float farX = (q.x + cpos.x * 0.16 + sd * 0.61) / 0.055;
  float fc = floor(farX);
  float fu = fract(farX) - 0.5;
  float fh = hash21(vec2(fc, 2.7));
  float fbase = -0.34 - 0.014 * fract(fh * 3.7);
  float fheight = 0.06 + 0.09 * fract(fh * 6.13 + 0.2);
  float frim;
  float fbody = conifer(vec2(fu, (q.y - fbase) / fheight), 0.46, (fract(fh * 9.1) - 0.5) * 0.16, 3.0 + fract(fh * 3.1), fh, 0.06, frim);
  float fmask = fbody * step(0.10, fract(fh * 11.3));
  vec3 farCol = mix(pal(0.105), pal(0.22), 0.45);
  farCol = mix(farCol, valleyCol, 0.20);
  col = mix(col, farCol, fmask * 0.9 * u_haze);
  col += pal(0.46) * frim * fmask * 0.10 * u_haze;

  // Drifting haze between the far belt and the nearer grove.
  col = mix(col, valleyCol, 0.18 * smoothstep(-0.20, -0.42, q.y) * u_haze);

  // Continuous forest floor that roots the grove and hides the tree bases.
  float floorY = -0.472 + 0.020 * sin(q.x * 2.3 + 0.4 + cpos.x * 0.30)
               + 0.011 * sin(q.x * 5.1 + sd + cpos.x * 0.2)
               + 0.016 * fbm(vec2(q.x * 2.4 + sd, 3.7), 2);
  float floorMask = smoothstep(floorY + 0.010, floorY - 0.010, q.y);
  vec3 floorCol = mix(pal(0.024), pal(0.062), smoothstep(-0.72, -0.47, q.y));
  col = mix(col, floorCol, floorMask * 0.97 * u_haze);
  col += pal(0.42) * exp(-abs(q.y - floorY) * 70.0) * 0.10 * u_haze;

  // Mid-distance groves: fuller spruce silhouettes clustered in groves with
  // open gaps, cool moon sheen and snow-laden bough rims. Grove cover is
  // evaluated at each tree's own fixed world-space cell, never at the moving
  // camera or loop phase, so trees cannot pop in or out as the camera glides
  // or the wind blows (only their gentle tip sway below is time-dependent).
  // A baseline cover keeps sparse trees in the gaps instead of empty stretches.
  float midX = (q.x + cpos.x * 0.28 + sd * 0.37) / 0.125;
  float mc = floor(midX);
  float mu = fract(midX) - 0.5;
  float mh = hash21(vec2(mc, 5.3));
  float mworld = (mc + 0.5) * 0.125;
  float mwave = sin(mworld * 1.75 + sd * 2.1) + 0.55 * sin(mworld * 4.3 + sd * 0.7);
  float grove = smoothstep(-0.55, 0.25, mwave);
  float mcover = mix(0.34, 1.0, grove);
  float mpresent = step(1.0 - mcover, fract(mh * 12.7));
  float mbase = -0.445 - 0.032 * fract(mh * 4.7);
  float mheight = 0.18 + 0.21 * fract(mh * 7.31 + 0.17);
  float mpy = (q.y - mbase) / mheight;
  float mlean = (fract(mh * 9.7) - 0.5) * 0.18 + 0.03 * sin(ang + mh * 35.0) * clamp(mpy, 0.0, 1.0);
  float mrim;
  float mbody = conifer(vec2(mu, mpy), 0.5 + 0.06 * fract(mh * 5.9), mlean, 2.4 + 0.9 * fract(mh * 3.3), mh, 0.032, mrim);
  float mmask = mbody * mpresent;
  vec3 midCol = mix(pal(0.028), pal(0.07), smoothstep(-0.6, -0.1, q.y));
  midCol = mix(midCol, pal(0.14), 0.14);
  midCol = mix(midCol, pal(0.19), 0.08 + 0.14 * fract(mh * 7.7));
  col = mix(col, midCol, clamp(mmask, 0.0, 1.0) * 0.97);
  col += mix(pal(0.5), pal(0.8), 0.35) * mrim * mmask * 0.34 * u_haze * (0.85 + 0.15 * gAudioHigh);

  // Small warm cabin lights tucked along the tree line.
  float lpx = midX * 0.85 + 0.2;
  float lcell = floor(lpx);
  float lh = hash21(vec2(lcell, 3.1));
  float lon = step(0.64, lh);
  float lu = fract(lpx) - 0.5;
  vec2 lpos = vec2(lu * 0.15, q.y + 0.45 - 0.03 * fract(lh * 5.1));
  float ld = length(lpos);
  float coreL = exp(-ld * ld * 7000.0);
  float glowL = exp(-ld * 52.0);
  float twkL = 0.78 + 0.22 * sin(ang * 2.0 + lh * 40.0) + 0.25 * gAudioBeat;
  vec3 warm = mix(pal(0.98), vec3(1.0, 0.6, 0.26), 0.68);
  col += warm * lon * (coreL * 1.9 + glowL * 0.34) * twkL * u_haze;

  // Foreground snowbank with a soft moonlit crest.
  float driftY = -0.615 + 0.045 * sin(q.x * 2.1 + 0.8 + cpos.x * 0.35)
               + 0.022 * sin(q.x * 4.7 - 0.4 + cpos.x * 0.2)
               + 0.018 * fbm(vec2(q.x * 3.2 + sd, 1.2), 2);
  float drift = smoothstep(driftY + 0.02, driftY - 0.02, q.y);
  vec3 driftCol = mix(pal(0.02), pal(0.07), smoothstep(-0.95, -0.6, q.y));
  // Wind-sculpted snow sheen on the bank.
  float sculpt = fbm(vec2(q.x * 2.1 + cpos.x * 0.45 + sd, q.y * 5.2 + 1.3), 3);
  driftCol += pal(0.2) * (0.10 + 0.28 * smoothstep(-0.1, 0.4, sculpt)) * smoothstep(-0.94, -0.64, q.y);
  col = mix(col, driftCol, drift * 0.97);
  col += pal(0.42) * exp(-abs(q.y - driftY) * 55.0) * 0.18 * u_haze * (0.85 + 0.15 * sin(ang + 1.0));

  // Audio drive.
  col *= 1.0 + 0.16 * gAudioBass + 0.16 * gAudioBeat + 0.07 * gAudioLevel;

  // Pointer frost light + click pressure ring + beat shock ring in design space.
  vec2 pd = p - gPointerDesign;
  col += pal(0.62) * exp(-dot(pd, pd) * 6.0) * gInteraction * 0.16;
  if (gPulse > 0.001) {
    float age = 1.0 - gPulse;
    float rad = age * 1.55 * 1.25;
    float d = length(p - gPulsePos);
    float ring = exp(-pow((d - rad) / 0.06, 2.0)) * gPulse;
    float ring2 = exp(-pow((d - age * 1.55 * 0.94) / 0.2, 2.0)) * gPulse * 0.35;
    col += mix(pal(0.78), vec3(1.0), 0.45) * (ring * 0.7 + ring2 * 0.42);
  }
  float br = (1.0 - gAudioBeat) * 1.3;
  col += mix(pal(0.66), pal(0.92), 0.5) * gAudioBeat * exp(-pow((length(p) - br) * 6.5, 2.0)) * 0.16;

  col *= 1.0 - 0.3 * smoothstep(0.78, 1.78, length(p));
  gl_FragColor = vec4(max(col, 0.0), 1.0);
}
`
