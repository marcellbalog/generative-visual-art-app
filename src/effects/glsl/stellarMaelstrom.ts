// Stellar Maelstrom — a true 3D GPU particle flythrough with two camera flights.
//
// Flythrough (default): the camera glides along a closed 3D knot that laps the
// vortex axis 1–4 times per loop while weaving up and down, banking into every
// turn and rolling through whole barrel rolls. Three particle populations share
// the analytic world: river comets streaming along and around the flight tube
// (opposite-direction winds guarantee close flybys), five spiral dust arms
// orbiting the central vortex, and deep-space star dust far out in a halo. Each
// particle is projected through the moving camera in perspective with
// camera-relative trail ribbons and billboarded head flares; the nebula backdrop
// mirrors the flight rig and tracks the projected vortex core.
//
// Simple swirl: the original orbiting view of the vortex (a snake-like tunnel
// of braided dust arms and outer stars), kept as a calmer camera mode.
//
// Everything is analytic and time-periodic, so scrubbing, snapshots, thumbnails
// and exports are deterministic and every loop closes without a seam.
export const STELLAR_VERT = /* glsl */ `
const float TAU = 6.28318530718;
const float PI = 3.14159265359;
const float FOCAL_SIMPLE = 1.48;
const float FOCAL_FLY = 1.18;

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
uniform float gSeed;
uniform float gAudioBass;
uniform float gAudioMid;
uniform float gAudioHigh;
uniform float gAudioLevel;
uniform float gAudioBeat;
uniform float gAudioFlux;

uniform float u_trailSegments;
uniform float u_flight;
uniform float u_speed;
uniform float u_roll;
uniform float u_swirl;
uniform float u_spread;
uniform float u_trail;
uniform float u_size;
uniform float u_density;
uniform float u_haze;

varying vec2 vUv;
varying float vK;
varying float vHead;
varying float vSeedMix;
varying float vFade;
varying float vFlicker;
varying float vTint;
varying float vBright;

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

// ---- Simple swirl camera rig (mirrored by the haze fragment shader) ----------
float camYaw(float phase) {
  float ang = phase * TAU;
  return 0.24 * sin(ang + 0.4) + 0.11 * sin(ang * 2.0 + 1.3) + 0.07 * sin(ang * 3.0 + 0.8)
       + gPointerDesign.x * 0.42 * gInteraction + 0.08 * gPulse * sin(ang + 0.5);
}
float camPitch(float phase) {
  float ang = phase * TAU;
  return 0.17 * sin(ang * 2.0 + 0.6) + 0.08 * sin(ang * 3.0 + 2.0) - gPointerDesign.y * 0.32 * gInteraction;
}
float camRoll(float phase) {
  float ang = phase * TAU;
  return ang * floor(u_roll + 0.5) + 0.22 * sin(ang * 2.0 + 0.9) + 0.09 * sin(ang * 3.0 + 0.3)
       + gPointerDesign.x * 0.22 * gInteraction + 0.09 * gPulse * sin(ang + 1.0);
}
vec3 camPosAt(float phase) {
  float ang = phase * TAU;
  return vec3(0.5 * sin(ang + 0.8), 0.34 * sin(ang * 2.0 + 0.5), 0.62 * sin(ang * 2.0 + 1.3));
}

// ---- Flythrough camera rig (mirrored by the haze fragment shader) -----------
// A closed 3D knot around the vortex axis: 'laps' whole revolutions per loop
// (u_speed), a breathing radius and a three-cycle vertical wave.
vec3 flightPath(float t) {
  float a = t * TAU;
  float laps = max(floor(u_speed + 0.5), 1.0);
  float th = a * laps + 0.55 + 0.24 * sin(a + 0.6) + 0.09 * sin(a * 2.0 + 1.7);
  float R = 2.35 + 0.44 * cos(a * 2.0 + 0.5) + 0.14 * cos(a * 3.0 + 1.9);
  float z = 1.0 * sin(a * 3.0 + 0.3) + 0.28 * sin(a + 2.1);
  return vec3(R * cos(th), R * sin(th), z);
}
float flyRoll(float t) {
  float a = t * TAU;
  return a * floor(u_roll + 0.5) + 0.34 + 0.17 * sin(a * 3.0 + 0.8) + 0.10 * sin(a * 2.0 + 2.2)
       + gPointerDesign.x * 0.2 * gInteraction + 0.10 * gPulse * sin(a * 2.0 + 0.7);
}
void flyCamera(float t, out vec3 pos, out vec3 right, out vec3 up, out vec3 fwd) {
  float a = t * TAU;
  pos = flightPath(t);
  vec3 tangent = normalize(flightPath(t + 0.0016) - flightPath(t - 0.0016));
  vec3 inward = normalize(vec3(-pos.xy, 0.0));
  vec3 axis = vec3(0.0, 0.0, 1.0);
  // Look ahead along the flight path with a steady inward lean so the vortex
  // core stays in frame, tracking its height and weaving gently up and down.
  vec3 look = normalize(tangent + inward * (1.35 + 0.12 * sin(a * 2.0 + 0.4))
                      + axis * (0.10 * sin(a * 2.0 + 1.2) - 0.32 * pos.z));
  vec3 rightFlat = normalize(cross(look, axis));
  vec3 upFlat = cross(rightFlat, look);
  look = normalize(look + rightFlat * (gPointerDesign.x * 0.42 * gInteraction) + upFlat * (gPointerDesign.y * 0.34 * gInteraction));
  float roll = flyRoll(t);
  right = normalize(cross(look, axis));
  up = cross(right, look);
  vec3 rr = right * cos(roll) + up * sin(roll);
  vec3 uu = up * cos(roll) - right * sin(roll);
  right = rr;
  up = uu;
  fwd = look;
}

vec3 worldToView(vec3 P, float t) {
  vec3 res = vec3(0.0);
  if (u_flight > 0.5) {
    vec3 cpos, cr, cu, cf;
    flyCamera(t, cpos, cr, cu, cf);
    vec3 d = P - cpos;
    res = vec3(dot(d, cr), dot(d, cu), -dot(d, cf));
  } else {
    vec3 q = P - camPosAt(t);
    q = rotY(q, camYaw(t));
    q = rotX(q, camPitch(t));
    q = rotZ(q, camRoll(t));
    res = q;
  }
  return res;
}
vec2 projectView(vec3 V) {
  float iz = 1.0 / max(-V.z, 0.05);
  float a = max(gAspect, 1.0);
  float f = mix(FOCAL_SIMPLE, FOCAL_FLY, step(0.5, u_flight));
  return vec2(V.x * f / a, V.y * f) * iz;
}

// ---- Simple swirl: analytic tunnel swarm ------------------------------------
vec3 simplePos(float phase, vec4 s) {
  float ang = phase * TAU;
  float travel = max(floor(u_speed + 0.5), 1.0);
  // Whole depth cycles per loop: when phase advances by 1 the wrap repeats exactly.
  float u = fract(s.w * 0.91 + s.z * 0.37 + s.x * 0.13 + 1.0 - phase * travel);
  float depth = mix(0.32, 14.5, u);
  float kind = fract(s.x * 5.17 + s.z * 2.31 + s.y * 0.73);
  float dust = step(0.7, kind);
  float ry = pow(s.y, 0.82);
  float r0 = mix(0.24 + 2.35 * ry, 2.3 + 5.0 * fract(s.y * 3.13 + s.w * 1.7), dust) * u_spread;
  // Click pressure wave pushes the swarm outward through the tunnel.
  r0 *= 1.0 + 0.14 * gPulse * sin((1.0 - gPulse) * PI);
  float arms = 5.0;
  float arm = floor(s.x * arms);
  float theta0 = mix((arm + 0.5) / arms * TAU + (s.y - 0.5) * 0.55 + 1.05 * log(r0 + 0.35),
                     s.x * TAU + 0.7 * log(r0 + 0.35), dust);
  // Integer turns per loop keep every particle periodic; inner stream orbits faster.
  float turns = mix(r0 < 0.95 * u_spread ? 5.0 : 4.0, (fract(s.x * 8.3) > 0.5 ? 2.0 : -2.0), dust);
  float twistK = (0.55 + 0.22 * sin(ang + s.z * TAU)) * u_swirl;
  float theta = theta0 + ang * turns + depth * twistK
              + 0.18 * sin(ang * 2.0 + depth * 0.65 + s.x * 19.0)
              + 0.09 * gAudioMid * sin(ang * 2.0 + depth + s.z * 12.0);
  float r = r0 * (1.0 + 0.17 * sin(ang * 2.0 + depth * 0.6 + s.x * 13.0)
                + 0.11 * gAudioBass + 0.08 * gAudioBeat + 0.1 * gPulse);
  // The vortex axis itself snakes through space and breathes with the bass.
  float ax = (0.42 + 0.12 * gAudioBass) * sin(depth * 0.42 + ang + 0.9 * s.y + 0.4);
  float ay = 0.32 * cos(depth * 0.36 - ang * 2.0 + 0.7 + s.z * 3.0);
  return vec3(ax + cos(theta) * r, ay + sin(theta) * r, -depth);
}

// ---- Flythrough: river comets, spiral arms and deep dust in world space ----
vec3 flightPos(float phase, vec4 s) {
  float a = phase * TAU;
  float kind = fract(s.x * 5.17 + s.z * 2.31 + s.y * 0.73);
  float r1 = fract(s.x * 7.31 + s.y * 3.17 + s.w * 1.41);
  float r2 = fract(s.y * 4.73 + s.z * 2.11 + s.x * 0.83);
  float r3 = fract(s.z * 6.19 + s.w * 3.37 + s.y * 0.57);
  vec3 res = vec3(0.0);

  if (kind < 0.56) {
    // River comets riding the flight tube. Particles slide along the knot by
    // wind = -2, -1 or 0 relative to the camera's +1, so they sweep past the
    // camera 1, 2 or 3 times per loop, orbiting the tube at +-1/+-2 turns.
    float wind = floor(r1 * 3.0) - 2.0;
    float along = fract(s.w * 0.91 + s.z * 0.37 + s.x * 0.13 + wind * phase);
    vec3 base = flightPath(along);
    vec3 radial = normalize(vec3(base.xy, 0.0));
    float tubeR = (0.16 + 1.25 * pow(r2, 1.2)) * u_spread;
    tubeR *= 1.0 + 0.14 * gPulse * sin((1.0 - gPulse) * PI);
    float turns = (fract(r3 * 3.13) > 0.5 ? 1.0 : -1.0) * (1.0 + floor(fract(r3 * 7.7) * 2.0));
    float phi = fract(r1 * 13.7 + r2 * 5.3) * TAU + a * turns + 0.7 * gAudioMid * sin(a * 2.0 + r1 * 18.0);
    float rad = tubeR * (1.0 + 0.12 * gAudioBass + 0.08 * gAudioBeat + 0.10 * gPulse);
    res = base + radial * (cos(phi) * rad) + vec3(0.0, 0.0, sin(phi) * rad * 0.82);
  } else if (kind < 0.82) {
    // Five logarithmic spiral arms orbiting the vortex axis in the z = 0 plane.
    float arm = floor(fract(s.x * 4.33 + s.y * 2.71) * 5.0);
    float r0 = mix(0.55, 4.9, pow(r2, 0.72)) * u_spread;
    r0 *= 1.0 + 0.14 * gPulse * sin((1.0 - gPulse) * PI);
    float theta0 = (arm + 0.5) / 5.0 * TAU + (1.35 * u_swirl) * log(r0 + 0.55)
                 + (fract(s.z * 9.1 + s.x * 1.7) - 0.5) * 0.42;
    float turns = (r0 < 2.6 * u_spread ? 2.0 : 1.0) * (fract(s.x * 8.3) > 0.5 ? 1.0 : -1.0);
    float theta = theta0 + a * turns + 0.14 * sin(a * 2.0 + r0 * 1.6 + s.x * 19.0)
                + 0.07 * gAudioMid * sin(a * 2.0 + r0 + s.z * 12.0);
    float rr = r0 * (1.0 + 0.09 * sin(a * 2.0 + theta0 * 2.0 + r0 * 2.1)
                   + 0.10 * gAudioBass + 0.07 * gAudioBeat + 0.09 * gPulse);
    float z = (fract(s.w * 3.31 + s.y * 1.9) - 0.5) * 2.0 * (0.42 + 0.62 * exp(-r0 * 0.45))
            + 0.2 * sin(a * 2.0 + r0 * 1.7 + s.z * 19.0);
    res = vec3(cos(theta) * rr, sin(theta) * rr, z);
  } else {
    // Deep-space star dust: a wide halo of slow stars orbiting the whole scene.
    float az = r1 * TAU + a * (r3 > 0.5 ? 1.0 : -1.0);
    float rad = 3.4 + 6.2 * pow(r2, 0.72);
    float z = (r3 - 0.5) * 9.0 + 0.5 * sin(a * 2.0 + s.x * 17.0);
    res = vec3(cos(az) * rad, sin(az) * rad, z);
  }
  return res;
}

float depthFadeSimple(float depth) {
  return smoothstep(0.32, 1.15, depth) * (1.0 - smoothstep(9.8, 14.5, depth));
}
float depthFadeFlight(float front) {
  return smoothstep(0.16, 0.85, front) * (1.0 - smoothstep(12.5, 19.0, front));
}

void main() {
  vec4 s = aSeed;
  float segs = max(u_trailSegments, 1.0);
  float rnd = fract(s.x * 7.13 + s.z * 3.7 + s.w * 1.9);
  float kind = fract(s.x * 5.17 + s.z * 2.31 + s.y * 0.73);
  float armMix = floor(s.x * 5.0) / 5.0;
  float isFly = step(0.5, u_flight);
  float dust = mix(step(0.7, kind), step(0.82, kind), isFly);
  vSeedMix = rnd;
  if (isFly > 0.5) {
    if (kind < 0.56) {
      // River comets: electric cyan into warm gold.
      float wind = floor(fract(s.x * 7.31 + s.y * 3.17 + s.w * 1.41) * 3.0) - 2.0;
      vTint = clamp(0.5 + 0.4 * rnd + 0.05 * wind, 0.0, 1.0);
      vBright = 0.9 + 0.45 * rnd;
      dust = 0.0;
    } else if (kind < 0.82) {
      // Spiral arms: royal violet through electric violet toward cyan.
      vTint = clamp((0.14 + 0.36 * rnd + 0.24 * armMix) * (0.75 + 0.25 * u_swirl), 0.0, 1.0);
      vBright = 0.85 + 0.45 * rnd;
      dust = 0.0;
    } else {
      // Deep dust: pale cyan and gold sparks.
      vTint = clamp(0.6 + 0.36 * fract(s.w * 3.1 + s.y * 1.3), 0.0, 1.0);
      vBright = 0.5 + 0.36 * rnd;
      dust = 1.0;
    }
  } else {
    vTint = clamp(mix(0.18 + 0.42 * rnd + 0.42 * armMix, 0.62 + 0.32 * fract(s.w * 3.1), dust), 0.0, 1.0);
    vBright = mix(1.0, 0.68, dust) * (0.8 + 0.45 * rnd);
  }
  vFlicker = 1.0 + (dust > 0.5 ? 0.5 : 0.22) * gAudioHigh * sin(gPhase * TAU * 4.0 + rnd * 40.0);
  vUv = uv;
  vK = 0.0;
  vHead = 0.0;
  vec2 cPos = vec2(4.0, 4.0);
  float alphaFade = 0.0;

  if (aHead > 0.5) {
    vec3 P = (u_flight > 0.5) ? flightPos(gPhase, s) : simplePos(gPhase, s);
    vec3 V = worldToView(P, gPhase);
    float front = -V.z;
    float fade = (u_flight > 0.5) ? depthFadeFlight(front) : depthFadeSimple(-P.z);
    if (front > 0.08) {
      float iz = 1.0 / max(front, 0.05);
      vec2 ndc = projectView(V);
      float baseSz = (u_flight > 0.5) ? mix(10.0 + 9.0 * s.y, 5.8, dust) : mix(14.0 + 14.0 * s.y, 7.5, dust);
      float sizePx = clamp(baseSz * u_size * iz * (0.7 + 0.6 * rnd)
                         * (1.0 + 0.55 * gAudioBeat + 0.3 * gAudioHigh), 1.6, 170.0);
      cPos = ndc + position.xy * 2.0 * sizePx / gResolution;
      vHead = 1.0;
      alphaFade = fade * smoothstep(0.08, 0.45, front);
    }
  } else {
    float k0 = aK / segs;
    // Small overlap between neighbouring slices hides sub-pixel gaps on slow trails.
    float k1 = min((aK + 1.12) / segs, 1.0);
    float span = mix(0.008 + 0.032 * u_trail, 0.005 + 0.017 * u_trail, isFly);
    float phaseA = gPhase - k0 * span;
    float phaseB = gPhase - k1 * span;
    vec3 PA = (u_flight > 0.5) ? flightPos(phaseA, s) : simplePos(phaseA, s);
    vec3 PB = (u_flight > 0.5) ? flightPos(phaseB, s) : simplePos(phaseB, s);
    vec3 VA = worldToView(PA, phaseA);
    vec3 VB = worldToView(PB, phaseB);
    float fadeA = (u_flight > 0.5) ? depthFadeFlight(-VA.z) : depthFadeSimple(-PA.z);
    float fadeB = (u_flight > 0.5) ? depthFadeFlight(-VB.z) : depthFadeSimple(-PB.z);
    // A segment is valid only when both ends are in front of the near plane; in
    // Simple swirl it must also not straddle the far-to-near tunnel wrap.
    float noWrap = (u_flight > 0.5) ? 1.0 : step(abs(PA.z - PB.z), 2.2);
    if (VA.z < -0.12 && VB.z < -0.12 && noWrap > 0.5 && (fadeA + fadeB) > 0.01) {
      vec2 nA = projectView(VA);
      vec2 nB = projectView(VB);
      vec2 dPx = (nB - nA) * gResolution * 0.5;
      float lenPx = length(dPx);
      if (lenPx > 0.01 && lenPx < 900.0) {
        vec2 nPx = vec2(-dPx.y, dPx.x) / lenPx;
        float midInv = 1.0 / max(-(VA.z + VB.z) * 0.5, 0.05);
        float baseTh = (u_flight > 0.5) ? mix(3.2 + 2.6 * s.y, 1.4, dust) : mix(6.2 + 4.6 * s.y, 2.4, dust);
        float thick = clamp(baseTh * u_size * midInv * (0.6 + 0.55 * rnd)
                          * mix(1.0, 0.4, k0) * (1.0 + 0.45 * gAudioLevel + 0.25 * gAudioHigh),
                          (u_flight > 0.5) ? 1.9 : 2.2, 50.0);
        cPos = mix(nA, nB, uv.x) + nPx * position.y * 2.0 * thick / gResolution;
        vK = k0;
        alphaFade = mix(fadeA, fadeB, 0.5) * (1.0 - smoothstep(0.85, 1.0, k0));
      }
    }
  }
  vFade = clamp(alphaFade, 0.0, 1.0);
  // Framing zoom (base + breathing + music pulse): scales sprites and trails together.
  gl_Position = vec4(cPos * gZoom, 0.0, 1.0);
}
`

