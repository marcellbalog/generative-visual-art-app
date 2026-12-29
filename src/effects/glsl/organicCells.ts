// Organic Cells — a deterministic cellular tissue shader. Two scales of warped
// Voronoi membrane fields (F2 − F1) form glowing cell walls, soft interior shading
// and compact nuclei whose feature points orbit slowly like living colonies.
// NOTE: this is a cellular/Voronoi approximation, not a ping-pong PDE reaction–diffusion solver.
export const ORGANIC_CELLS_SHADER = /* glsl */ `
vec3 worley(vec2 x, float tt) {
  vec2 n = floor(x);
  vec2 f = fract(x);
  float f1 = 9.0;
  float f2 = 9.0;
  float id = 0.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 h = hash22(n + g);
      vec2 mv = 0.5 + 0.42 * vec2(sin(tt + TAU * h.x), sin(tt + TAU * h.y + 2.0));
      vec2 o = mix(h, mv, u_motility);
      vec2 r = g + o - f;
      float d = dot(r, r);
      if (d < f1) {
        f2 = f1;
        f1 = d;
        id = hash21(n + g + 7.13);
      } else if (d < f2) {
        f2 = d;
      }
    }
  }
  return vec3(sqrt(f1), sqrt(f2), id);
}

vec4 renderEffect(vec2 uv, vec2 p) {
  float tt = gPhase * TAU;
  float sd = gSeed * 0.031 + 5.4;
  vec2 ptr = toDesign(gPointer);
  vec2 q = p * u_scale + vec2(sd, -sd);

  // Organic domain warp.
  vec2 dw = vec2(
    fbm(q * 0.75 + vec2(1.0, 4.0) + circ(tt, 0.25), 4),
    fbm(q * 0.75 + vec2(7.5, 2.0) + circ(tt + 1.7, 0.25), 4)
  );
  q += dw * 0.75 * u_distortion;

  // Pointer excitation & membrane swell.
  vec2 pdv = p - ptr;
  float pm = exp(-dot(pdv, pdv) * 5.0) * gInteraction;
  q += pdv * 0.35 * pm;
  float wavePulse = pulseRing(p, 1.0, 0.12);

  vec3 w1 = worley(q * 2.35 + dw * 0.6, tt);
  float f1 = w1.x;
  float edge = w1.y - w1.x;
  float cid = w1.z;

  // Fine cellular network, masked toward the macro membranes.
  vec2 q2 = q * 5.1 + dw * 1.8 + vec2(3.1, 8.7);
  vec3 w2 = worley(q2, tt + 2.0);
  float edge2 = w2.y - w2.x;

  float sharp = mix(10.0, 34.0, clamp(u_veinSharp * 0.5, 0.0, 1.0));
  float vein = exp(-edge * sharp);
  float veinCore = exp(-edge * sharp * 3.0);
  float halo = exp(-edge * sharp * 0.3);
  float body = smoothstep(0.0, 0.26, edge);
  float inner = smoothstep(0.0, 0.16, f1); // fade the fill near the membrane for rim shading

  float nucR = 0.085 * max(u_nucleus, 0.2) + 0.018;
  float nuc = exp(-pow(f1 / nucR, 2.0) * 2.2);
  float nucRing = exp(-pow((f1 - nucR * 2.1) * 34.0, 2.0));
  float micro = exp(-edge2 * 26.0) * u_micro * mix(0.2, 0.85, 1.0 - body);

  // Each cell pulses on its own phase.
  float beat = 0.5 + 0.5 * sin(tt * 2.0 + cid * 17.0);
  float alive = 0.72 + 0.3 * beat;

  vec3 deep = pal(0.02);
  vec3 cellTint = pal(0.1 + 0.26 * cid + 0.08 * dw.x);
  vec3 warmTint = pal(0.34 + 0.16 * cid);
  vec3 membrane = pal(0.5 + 0.2 * (0.5 + 0.5 * sin(cid * 12.0 + tt + edge * 5.0)));
  vec3 membraneHi = pal(0.82);
  vec3 hot = mix(pal(0.96), vec3(1.0), 0.35);

  // Dark tissue base with a subtle depth gradient.
  vec3 col = deep * 0.9;
  col += cellTint * 0.08 * exp(-dot(p, p * 0.8) * 0.9);
  // Soft cell interiors, brighter near each nucleus.
  col += mix(cellTint, warmTint, 0.35) * body * inner * (0.26 + 0.3 * exp(-f1 * 4.5)) * alive;
  col += cellTint * 0.1 * exp(-f1 * 5.0);
  // Membranes: soft halo, crisp wall, hot core.
  col += membrane * halo * 0.16 * u_glow;
  col += membrane * vein * 0.4 * alive * (1.0 + 0.45 * gAudioBass + 0.35 * gAudioBeat) * u_glow;
  col += membraneHi * veinCore * (0.42 + 0.26 * gAudioMid + 0.22 * gAudioHigh) * u_glow;
  col += membrane * micro * 0.26 * (1.0 + 0.65 * gAudioHigh);
  // Nuclei and rings.
  col += mix(membrane, hot, 0.7) * nuc * (0.55 + 0.25 * beat + 0.3 * gAudioBass) * u_glow;
  col += hot * exp(-pow(f1 / (nucR * 0.42), 2.0)) * 0.28 * u_glow;
  col += membraneHi * nucRing * 0.22 * u_glow;

  // Audio beat excitation wave across the tissue.
  float beatWave = gAudioBeat * exp(-abs(length(p) - (1.0 - gAudioBeat) * 1.1) * 8.0);
  col += mix(membraneHi, hot, 0.5) * beatWave * (veinCore * 0.7 + body * 0.07);

  // Excitation wave from pointer / click.
  col += mix(membraneHi, hot, 0.5) * wavePulse * (veinCore * 0.95 + body * 0.1);
  col += membraneHi * pm * (vein * 0.36 + 0.06);

  col *= 1.0 - 0.34 * smoothstep(0.82, 1.6, length(p));
  return vec4(col, 1.0);
}
`
