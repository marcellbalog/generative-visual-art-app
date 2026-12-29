// Prism Cathedral — a shattered nave of dichroic glass. Each Voronoi shard is
// a tilted prism that breaks the light into a travelling spectral gradient,
// laced with glowing seams, diamond glints and volumetric god rays pouring
// from a blazing rose-window starburst at the centre.
export const PRISM_CATHEDRAL_SHADER = /* glsl */ `
// One Voronoi cell lookup: distances, local vector from the cell centre to the
// pixel, and the cell's lattice id.
void prismCell(vec2 x, out float f1, out float f2, out vec2 lf, out vec2 cid) {
  vec2 n = floor(x);
  vec2 f = fract(x);
  f1 = 9.0;
  f2 = 9.0;
  lf = vec2(0.0);
  cid = vec2(0.0);
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 o = 0.15 + 0.7 * hash22(n + g);
      vec2 r = g + o - f;
      float d = dot(r, r);
      if (d < f1) {
        f2 = f1;
        f1 = d;
        lf = -r;
        cid = n + g;
      } else if (d < f2) {
        f2 = d;
      }
    }
  }
  f1 = sqrt(f1);
  f2 = sqrt(f2);
}

vec4 renderEffect(vec2 uv, vec2 p) {
  float ang = gPhase * TAU;
  float sd = gSeed * 0.021 + 3.7;
  vec2 ptr = toDesign(gPointer);
  float scale = max(u_scale, 0.3);
  float flowTurns = floor(u_flow + 0.5);
  float r = length(p);
  float a = atan(p.y, p.x);
  vec3 cHot = mix(pal(0.95), vec3(1.0), 0.6);
  vec3 rayCol = mix(pal(0.84), pal(0.985), 0.5);

  // Slowly turning refraction direction (one whole turn per loop).
  vec2 ldir = vec2(cos(ang + sd), sin(ang + sd));

  // ---- Far layer: out-of-focus shards deep inside the nave -------------------
  vec2 qf = rot(0.05 * sin(ang + sd)) * (p * (scale * 1.05) + vec2(sd * 0.8, sd * 0.3));
  float f1f, f2f;
  vec2 lff, cidf;
  prismCell(qf, f1f, f2f, lff, cidf);
  float rndf = hash21(cidf * 1.7 + 2.1);
  vec2 tiltf = normalize(hash22(cidf * 2.3 + 1.7) - 0.5 + vec2(1e-4, 2e-4));
  float gradF = clamp(0.5 + dot(lff, tiltf) * 1.15, 0.0, 1.0);
  vec3 col = pal(0.0) * 0.9 + pal(0.14 + 0.13 * rndf) * (0.08 + 0.5 * gradF * gradF) * 0.42;
  col += pal(0.36 + 0.14 * rndf) * smoothstep(0.06, 0.0, f2f - f1f) * 0.14;

  // ---- God rays streaming out from the central light -------------------------
  float ray1 = 0.5 + 0.5 * sin(a * 11.0 + 1.7 * sin(a * 3.0 - ang + sd) + ang * 2.0 + sd);
  float ray2 = 0.5 + 0.5 * sin(a * 23.0 - 2.0 * sin(a * 5.0 + ang + sd) - ang * 3.0 + 1.7);
  float rayEnv = exp(-r * (1.35 - 0.2 * gAudioBass)) * smoothstep(0.06, 0.42, r)
               * (0.72 + 0.28 * sin(ang * 2.0 + a * 4.0));
  float rayI = u_rays * (0.34 + 0.1 * gAudioBass + 0.16 * gAudioBeat);
  col += rayCol * (pow(ray1, 3.2) * 0.85 + pow(ray2, 4.0) * 0.4) * rayEnv * rayI;

  // ---- Main shard layer ------------------------------------------------------
  vec2 q = p * (scale * 2.55) + vec2(sd, -sd * 0.6);
  q += 0.05 * vec2(sin(q.y * 1.7 + ang + sd), cos(q.x * 1.5 - ang + sd));
  float f1, f2;
  vec2 lf, cid;
  prismCell(q, f1, f2, lf, cid);
  float edge = f2 - f1;
  float rnd = hash21(cid * 1.37 + sd * 3.1);
  vec2 tilt = normalize(hash22(cid * 1.93 + 5.9) - 0.5 + vec2(1e-4, 2e-4));

  // Dispersion: each facet sweeps through the spectrum along the light axis
  // plus its own private tilt, travelling with the colour flow.
  float spec = clamp(0.5 + 0.9 * dot(lf, ldir) + 0.55 * dot(lf, tilt), 0.0, 1.0);
  float wave = 0.5 + 0.5 * sin(spec * 6.2832 * 1.35 + rnd * 6.2832 + flowTurns * ang + 1.9 * dot(lf, tilt));
  vec3 glass = pal(clamp(0.24 + 0.62 * wave, 0.0, 1.0));

  // Facet shading: one side of every shard catches the light, the other sinks
  // into stained-glass shadow.
  float face = clamp(0.5 + 1.25 * dot(lf, tilt), 0.0, 1.0);
  float shade = (0.07 + 0.95 * pow(face, 1.9)) * (0.68 + 0.55 * smoothstep(0.0, 0.75, spec));
  float inner = smoothstep(0.0, 0.075, edge);
  vec3 cellCol = glass * shade * (0.66 + 0.16 * gAudioMid) * (0.24 + 0.76 * inner);
  // Internal caustic: the brightest spectral band glows inside the glass.
  float caustic = pow(clamp(wave, 0.0, 1.0), 5.0);
  cellCol += mix(glass, vec3(1.0), 0.45) * caustic * 0.22 * inner * (0.7 + 0.3 * sin(ang * 2.0 + rnd * 12.0));
  // Facet mirror glint near the bright corner.
  float corner = smoothstep(0.58, 1.0, face) * smoothstep(0.52, 1.0, wave);
  cellCol += pow(corner, 3.0) * mix(glass, vec3(1.0), 0.55) * 0.5 * (0.65 + 0.35 * sin(ang * 2.0 + rnd * 20.0));

  // Diamond sparkles: a tiny star glint somewhere on each shard.
  vec2 gp = (hash22(cid * 3.31 + 9.1) - 0.5) * 0.52;
  vec2 gd = lf - gp;
  float gtw = pow(0.5 + 0.5 * sin(ang * 3.0 + rnd * 50.0 + sd), 4.0);
  float glint = exp(-dot(gd, gd) * 900.0) * gtw;
  float flare = (exp(-abs(gd.x) * 150.0) * exp(-abs(gd.y) * 24.0)
               + exp(-abs(gd.y) * 150.0) * exp(-abs(gd.x) * 24.0)) * gtw;
  cellCol += cHot * (glint * 1.7 + flare * 0.55) * inner * u_sparkle * (0.8 + 0.65 * gAudioHigh + 0.45 * gAudioBeat);

  // Composite the glass over the luminous background; the dark bevel frames
  // every shard like lead came in a stained-glass window.
  float cover = smoothstep(0.0, 0.05, edge);
  float leadMask = smoothstep(0.0, 0.07, edge);
  col = mix(col, col * (0.22 + 0.4 * leadMask) + cellCol, cover);
  // A faint reflection of the rays on the glass surface.
  col += rayCol * (pow(ray1, 4.0) * rayEnv) * 0.15 * u_rays * cover;

  // Luminous seams between the shards.
  float coreLine = smoothstep(0.02, 0.0, edge);
  float seamGlow = exp(-edge * 30.0);
  float seamFlick = 0.78 + 0.22 * sin(ang * 2.0 + rnd * 18.0);
  vec3 seamCol = mix(pal(0.7), cHot, 0.35);
  col += seamCol * coreLine * seamFlick * (0.72 + 0.3 * gAudioBeat + 0.2 * gAudioHigh) * u_seams;
  col += pal(0.6) * seamGlow * 0.15 * u_seams * (0.7 + 0.3 * wave);

  // ---- Rose-window starburst -------------------------------------------------
  float glow = exp(-r * 6.2) * (0.85 + 0.25 * gAudioBass);
  float hot = exp(-r * r * 360.0);
  col += rayCol * glow * 0.3 * u_glow;
  col += cHot * hot * (1.35 + 0.45 * gAudioBeat) * u_glow;
  vec2 ax = p;
  vec2 dg = rot(PI * 0.25) * p;
  float spikeH = exp(-abs(ax.y) * 95.0) * exp(-abs(ax.x) * 3.2);
  float spikeV = exp(-abs(ax.x) * 95.0) * exp(-abs(ax.y) * 5.5);
  float spikeD = exp(-abs(dg.y) * 120.0) * exp(-abs(dg.x) * 7.0)
               + exp(-abs(dg.x) * 120.0) * exp(-abs(dg.y) * 9.0);
  float spikes = (spikeH * 1.3 + spikeV * 0.8 + spikeD * 0.42) * (0.82 + 0.18 * sin(ang * 2.0 + 1.0));
  col += mix(rayCol, vec3(1.0), 0.45) * spikes * 0.62 * u_glow * (1.0 + 0.35 * gAudioBeat);

  // Beat shockwave ring racing through the glass.
  float beatR = (1.0 - gAudioBeat) * 1.2;
  col += rayCol * gAudioBeat * exp(-pow((r - beatR) * 7.0, 2.0)) * 0.24;

  // ---- Interaction -----------------------------------------------------------
  vec2 pdv = p - ptr;
  float pd = length(pdv);
  col += mix(pal(0.86), vec3(1.0), 0.5) * exp(-pd * 3.2) * gInteraction * 0.36;
  col += cHot * exp(-pd * pd * 60.0) * gInteraction * 0.55;
  col += cHot * pulseRing(p, 1.15, 0.06) * 0.8;
  col += pal(0.7) * pulseRing(p, 0.9, 0.22) * 0.3;

  col *= 1.0 - 0.3 * smoothstep(0.88, 1.72, r);
  return vec4(col, 1.0);
}
`
