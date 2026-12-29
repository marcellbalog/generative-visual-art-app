// Voltaic Tempest — a furious plasma discharge in the heart of a storm.
// A blinding plasma core spits crackling electric tendrils that snake and fork
// across lightning-lit cloud banks; forks peel away at random depths, sparks
// twinkle in the static charge, and the pointer pulls the arcs toward itself.
export const VOLTAIC_TEMPEST_SHADER = /* glsl */ `
vec4 renderEffect(vec2 uv, vec2 p) {
  float ang = gPhase * TAU;
  float sd = gSeed * 0.017 + 2.9;
  vec2 ptr = toDesign(gPointer);
  float r = length(p);
  float phi = atan(p.y, p.x);
  float pa = atan(ptr.y, ptr.x);
  float n = max(floor(u_arcs + 0.5), 1.0);
  float cr = max(0.085 * u_core * (1.0 + 0.06 * sin(ang * 2.0 + sd) + 0.1 * gAudioBass + 0.06 * gAudioBeat), 0.035);

  vec3 cDeep = pal(0.0);
  vec3 cHalo = pal(0.69);
  vec3 cMid = pal(0.56);
  vec3 cHot = mix(pal(0.94), vec3(1.0), 0.52);
  float flash = 1.0 + 0.5 * gAudioBeat + 0.3 * gAudioBass;

  // ---- Storm clouds ---------------------------------------------------------
  vec2 qc = p * 0.85 + vec2(sd * 0.7, sd * 0.4);
  vec2 w = vec2(
    fbm(qc * 0.9 + circ(ang, 0.35) + vec2(0.0, 1.7), 4),
    fbm(qc * 0.9 + vec2(5.2, 1.3) + circ(ang + 2.1, 0.35), 4)
  );
  vec2 qw = qc + w * (0.7 * u_turbulence);
  float cl1 = fbm(qw * 1.05 + circ(ang + 4.0, 0.25), 5);
  float cl2 = fbm(qw * 2.25 - w * 0.8 + vec2(7.7) + circ(ang + 1.0, 0.3), 4);
  float cl = smoothstep(-0.3, 0.55, cl1 * 0.9 + cl2 * 0.45);
  // Inner lightning light: clouds glow strongest around the discharge.
  float lit = exp(-r * 1.5) * (0.4 + 0.6 * smoothstep(-0.25, 0.6, cl2)) + 0.2 * exp(-r * 0.55);
  float bank = cl * (0.55 + 0.45 * smoothstep(-0.3, 0.5, cl1));
  vec3 cloudCol = mix(pal(0.045), pal(0.24 + 0.12 * cl1), cl * 0.9);
  cloudCol += pal(0.58 + 0.14 * cl2) * bank * lit * (0.44 + 0.32 * flash);
  cloudCol += pal(0.68) * pow(cl, 2.8) * (0.07 + 0.26 * lit) * flash;

  vec3 col = cDeep * 0.7 + cDeep * 0.35 * exp(-r * r * 0.55);
  col += cloudCol * u_clouds;
  col += pal(0.13) * 0.16 * exp(-r * 1.3);

  // ---- Electric tendrils ----------------------------------------------------
  float coreSum = 0.0;
  vec3 glowSum = vec3(0.0);
  float forkAmt = smoothstep(0.02, 0.3, u_crackle);
  for (int i = 0; i < 9; i++) {
    if (float(i) >= n) break;
    float fi = float(i);
    float hi = hash11(fi * 7.31 + sd);
    float base = (fi + 0.35 * (hi - 0.5)) * TAU / n + 0.25 * sin(ang + fi * 1.7 + sd) + sd * 0.4;
    base += 0.12 * gAudioMid * sin(ang * 2.0 + fi * 1.1);

    // Pointer acts as an electrode: tendrils bend toward its bearing.
    float daPtr = atan(sin(pa - base), cos(pa - base));
    float pull = daPtr * gInteraction * 0.5 * smoothstep(0.12, 0.6, length(ptr));

    float reachI = (0.72 + 0.5 * hi) * u_reach;
    float lat = 0.17 * sin(r * (4.6 + 0.7 * hi) - ang * 2.0 + fi * 2.1 + sd)
              + 0.085 * sin(r * (10.5 + 1.3 * fract(hi * 3.7)) + ang + fi * 4.3)
              + 0.045 * sin(r * 19.0 - ang * 3.0 + fi * 7.7 + sd)
              + 0.032 * sin(r * 33.0 + ang * 2.0 + fi * 9.1 + sd * 2.0)
              + 0.018 * sin(r * 57.0 - ang * 4.0 + fi * 3.1);
    lat *= u_turbulence * smoothstep(0.02, 0.34, r) * (0.45 + 0.55 * smoothstep(0.1, 0.6, r));
    float theta = base + pull + lat / max(r, 0.16);
    float d = abs(atan(sin(phi - theta), cos(phi - theta))) * r;

    float fade = (1.0 - smoothstep(reachI * 0.52, reachI * 1.12, r)) * smoothstep(0.015, 0.04, r);
    float flick = 0.56 + 0.44 * pow(0.5 + 0.5 * sin(ang * 4.0 + fi * 2.3 + sd), 0.65);
    float I = (0.55 + 0.55 * hi) * fade * flick * flash;
    float wk = (0.0052 + 0.0052 * hi) * (0.8 + 0.3 * u_reach) * (1.0 + 0.45 * gAudioBass + 0.35 * gAudioBeat);

    float line = exp(-pow(d / wk, 2.0));
    float core = exp(-pow(d / (wk * 0.45), 2.0));
    float midHalo = exp(-d / (wk * 2.6)) * 0.55;
    float wideHalo = exp(-d / (wk * 8.5)) * 0.3;
    coreSum += (line * 0.85 + core * 0.75) * I;
    glowSum += (cMid * midHalo + cHalo * wideHalo) * I;

    // Fork: a thinner branch peels off the trunk and crackles outward.
    if (forkAmt > 0.01) {
      float rF = 0.26 + 0.3 * fract(hi * 5.3 + fi * 0.37);
      float br = smoothstep(rF, rF + 0.24, r);
      float latB = 0.16 * sin(r * (7.1 + 1.2 * hi) + ang * 2.0 + fi * 3.3)
                 + 0.075 * sin(r * 15.2 - ang + fi * 5.1 + sd)
                 + 0.04 * sin(r * 30.0 + ang * 2.0 + fi * 8.3 + sd);
      latB *= u_turbulence * (0.4 + 0.6 * smoothstep(0.1, 0.7, r));
      float sideB = 1.0 - 2.0 * fract(hi * 2.17 + 0.3);
      float thetaB = theta + br * (latB + 0.24 * sideB) / max(r, 0.16);
      float dB = abs(atan(sin(phi - thetaB), cos(phi - thetaB))) * r;
      float fadeB = smoothstep(rF, rF + 0.3, r) * (1.0 - smoothstep(reachI * 0.6, reachI * 1.02, r));
      float IB = forkAmt * fadeB * (0.38 + 0.3 * hi) * (0.5 + 0.5 * flick) * flash;
      float wb = wk * 0.6;
      float lineB = exp(-pow(dB / wb, 2.0));
      float coreB = exp(-pow(dB / (wb * 0.45), 2.0));
      coreSum += (lineB * 0.8 + coreB * 0.6) * IB;
      glowSum += (cMid * exp(-dB / (wb * 2.6)) * 0.4 + cHalo * exp(-dB / (wb * 7.5)) * 0.22) * IB;
    }
  }

  col += cHot * coreSum * (0.92 + 0.25 * gAudioHigh);
  col += glowSum * u_glow * (1.45 + 0.35 * gAudioHigh + 0.25 * gAudioMid);

  // ---- Plasma core ----------------------------------------------------------
  float ca = atan(p.y, p.x);
  float coreHot = exp(-pow(r / (cr * 0.55), 2.0));
  float coreHalo = exp(-r / (cr * 2.3));
  float rim = exp(-pow((r - cr) * 46.0 / (0.5 + 0.5 * u_core), 2.0));
  float rimTex = 0.55 + 0.45 * sin(ca * 7.0 + r * 55.0 - ang * 6.0 + 2.0 * sin(ca * 3.0 + ang * 2.0));
  float corona = exp(-pow((r - cr * 1.55) / (cr * 0.7), 2.0))
               * pow(0.5 + 0.5 * sin(ca * 5.0 - r * 30.0 + ang * 5.0 + sd), 3.0);
  col += cMid * coreHalo * 0.5 * u_glow * (0.85 + 0.35 * gAudioBass + 0.3 * gAudioBeat);
  col += cHot * coreHot * (1.9 + 0.6 * gAudioBeat + 0.3 * gAudioBass);
  col += mix(cMid, cHot, 0.55) * rim * (0.45 + 0.55 * rimTex) * (0.95 + 0.55 * gAudioBeat) * u_glow;
  col += cHalo * corona * 0.75 * u_glow * (1.0 + 0.6 * gAudioHigh);

  // Beat shockwave crackling outward from the discharge.
  float beatR = cr + (1.0 - gAudioBeat) * 1.15 * u_reach;
  col += mix(cMid, cHot, 0.35) * gAudioBeat * exp(-pow((r - beatR) * 6.0, 2.0)) * 0.32;

  // ---- Static sparks --------------------------------------------------------
  vec2 sp = uv * vec2(gAspect, 1.0) * 120.0 + vec2(sd * 5.0);
  vec2 sc = floor(sp);
  vec2 sf = fract(sp) - 0.5;
  float sh = hash21(sc + 1.3);
  vec2 so = (hash22(sc * 1.9 + 2.7) - 0.5) * 0.7;
  float spark = smoothstep(0.085, 0.0, length(sf - so)) * step(0.9, sh);
  float stw = 0.5 + 0.5 * sin(ang * 4.0 + sh * 60.0);
  col += cMid * spark * stw * stw * (0.3 + 0.85 * gAudioHigh) * exp(-r * 0.75) * (0.5 + 0.5 * flash);

  // ---- Interaction ----------------------------------------------------------
  vec2 pd = p - ptr;
  float pd2 = dot(pd, pd);
  col += cMid * exp(-pd2 * 10.0) * gInteraction * 0.3 * u_glow;
  col += cHot * exp(-pd2 * 85.0) * gInteraction * (0.8 + 0.4 * gAudioBeat);
  col += cHot * pulseRing(p, 1.15, 0.055) * 0.7;
  col += cMid * pulseRing(p, 0.9, 0.24) * 0.28;

  col *= 1.0 - 0.3 * smoothstep(0.85, 1.65, r);
  return vec4(col, 1.0);
}
`
