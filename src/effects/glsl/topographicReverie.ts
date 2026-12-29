// Topographic Reverie — a warped elevation field drawn as glowing contour lines
// with index contours, terraced elevation tinting, hillshade relief and drifting peaks.
export const TOPOGRAPHIC_REVERIE_SHADER = /* glsl */ `
float terrainFbm(vec2 p, float decay) {
  float s = 0.0;
  float a = 0.5;
  float n = 0.0;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 6; i++) {
    s += a * gnoise(p);
    n += a;
    p = m * p + vec2(13.7, 7.1);
    a *= decay;
  }
  return s / max(n, 1e-4);
}

float terrainHeight(vec2 q, float ang, float sd) {
  vec2 w = vec2(
    fbm(q * 0.55 + circ(ang, 0.3) + vec2(sd), 4),
    fbm(q * 0.55 + vec2(4.7, 2.2) + circ(ang + 2.4, 0.3) + vec2(sd), 4)
  );
  vec2 qq = q + w * 0.85 * u_distortion;
  float decay = mix(0.34, 0.52, clamp(u_smoothness, 0.0, 1.0));
  float h = terrainFbm(qq * 0.95 + vec2(2.0) + circ(ang + 3.5, 0.22), decay);
  h = h * 0.92 + 0.24 * (ridged(qq * 1.7 + vec2(7.0) + circ(ang + 1.0, 0.25), 3) - 0.48) * u_smoothness;
  float peak = 0.0;
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    vec2 pc = vec2(cos(fi * 2.3 + sd * 1.7), sin(fi * 1.7 + sd * 1.3)) * (0.46 - 0.09 * fi);
    vec2 dp = (qq - pc) * vec2(0.95, 1.15);
    peak += exp(-dot(dp, dp) * (5.0 + 2.0 * fi)) * (0.3 - 0.055 * fi);
  }
  h += peak * u_mountains;
  return h;
}

vec4 renderEffect(vec2 uv, vec2 p) {
  float ang = gPhase * TAU;
  float sd = gSeed * 0.027 + 4.2;
  vec2 ptr = toDesign(gPointer);
  vec2 q = p * u_scale + vec2(sd, sd * 0.6);

  float h = terrainHeight(q, ang, sd);
  float dp2 = dot(p - ptr, p - ptr);
  float pm = exp(-dp2 * 9.0) * gInteraction;
  h += 0.3 * pm + 0.2 * pulseRing(p, 1.0, 0.17);
  // Audio: bass makes the terrain breathe, mids ripple the finer contours.
  h += 0.12 * gAudioBass * sin(q.x * 2.4 + q.y * 1.6 + ang) + 0.045 * gAudioMid * sin(q.x * 4.8 - q.y * 3.7 + ang * 2.0);

  // Hillshade from a cheap low-frequency gradient.
  float e = 0.025;
  vec2 hsBase = q * 1.2 + vec2(2.0) + circ(ang + 3.5, 0.22);
  float hs = terrainFbm(hsBase, 0.45);
  float hsx = terrainFbm(hsBase + vec2(e, 0.0) * 1.2, 0.45);
  float hsy = terrainFbm(hsBase + vec2(0.0, e) * 1.2, 0.45);
  vec2 grad = vec2(hsx - hs, hsy - hs) / e;
  vec3 n = normalize(vec3(-grad.x * 0.8, -grad.y * 0.8, 0.35));
  float shade = clamp(dot(n, normalize(vec3(-0.55, 0.62, 0.56))), 0.0, 1.0);

  float lines = max(floor(u_density + 0.5), 2.0);
  float drift = floor(u_drift + 0.5);
  float c = h * lines + gPhase * drift + 0.5;
  float f = abs(fract(c) - 0.5);
  float major = 1.0 - step(0.5, mod(floor(c + 0.5), 5.0));
  float w = 0.05 * u_lineWidth * (0.55 + 0.65 * major);
  float line = smoothstep(w, 0.0, f);
  float glowL = exp(-f / (w * 5.0 + 0.004));

  float elev = clamp(h * 0.95 + 0.52, 0.0, 1.0);
  float band = floor(elev * 7.0) / 7.0;
  vec3 low = pal(0.03);
  vec3 midc = pal(0.2 + 0.25 * elev);
  vec3 high = pal(0.55 + 0.3 * elev);
  vec3 hot = mix(pal(0.96), vec3(1.0), 0.45);

  vec3 col = mix(pal(0.0) * 0.85, low, 0.6 + 0.4 * elev);
  col += midc * (0.1 + 0.16 * shade) * (0.45 + 0.55 * band);
  col += high * smoothstep(0.55, 0.95, elev) * 0.3 * (0.4 + 0.6 * shade);
  col *= 0.62 + 0.6 * shade;
  col += pal(0.14 + 0.1 * elev) * 0.07;

  vec3 lineCol = mix(pal(0.5 + 0.25 * elev), high, 0.35);
  col += lineCol * glowL * 0.28 * (0.6 + 0.4 * major);
  col += lineCol * line * (0.55 + 0.35 * major + 0.3 * gAudioHigh);
  col += hot * smoothstep(w * 0.42, 0.0, f) * (0.25 + 0.45 * major);

  float peakGlow = smoothstep(0.6, 0.88, elev + 0.12 * hs);
  col += hot * line * peakGlow * (0.45 + 0.4 * gAudioBeat + 0.2 * gAudioBass);
  col += high * glowL * peakGlow * 0.25;

  col += hot * pulseRing(p, 1.0, 0.09) * 0.45;
  col += high * pm * 0.12;
  col *= 1.0 - 0.3 * smoothstep(0.85, 1.6, length(p));
  return vec4(col, 1.0);
}
`
