// Chromatic Current — luminous silk ribbons following the streamlines of a
// domain-warped flow field. Each ribbon is shaded across its width (violet flank →
// cyan flank → white-hot core) and wrapped in a soft halo. Deep indigo negative space.
export const CHROMATIC_CURRENT_SHADER = /* glsl */ `
vec4 renderEffect(vec2 uv, vec2 p) {
  float ang = gPhase * TAU;
  float sd = gSeed * 0.0173 + 1.7;
  vec2 ptr = toDesign(gPointer);
  float pdist = length(p - ptr);
  float pm = exp(-pdist * pdist * 4.0) * gInteraction;

  // Deep indigo backdrop with a soft violet/teal wash behind the current.
  vec3 col = mix(pal(0.0), pal(0.13), smoothstep(1.65, 0.0, length(p * vec2(0.72, 1.25)))) * 0.68;
  col += pal(0.26) * 0.08 * smoothstep(1.25, 0.0, length(p - vec2(0.22, 0.05)));

  // Pointer gently bends the current around itself.
  vec2 pw = p + (p - ptr) * 0.3 * pm;

  // Rotated, stretched flow frame → ribbons sweep diagonally.
  vec2 q = rot(-0.52 + 0.05 * sin(ang + sd)) * pw;
  q *= vec2(0.74, 1.28) * u_scale;
  vec2 base = q + vec2(sd, sd * 0.37);

  // Smooth domain warping at two scales, evolving seamlessly over the loop.
  vec2 w1 = vec2(
    fbm(base * 0.7 + circ(ang, 0.34), 3),
    fbm(base * 0.7 + vec2(4.6, -3.1) + circ(ang + 2.1, 0.34), 3)
  );
  vec2 qw = base + w1 * (0.92 + 0.72 * u_distortion) * (0.65 + 0.35 * u_flow);
  vec2 w2 = vec2(
    fbm(qw * 1.7 + vec2(9.1, 2.3) + circ(ang + 3.6, 0.3), 3),
    fbm(qw * 1.7 + vec2(21.4, 7.7) + circ(ang + 0.7, 0.3), 3)
  );
  qw += w2 * 0.3 * u_distortion;

  // Stream function: diagonal drift + warped noise creates long meandering streamlines.
  float F = qw.y * 0.62 + 0.82 * fbm(qw * 0.72 + vec2(3.3, 1.4) + circ(ang + 2.6, 0.28), 4);
  F += 0.2 * sin(qw.x * 0.8 + ang + sd) * u_flow;

  // Audio: bass pushes the streamlines into a deeper groove, mids bend their flow.
  F += gAudioBass * 0.085 * sin(qw.x * 0.65 + qw.y * 1.05 + ang) + gAudioMid * 0.035 * sin(qw.y * 1.9 - ang + qw.x * 0.4);

  // River envelope: leaves dark negative space toward the corners.
  float env = 1.0 - smoothstep(0.42, 1.22, abs(qw.y + 0.32 * w1.x - 0.08));
  env = 0.06 + 0.94 * env;

  float bands = max(floor(u_ribbons + 0.5), 1.0);
  float u = F * bands + sd * 1.7;
  float sd1 = fract(u + 0.5) - 0.5;
  float ad = abs(sd1);
  float w = u_thickness * (0.78 + 0.44 * (0.5 + 0.5 * sin(qw.x * 1.6 + qw.y * 0.9 + ang + sd)));

  float inner = smoothstep(w * 1.75, 0.0, ad);
  float core = exp(-pow(ad / w, 2.0) * 1.15);
  float hotCore = exp(-pow(ad / (w * 0.4), 2.0));
  float halo = exp(-ad / (w * 2.3 + 0.012));
  float farGlow = exp(-ad / (w * 6.5 + 0.04));
  float edge = exp(-pow((ad - w * 1.42) / (w * 0.42), 2.0));

  // Colour flows along the ribbon like ink in water.
  float tone = clamp(
    0.5 + 0.4 * sin(qw.x * 0.5 - qw.y * 0.8 + sd * 3.0 + ang) + 0.26 * w2.x + 0.14 * (F - qw.y * 0.62),
    0.0,
    1.0
  );
  vec3 cLeft = pal(0.42 + 0.32 * tone);
  vec3 cRight = pal(0.66 + 0.32 * (1.0 - tone));
  vec3 ribbonCol = mix(cLeft, cRight, smoothstep(-w * 1.5, w * 1.5, sd1));
  vec3 hot = mix(pal(0.93), vec3(1.0), 0.55);
  float energy = 0.82 + 0.32 * u_glow + 0.4 * gAudioLevel;

  col += ribbonCol * inner * 0.46 * env * energy;
  col += ribbonCol * core * 1.45 * env * energy;
  col += cRight * smoothstep(w * 1.4, 0.0, ad) * smoothstep(-w * 1.2, w * 1.2, sd1) * 0.4 * env;
  col += hot * hotCore * (1.0 + 0.55 * gAudioHigh + 0.35 * gAudioBeat) * env;
  col += pal(0.64 + 0.2 * tone) * halo * (0.58 + 0.4 * gAudioMid) * u_glow * env;
  col += cLeft * farGlow * 0.4 * u_glow * env;
  col += mix(cRight, hot, 0.45) * edge * 0.38 * env;

  // Fine secondary filaments weaving between the ribbons.
  float u2 = F * bands * 1.5 + 0.37 + sd * 2.1 + 1.1 * fbm(qw * 1.15 + circ(ang + 1.0, 0.3), 3);
  float sd2 = fract(u2 + 0.5) - 0.5;
  float thin = exp(-pow(sd2 / (0.026 + 0.02 * u_fineDetail), 2.0)) * env * u_fineDetail;
  col += pal(0.68 + 0.22 * tone) * thin * 0.5 * u_glow;

  // Faint drifting dust motes catching the current light.
  vec2 gp = uv * vec2(gAspect, 1.0) * 60.0;
  vec2 gc = floor(gp);
  vec2 gf = fract(gp) - 0.5;
  float rnd = hash21(gc + sd * 11.0);
  vec2 goff = (hash22(gc + 2.0) - 0.5) * 0.7;
  float glint = step(0.9, rnd) * smoothstep(0.1, 0.0, length(gf - goff)) * (0.5 + 0.5 * sin(ang * 2.0 + rnd * 40.0));
  col += pal(0.9) * glint * 0.32 * (0.25 + 0.75 * env) * u_fineDetail;

  // Audio beat ring radiating from the centre + extra hot-core flash.
  float beatRing = gAudioBeat * exp(-abs(length(p) - (1.0 - gAudioBeat) * 1.1) * 9.0);
  col += hot * beatRing * 0.34 + cRight * gAudioBeat * 0.08;

  // Interaction.
  col += mix(pal(0.72), pal(0.95), 0.5) * pm * 0.18;
  col += hot * pulseRing(p, 1.0, 0.085) * 0.65;
  col += cRight * pulseRing(p, 0.72, 0.22) * 0.22;

  // Soft corner falloff.
  col *= 1.0 - 0.2 * smoothstep(0.8, 1.55, length(p * vec2(0.9, 1.15)));
  return vec4(col, 1.0);
}
`