export const STELLAR_FRAG = /* glsl */ `
precision highp float;

uniform vec3 gPalette[5];
uniform int gPaletteCount;
uniform float gAudioLevel;
uniform float gAudioBeat;
uniform float gAudioHigh;

varying vec2 vUv;
varying float vK;
varying float vHead;
varying float vSeedMix;
varying float vFade;
varying float vFlicker;
varying float vTint;
varying float vBright;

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
  vec3 c1 = pal(vTint);
  vec3 c2 = mix(pal(min(vTint + 0.28, 1.0)), vec3(1.0), 0.55);
  vec3 col;
  float coverage;
  if (vHead > 0.5) {
    vec2 q = vUv - 0.5;
    float d = length(q) * 2.0;
    float core = exp(-d * d * 18.0);
    float glow = exp(-d * d * 3.9) * smoothstep(1.0, 0.18, d);
    float flare = (exp(-abs(q.x) * 92.0) * exp(-abs(q.y) * 7.0)
                 + exp(-abs(q.y) * 92.0) * exp(-abs(q.x) * 7.0)) * (0.35 + 0.45 * gAudioHigh);
    col = mix(c1, c2, 0.5) * core * 2.1 + c1 * glow * 0.78 + c2 * flare * 1.3;
    coverage = clamp(core + glow * 0.42, 0.0, 1.0);
  } else {
    float side = abs(vUv.y - 0.5) * 2.0;
    float line = exp(-side * side * 4.8) * smoothstep(1.0, 0.25, side);
    float taper = pow(1.0 - vK, 1.35);
    col = mix(c1, c2, (1.0 - vK) * 0.45) * line * taper * 2.15;
    coverage = clamp(line * taper, 0.0, 1.0) * 0.55;
  }
  col *= vBright * vFade * vFlicker;
  col *= 1.0 + gAudioLevel * 0.4 + gAudioBeat * 0.6 + gAudioHigh * 0.35;
  gl_FragColor = vec4(col, coverage * vFade);
}
`

