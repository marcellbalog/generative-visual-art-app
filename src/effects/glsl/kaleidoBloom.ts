// Kaleido Bloom — a dihedral mandala built by folding polar space into mirrored
// wedges: layered petal curves, beaded rings, radial spires and a bright jewel core.
export const KALEIDO_BLOOM_SHADER = /* glsl */ `
vec4 renderEffect(vec2 uv, vec2 p) {
  float ang = gPhase * TAU;
  float sd = gSeed * 0.017 + 0.9;
  vec2 ptr = toDesign(gPointer);
  float sym = max(floor(u_symmetry + 0.5), 2.0);
  float sector = TAU / sym;
  float spinAng = ang * floor(u_spin + 0.5) + u_angularOffset * TAU;
  float r = length(p) * u_scale;
  float a = atan(p.y, p.x) + spinAng + sd;

  // Pointer gently warps the facets near it.
  vec2 pd = p - ptr;
  float pm = exp(-dot(pd, pd) * 4.0) * gInteraction;
  a += pm * 0.55 * sin(length(pd) * 11.0 - ang);
  r += pm * 0.07 * sin(length(pd) * 8.0 + ang);

  // Fold & mirror into a wedge.
  float fa = mod(a + sector * 0.5, sector) - sector * 0.5;
  fa = abs(fa);
  vec2 w = vec2(cos(fa), sin(fa)) * r;

  // Layered wedge distortion.
  w += u_distortion * 0.15 * vec2(sin(w.y * 4.5 + ang), cos(w.x * 3.7 - ang)) * smoothstep(0.08, 0.65, r);
  w += u_distortion * 0.055 * vec2(sin(w.y * 10.0 - ang * 2.0), cos(w.x * 8.5 + ang * 2.0));
  r = length(w);
  float fa2 = atan(abs(w.y), max(w.x, 1e-4));
  float m = fa2 * sym; // 0 at mirror lines .. PI at sector centre
  float petalPhase = cos(m);

  float breathe = 0.03 * sin(ang + sd) + 0.018 * sin(ang * 2.0 + 1.0) + 0.022 * gAudioBass + 0.012 * gAudioMid;
  float R1 = 0.62 + 0.25 * u_petals * petalPhase + breathe;
  float R2 = 0.42 + 0.13 * u_petals * cos(m * 2.0 + 0.6) - breathe * 0.6;
  float R3 = 0.2 + 0.075 * u_petals * cos(m * 3.0);
  R1 = max(R1, 0.35);
  R2 = clamp(R2, 0.16, R1 - 0.1);

  float d1 = abs(r - R1);
  float d2 = abs(r - R2);
  float d3 = abs(r - R3);
  float outline = exp(-d1 * 88.0) + 0.3 * exp(-d1 * 20.0);
  float outline2 = exp(-d2 * 100.0) + 0.22 * exp(-d2 * 26.0);
  float fillMask = smoothstep(0.0, 0.05, R1 - r) * smoothstep(0.0, 0.07, r - R2);

  // Beaded concentric rings.
  float rings = max(floor(u_rings + 0.5), 2.0);
  float ringCoord = r * rings + 0.22 * sin(m * 2.0 + ang);
  float ringF = abs(fract(ringCoord) - 0.5);
  float beadMod = smoothstep(-0.15, 0.7, cos(m * rings + ang * 2.0));
  float beads = smoothstep(0.062, 0.0, ringF) * (0.2 + 0.8 * beadMod)
              * smoothstep(0.1, 0.22, r) * (1.0 - smoothstep(0.68, 0.86, r));

  // Radial spires.
  float spoke1 = exp(-pow(fa2 - sector * 0.5, 2.0) * 3400.0) * smoothstep(0.06, 0.16, r)
               * (1.0 - smoothstep(R1 - 0.02, R1 + 0.05, r));
  float spoke2 = exp(-pow(fa2 - sector * 0.22, 2.0) * 4200.0) * smoothstep(0.04, 0.1, r)
               * (1.0 - smoothstep(R2, R2 + 0.03, r));

  // Colour: palette cycling along radius and angle.
  float cyc = ang * floor(u_colorCycle + 0.5);
  float hue = 0.5 + 0.5 * cos(m + r * 3.4 - cyc + sd);
  float hue2 = 0.5 + 0.5 * cos(m * 2.0 - r * 2.4 + cyc * 2.0 + 1.7 + sd);
  vec3 cA = pal(0.34 + 0.46 * hue);
  vec3 cB = pal(0.46 + 0.42 * hue2);
  vec3 cHot = mix(pal(0.95), vec3(1.0), 0.45);

  vec3 col = mix(pal(0.0) * 0.9, pal(0.085), exp(-r * r * 0.62));
  // Translucent petal fills and a soft outer aura.
  col += cA * fillMask * (0.08 + 0.2 * hue + 0.08 * gAudioMid);
  col += cA * smoothstep(R2 + 0.02, R2 - 0.02, r) * smoothstep(0.0, 0.25, r) * 0.1;
  col += cB * smoothstep(R1, R1 + 0.14, r) * smoothstep(R1 + 0.36, R1 + 0.05, r) * 0.035;
  // Centre: soft inner glow + compact jewel core.
  col += cA * exp(-r * 4.4) * 0.22;
  col += cHot * exp(-r * r * 85.0) * (0.65 + 0.7 * gAudioBeat + 0.25 * gAudioBass);

  // Crisp line work.
  col += mix(cA, cHot, 0.25) * outline * (0.62 + 0.2 * u_glow + 0.34 * gAudioHigh);
  col += cB * outline2 * 0.5;
  col += cHot * exp(-d3 * 130.0) * 0.42;
  col += mix(cB, cHot, 0.45) * beads * (0.32 + 0.3 * gAudioHigh) * (0.7 + 0.3 * u_glow);
  col += cHot * (spoke1 * 0.34 + spoke2 * 0.2);

  // Interaction.
  col += cHot * pm * 0.14;
  col += mix(cA, cHot, 0.4) * pulseRing(p, 1.1, 0.07) * 0.48;
  col += cB * pulseRing(p, 0.82, 0.22) * 0.16;
  col *= 1.0 - 0.32 * smoothstep(0.86, 1.55, length(p));
  return vec4(col, 1.0);
}
`
