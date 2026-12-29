// Tidal Interference — coherent wave sources arranged on a symmetric ring,
// summed into an interference field whose iso-lines glow like caustic filaments
// over deep water. Field B adds a subtle second contour family for moiré crossings.
export const TIDAL_INTERFERENCE_SHADER = /* glsl */ `
vec4 renderEffect(vec2 uv, vec2 p) {
  float ang = gPhase * TAU;
  float sd = gSeed * 0.023 + 1.1;
  vec2 ptr = toDesign(gPointer);
  float n = max(floor(u_sources + 0.5), 1.0);
  float r = length(p);
  // Audio: bass stretches the waves (frequency modulation) for a breathing interference field.
  float audioFreq = u_frequency * (1.0 + 0.13 * gAudioBass + 0.05 * gAudioMid);

  // Space gently breathes around the centre.
  float wa = u_warp * 0.16 * sin(r * 3.2 - ang + sd) * (0.35 + 0.65 * r);
  vec2 q = p * (1.0 + wa);
  q = rot(0.1 * sin(ang + sd) + sd * 0.15) * q;

  float fieldA = 0.0;
  float fieldB = 0.0;
  for (int i = 0; i < 9; i++) {
    if (float(i) >= n) break;
    float fi = float(i);
    float a = fi * TAU / n + 0.16 * sin(ang + fi * 0.8) + sd * 0.2;
    vec2 src = vec2(cos(a), sin(a)) * u_radius * (1.0 + 0.07 * sin(ang * 2.0 + fi));
    float d = length(q - src);
    fieldA += cos(d * audioFreq - ang * 2.0 + fi * 1.9 + sd);
    fieldB += sin(d * audioFreq * 0.62 + ang * 1.0 + fi * 2.3 - sd);
  }
  fieldA /= n;
  fieldB /= n;

  // Central circular wave.
  fieldA += u_centerMix * cos(r * audioFreq * 1.18 - ang * 3.0 + sd);
  fieldB += u_centerMix * 0.7 * sin(r * audioFreq * 0.72 + ang * 2.0 - sd);

  // Pointer behaves like an extra travelling wave source.
  float pd = length(p - ptr);
  fieldA += cos(pd * audioFreq * 1.25 - ang * 4.0 + sd) * exp(-pd * 0.55) * gInteraction * 0.7;
  fieldB += sin(pd * audioFreq * 0.8 + ang * 2.0) * exp(-pd * 0.45) * gInteraction * 0.45;

  float normA = 1.0 + u_centerMix * 0.9 + gInteraction * 0.35;
  fieldA /= normA;
  fieldB /= normA;

  float v = clamp(fieldA * 0.5 + 0.5, 0.0, 1.0);
  float vB = clamp(fieldB * 0.5 + 0.5, 0.0, 1.0);
  float sharp = clamp(u_sharpness, 0.3, 2.0);
  float lines = max(floor(u_lines + 0.5), 1.0);

  // Primary caustic filaments = iso-lines of field A (thin, crisp, gently breathing).
  float cA = fieldA * lines + sd * 1.3;
  float fA = abs(fract(cA) - 0.5);
  float wA = 0.032 + 0.016 * (0.5 + 0.5 * sin(cA * 1.3 + ang + sd));
  float lineA = smoothstep(wA, 0.0, fA);
  float haloA = exp(-fA / (wA * 4.2));
  // Secondary crossing family from field B → moiré / caustic crossings.
  float cB = fieldB * lines * 0.62 + 0.5;
  float fB = abs(fract(cB) - 0.5);
  float lineB = smoothstep(0.026, 0.0, fB);
  float haloB = exp(-fB / 0.12);

  float lobe = pow(v, mix(1.5, 3.2, clamp(sharp * 0.5, 0.0, 1.0)));
  float anti = pow(1.0 - v, 3.0);
  float crossing = pow(clamp(v * vB * 1.9, 0.0, 1.0), 3.0);

  // Deep tidal water base.
  vec3 col = mix(pal(0.0) * 0.92, pal(0.1), exp(-r * r * 0.85));
  col += pal(0.14 + 0.12 * v) * (0.06 + 0.32 * exp(-pow((v - 0.55) * 2.6, 2.0)));
  col += pal(0.4 + 0.2 * vB) * lobe * 0.2;
  col += pal(0.8) * crossing * 0.2 * sharp;
  col += pal(0.22) * anti * 0.07;

  // Glowing filaments.
  col += pal(0.48 + 0.26 * vB) * haloA * 0.2 * sharp;
  col += pal(0.78 + 0.1 * v) * lineA * (0.6 + 0.32 * gAudioHigh);
  col += mix(pal(0.95), vec3(1.0), 0.4) * smoothstep(wA * 0.36, 0.0, fA) * 0.34;
  col += pal(0.64) * haloB * 0.09;
  col += pal(0.76) * lineB * 0.15;

  // Quiet pool of light at the centre.
  col += pal(0.78) * exp(-r * 5.0) * 0.13;
  // Audio beat ring expands across the tidal field.
  float beatR = gAudioBeat * exp(-abs(r - (1.0 - gAudioBeat) * 1.05) * 8.0);
  col += mix(pal(0.85), vec3(1.0), 0.3) * beatR * 0.5;
  col += pal(0.8) * gAudioBeat * exp(-r * 3.2) * 0.22;

  // Interaction.
  col += mix(pal(0.8), vec3(1.0), 0.4) * exp(-pd * 5.0) * gInteraction * 0.14;
  col += mix(pal(0.92), vec3(1.0), 0.4) * pulseRing(p, 1.15, 0.06) * 0.55;
  col += pal(0.58) * pulseRing(p, 0.86, 0.22) * 0.2;

  col *= 1.0 - 0.3 * smoothstep(0.82, 1.5, length(p));
  return vec4(col, 1.0);
}
`
