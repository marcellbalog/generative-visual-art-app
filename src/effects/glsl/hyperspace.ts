// Hyperspace — a warp-gate vortex tunnel. Segmented light gates (rings or
// rotating polygons) rush outward from a white-hot vanishing point, plasma
// energy streams along the twisted tunnel walls, and comet-like star streaks
// spiral past the viewer. The pointer steers the vanishing point.
export const HYPERSPACE_SHADER = /* glsl */ `
vec4 renderEffect(vec2 uv, vec2 p) {
  float ang = gPhase * TAU;
  float sd = gSeed * 0.019 + 1.3;
  vec2 ptr = toDesign(gPointer);
  float F = max(floor(u_speed + 0.5), 1.0);
  float sym = floor(u_sym + 0.5);
  float density = max(u_gates, 0.3);

  // Steering: the vanishing point leans toward the pointer.
  vec2 c = p - ptr * 0.22 * gInteraction;
  float r = length(c);
  float a = atan(c.y, c.x);
  float z = 1.0 / (r * 0.55 + 0.12);
  vec3 cHot = mix(pal(0.94), vec3(1.0), 0.55);

  // ---- Tunnel wall plasma ----------------------------------------------------
  // Noise sampled on a circle (periodic in angle) and swept along depth z.
  float wallA = a + 0.42 * z * (0.5 + 0.5 * u_twist) + ang + u_twist * 0.35 * log(z + 0.7);
  vec2 cw = vec2(cos(wallA), sin(wallA));
  float wn1 = fbm(cw * 2.05 + vec2(z * 1.15 + sd * 1.3, sd * 2.1 + 0.35 * z), 4);
  float wn2 = ridged(cw * 3.6 + vec2(z * 1.85 - sd, 3.1 + 0.5 * z), 3);
  float wall = smoothstep(-0.3, 0.55, wn1 * 0.85 + wn2 * 0.48);
  float ridge = pow(clamp(wn2, 0.0, 1.0), 2.5);
  float wEnv = smoothstep(0.04, 0.34, r) * (0.5 + 0.5 * exp(-r * 0.55));
  float wFlash = u_walls * (0.85 + 0.25 * gAudioBass + 0.25 * gAudioBeat + 0.2 * gAudioMid);

  vec3 col = pal(0.0) * 0.85;
  col += pal(0.1) * 0.1 * exp(-r * 0.9);
  col += pal(0.1 + 0.2 * wn1) * wall * wEnv * wFlash * 0.36;
  col += pal(0.52 + 0.22 * ridge) * ridge * wEnv * wFlash * 0.46;
  col += cHot * pow(wall * ridge, 2.0) * wEnv * wFlash * 0.2;

  // Energy vortex spiralling around the throat.
  float spiral = pow(0.5 + 0.5 * sin(a * 3.0 + 7.5 * log(r + 0.14) * (0.6 + 0.4 * u_twist) + ang * 2.0 + 1.5 * sin(a * 2.0 - ang)), 5.0);
  float vortex = spiral * exp(-r * 3.4) * smoothstep(0.02, 0.14, r);
  col += mix(pal(0.54), cHot, 0.4) * vortex * 0.45 * u_walls * (1.0 + 0.4 * gAudioMid + 0.3 * gAudioBeat);

  // ---- Warp gates -----------------------------------------------------------
  float poly = 0.0;
  if (sym > 0.5) {
    poly = 0.085 * cos(a * sym - ang * 2.0 + 0.04 * z * sym);
  }
  float tg = z * (1.9 * density) + F * ang + poly;
  float cell = fract(tg);
  float ringD = abs(cell - 0.5);
  float lineW = 0.052;
  float line = smoothstep(lineW, 0.0, ringD);
  float glow = exp(-ringD * 24.0);
  float echo = smoothstep(0.015, 0.0, abs(cell - 0.35));
  float gi = floor(tg);
  float seg = 0.6 + 0.4 * sin(a * 12.0 + gi * 2.3 + ang * 2.0);
  float ringFade = smoothstep(0.025, 0.14, r);
  float gateHue = 0.5 + 0.5 * sin(gi * 1.7 + 0.6);
  vec3 gateCol = mix(pal(0.36), pal(0.86), gateHue);
  float gateI = u_beam * ringFade * (0.9 + 0.55 * gAudioBeat + 0.25 * gAudioBass);
  col += gateCol * (line * seg * 0.92 + echo * 0.45 + glow * 0.22) * gateI;
  col += cHot * line * seg * (0.42 + 0.25 * gAudioHigh) * gateI;

  // ---- Star streaks ----------------------------------------------------------
  float spin = 2.0;
  float streakSum = 0.0;
  float tintSum = 0.0;
  for (int j = 0; j < 2; j++) {
    float fj = float(j);
    float NA = mix(46.0, 27.0, fj);
    float sa = (a + 0.34 * z * (1.0 + 0.4 * u_twist) + ang * spin) / TAU * NA + sd * 3.0 + fj * 13.7;
    float ci = floor(sa);
    float sf = fract(sa) - 0.5;
    float hsh = hash11(ci * 7.13 + sd * 2.0 + fj * 5.1);
    float scr = z * mix(0.44, 0.3, fj) + F * ang + hsh * 11.0;
    float sp = fract(scr);
    float pulse = smoothstep(0.42, 0.92, sp) * smoothstep(1.0, 0.94, sp);
    float band = exp(-sf * sf * (fj > 0.5 ? 44.0 : 76.0));
    float bright = (0.45 + 0.55 * hash11(ci * 3.1 + 5.0 + fj));
    float reach = mix(1.0, 0.68, fj);
    streakSum += pulse * band * bright * reach;
    tintSum += pulse * band * bright * reach * hash11(ci * 1.7 + 9.2);
  }
  float starEnv = (0.45 + 0.55 * smoothstep(0.08, 0.85, r)) * exp(-r * 0.22) * smoothstep(0.03, 0.22, r);
  vec3 starCol = mix(mix(pal(0.78), pal(0.6), 0.35), cHot, 0.55);
  col += starCol * streakSum * starEnv * u_streaks * (1.3 + 0.75 * gAudioHigh + 0.35 * gAudioBeat);
  col += pal(0.66) * tintSum * 0.45 * starEnv * u_streaks * (1.0 + 0.5 * gAudioHigh);
  // Fine radial warp rays.
  float warpRays = pow(0.5 + 0.5 * sin(a * 29.0 + 1.5 * sin(a * 4.0 + ang) + ang * 3.0), 8.0);
  col += pal(0.64) * warpRays * exp(-r * 1.25) * smoothstep(0.1, 0.45, r) * 0.34 * u_streaks * (1.0 + 0.5 * gAudioHigh);

  // ---- Blazing vanishing point ----------------------------------------------
  float coreHot = exp(-r * r * 260.0);
  float coreGlow = exp(-r * 4.4);
  float halo = exp(-r * 1.7);
  col += cHot * coreHot * (2.0 + 0.55 * gAudioBeat + 0.25 * gAudioBass) * u_core;
  col += mix(pal(0.74), cHot, 0.5) * coreGlow * 0.62 * u_core * (0.9 + 0.3 * gAudioBass + 0.3 * gAudioBeat);
  col += pal(0.44) * halo * 0.12 * u_core;
  // Anamorphic flare from the far end of the tunnel.
  float flare = exp(-abs(c.y) * 120.0) * exp(-abs(c.x) * 2.8)
              + exp(-abs(c.x) * 150.0) * exp(-abs(c.y) * 5.0) * 0.45;
  col += cHot * flare * 0.62 * u_core * (0.85 + 0.25 * gAudioBeat);

  // Beat: a shock ring races down the tunnel outward.
  float beatR = (1.0 - gAudioBeat) * 1.4;
  col += cHot * gAudioBeat * exp(-pow((r - beatR) * 8.5, 2.0)) * 0.42;

  // ---- Interaction -----------------------------------------------------------
  vec2 pd = p - ptr;
  float pd2 = dot(pd, pd);
  col += cHot * exp(-pd2 * 70.0) * gInteraction * 0.75;
  col += mix(pal(0.82), cHot, 0.4) * exp(-pd2 * 7.0) * gInteraction * 0.3;
  col += cHot * pulseRing(p, 1.18, 0.06) * 0.75;
  col += pal(0.7) * pulseRing(p, 0.9, 0.22) * 0.34;

  col *= 1.0 - 0.32 * smoothstep(0.85, 1.72, length(p));
  return vec4(col, 1.0);
}
`