export const STELLAR_HAZE_FRAG = /* glsl */ `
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
uniform float u_flight;
uniform float u_speed;
uniform float u_haze;
uniform float u_roll;
uniform float u_swirl;
uniform vec3 gPalette[5];
uniform int gPaletteCount;

#define TAU 6.28318530718
#define PI 3.14159265359
#define FOCAL_SIMPLE 1.48
#define FOCAL_FLY 1.18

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

// ---- Flythrough rig mirror (must match the vertex shader) --------------------
vec3 flightPath(float t) {
  float a = t * TAU;
  float laps = max(floor(u_speed + 0.5), 1.0);
  float th = a * laps + 0.55 + 0.24 * sin(a + 0.6) + 0.09 * sin(a * 2.0 + 1.7);
  float R = 2.35 + 0.44 * cos(a * 2.0 + 0.5) + 0.14 * cos(a * 3.0 + 1.9);
  float z = 1.0 * sin(a * 3.0 + 0.3) + 0.28 * sin(a + 2.1);
  return vec3(R * cos(th), R * sin(th), z);
}
float flyRoll(float t) {
  float a = t * TAU;
  return a * floor(u_roll + 0.5) + 0.34 + 0.17 * sin(a * 3.0 + 0.8) + 0.10 * sin(a * 2.0 + 2.2)
       + gPointerDesign.x * 0.2 * gInteraction + 0.10 * gPulse * sin(a * 2.0 + 0.7);
}
void flyCamera(float t, out vec3 pos, out vec3 right, out vec3 up, out vec3 fwd) {
  float a = t * TAU;
  pos = flightPath(t);
  vec3 tangent = normalize(flightPath(t + 0.0016) - flightPath(t - 0.0016));
  vec3 inward = normalize(vec3(-pos.xy, 0.0));
  vec3 axis = vec3(0.0, 0.0, 1.0);
  vec3 look = normalize(tangent + inward * (1.35 + 0.12 * sin(a * 2.0 + 0.4))
                      + axis * (0.10 * sin(a * 2.0 + 1.2) - 0.32 * pos.z));
  vec3 rightFlat = normalize(cross(look, axis));
  vec3 upFlat = cross(rightFlat, look);
  look = normalize(look + rightFlat * (gPointerDesign.x * 0.42 * gInteraction) + upFlat * (gPointerDesign.y * 0.34 * gInteraction));
  float roll = flyRoll(t);
  right = normalize(cross(look, axis));
  up = cross(right, look);
  vec3 rr = right * cos(roll) + up * sin(roll);
  vec3 uu = up * cos(roll) - right * sin(roll);
  right = rr;
  up = uu;
  fwd = look;
}
vec2 designFromNdc(vec2 ndc) {
  return ndc * vec2(min(gAspect, 1.0), 1.0 / max(gAspect, 1.0));
}
vec2 projectOrigin(float t, out float behind) {
  vec3 cpos, cr, cu, cf;
  flyCamera(t, cpos, cr, cu, cf);
  vec3 V = vec3(dot(-cpos, cr), dot(-cpos, cu), -dot(-cpos, cf));
  behind = step(-0.25, V.z);
  vec2 ndc = vec2(V.x * FOCAL_FLY / max(gAspect, 1.0), V.y * FOCAL_FLY) / max(-V.z, 0.05);
  return designFromNdc(ndc);
}

// ---- Nebula field (shared by both camera modes) ------------------------------
vec3 nebulaColor(vec2 q, float ang, float sd, float scl) {
  float r = length(q) + 1e-3;
  float a = atan(q.y, q.x);
  vec3 col = pal(0.02) * 0.6 + pal(0.08) * 0.2 * exp(-r * 1.25 * scl);
  float sw = a + 1.25 * log(r * scl + 0.22) + 0.2 * sin(ang * 2.0 + r * 2.2)
           + 0.25 * (u_swirl - 1.0) * log(r * scl + 0.36);
  vec2 ac = vec2(cos(sw), sin(sw));
  vec2 nq = ac * (1.1 + 0.55 * min(r * scl, 2.2)) + vec2(r * 1.4 * scl + sd, sd * 0.7)
          + vec2(cos(ang), sin(ang)) * 0.28;
  vec2 w = vec2(fbm(nq * 0.8 + vec2(sd, 2.1), 2), fbm(nq * 0.8 + vec2(5.3, sd), 2));
  float n1 = fbm(nq + 0.6 * w, 4);
  float n2 = fbm(nq * 2.1 + ac.yx * 1.5 + vec2(3.1, 0.7) + vec2(cos(ang + 1.7), sin(ang + 1.7)) * 0.3, 3);
  float neb = smoothstep(-0.12, 0.6, n1 * 0.82 + n2 * 0.3);
  float arms = exp(-r * 0.95 * scl) * smoothstep(0.08, 0.74, neb);
  col += pal(0.22) * (0.26 + 0.62 * neb) * arms * 1.22 * u_haze;
  col += mix(pal(0.36), pal(0.56), smoothstep(0.25, 0.85, n2)) * pow(max(n1, 0.0), 1.8) * 0.92 * exp(-r * 1.05 * scl) * u_haze;
  col += pal(0.76) * pow(max(n2, 0.0), 2.6) * 0.38 * exp(-r * 1.4 * scl) * u_haze;
  return col;
}

vec3 starDust(vec2 q, float ang, float sd) {
  vec2 sp = q * 33.0 + vec2(sd * 3.1, sd * 1.7);
  vec2 sc = floor(sp);
  vec2 sf = fract(sp) - 0.5;
  float sh = hash21(sc + 5.1);
  vec2 so = (hash22(sc * 1.3 + 1.9) - 0.5) * 0.66;
  float star = smoothstep(0.075, 0.0, length(sf - so)) * step(0.8, sh);
  float stw = 0.55 + 0.45 * sin(ang * 2.0 + sh * 80.0);
  return mix(pal(0.8), vec3(1.0), 0.5) * star * stw * (0.58 + 0.55 * gAudioHigh) * u_haze;
}

void main() {
  float ang = gPhase * TAU;
  float sd = gSeed * 0.013 + 2.3;
  vec2 p = ((vUv - 0.5) / max(gZoom, 0.2)) * vec2(gAspect, 1.0) * (2.0 / max(gAspect, 1.0));
  vec3 col;
  if (u_flight > 0.5) {
    // ---- Flythrough backdrop -------------------------------------------------
    float rollCam = flyRoll(gPhase);
    float behind;
    vec2 origin = projectOrigin(gPhase, behind);
    if (behind > 0.5) origin = vec2(0.0);
    // Unroll the camera roll and let the galaxy turn once with the loop so
    // the nebula leans and rotates with the 3D flight while its core tracks
    // the projected vortex origin.
    vec2 q = rot2(p - origin, rollCam + ang);
    col = nebulaColor(q, ang, sd, 0.74);
    vec2 rel = p - origin;
    float rh = length(rel) + 1e-3;
    float heart = exp(-rh * 2.6) * (0.72 + 0.28 * sin(ang * 2.0 + 1.0));
    col += pal(0.5) * heart * 0.26 * u_haze;
    col += mix(pal(0.84), vec3(1.0), 0.5) * exp(-rh * rh * 36.0) * 0.46 * u_haze * (1.0 + 0.35 * gAudioBeat);
    col += mix(pal(0.7), vec3(1.0), 0.4) * exp(-abs(rel.y) * 105.0) * exp(-abs(rel.x) * 2.6) * 0.18 * u_haze * (1.0 + 0.4 * gAudioBeat);
    // Stars pan across the sky as the camera laps the vortex.
    vec2 sky = rot2(p, rollCam) + 0.55 * vec2(cos(ang), sin(ang)) + vec2(0.0, 0.3 * sin(ang * 3.0 + 0.3));
    col += starDust(sky, ang, sd);
  } else {
    // ---- Simple swirl backdrop ----------------------------------------------
    float rollCam = ang * floor(u_roll + 0.5) + 0.22 * sin(ang * 2.0 + 0.9) + 0.09 * sin(ang * 3.0 + 0.3)
                  + gPointerDesign.x * 0.22 * gInteraction + 0.09 * gPulse * sin(ang + 1.0);
    float yawCam = 0.24 * sin(ang + 0.4) + 0.11 * sin(ang * 2.0 + 1.3) + 0.07 * sin(ang * 3.0 + 0.8)
                 + gPointerDesign.x * 0.42 * gInteraction + 0.08 * gPulse * sin(ang + 0.5);
    float pitchCam = 0.17 * sin(ang * 2.0 + 0.6) + 0.08 * sin(ang * 3.0 + 2.0) - gPointerDesign.y * 0.32 * gInteraction;
    vec2 q = rot2(p, -rollCam) + vec2(yawCam, -pitchCam) * 0.75;
    col = nebulaColor(q, ang, sd, 1.0);
    float r = length(q) + 1e-3;
    float heart = exp(-r * 3.4) * (0.72 + 0.28 * sin(ang * 2.0 + 1.0));
    col += pal(0.5) * heart * 0.16 * u_haze;
    col += mix(pal(0.84), vec3(1.0), 0.5) * exp(-r * r * 42.0) * 0.34 * u_haze * (1.0 + 0.35 * gAudioBeat);
    col += mix(pal(0.7), vec3(1.0), 0.4) * exp(-abs(q.y) * 110.0) * exp(-abs(q.x) * 2.6) * 0.15 * u_haze * (1.0 + 0.4 * gAudioBeat);
    col += starDust(q, ang, sd);
  }

  // Audio drive.
  col *= 1.0 + 0.2 * gAudioBass + 0.2 * gAudioBeat + 0.08 * gAudioLevel;

  // Click pressure ring + beat shock ring in design space.
  if (gPulse > 0.001) {
    float age = 1.0 - gPulse;
    float rad = age * 1.55 * 1.25;
    float d = length(p - gPulsePos);
    float ring = exp(-pow((d - rad) / 0.06, 2.0)) * gPulse;
    float ring2 = exp(-pow((d - age * 1.55 * 0.94) / 0.2, 2.0)) * gPulse * 0.35;
    col += mix(pal(0.75), vec3(1.0), 0.4) * (ring * 0.8 + ring2 * 0.5);
  }
  float br = (1.0 - gAudioBeat) * 1.3;
  col += mix(pal(0.62), pal(0.9), 0.5) * gAudioBeat * exp(-pow((length(p) - br) * 6.5, 2.0)) * 0.22;

  col *= 1.0 - 0.3 * smoothstep(0.78, 1.78, length(p));
  gl_FragColor = vec4(max(col, 0.0), 1.0);
}
`
