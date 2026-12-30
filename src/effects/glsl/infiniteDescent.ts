// Infinite Descent — an endless fall through a self-similar stained-glass
// cathedral. The view is log-polar: radial distance is measured in "levels" of
// a fixed scale factor S, and every level tiles the same sequence of Gothic
// bays around the vanishing point. Zooming by whole levels per loop therefore
// loops seamlessly while the architecture rushes outward forever. Each bay has
// a pointed arch, leaded glass panes, a rose medallion, an apex oculus and
// fluted stone columns, backed by a blazing core, anamorphic flare and drifting
// light motes. Click to pulse the singularity and nudge the view.
export const INFINITE_DESCENT_SHADER = /* glsl */ `
vec4 renderEffect(vec2 uv, vec2 p) {
  float ang = gPhase * TAU;
  float sd = gSeed * 0.017 + 2.9;
  vec2 ptr = toDesign(gPointer);

  float N = clamp(floor(u_bays + 0.5), 5.0, 14.0);
  float speed = max(floor(u_speed + 0.5), 1.0);
  float twist = floor(u_twist + 0.5);
  float roll = floor(u_spin + 0.5);
  float flow = max(floor(u_glass + 0.5), 0.0);
  float fit = 1.0 / max(gAspect, 1.0);
  float S = 2.2;
  float lnS = log(S);

  // ---- Camera: drifting vanishing point, rolling view, pointer steering --------
  vec2 c = ptr * 0.12 * gInteraction;
  c += fit * vec2(0.022 * sin(ang + sd), 0.016 * cos(ang * 2.0 + 1.1));
  c += (gPulsePos - ptr) * 0.055 * gPulse;
  float rollA = ang * roll + 0.035 * sin(ang * 2.0 + sd) * gInteraction;
  vec2 q = rot(-rollA) * (p - c);
  float r = length(q);
  float a = atan(q.y, q.x);

  // Whole cathedral levels per loop; bass and clicks gently surge the fall.
  float zoom = gPhase * speed
             + 0.2 * gAudioBass
             + 0.1 * gAudioBeat * sin(ang * 2.0 + 0.5)
             + 0.18 * gPulse * gPulse;
  float L = log(max(r, 1e-5)) / lnS;
  float u = L - zoom;
  float v = fract(u);
  // Tile ids repeat every 'speed' levels, so the loop boundary is invisible.
  float lv = mod(floor(u), speed);
  float tileAspect = lnS * N / PI; // bay height / half bay width
  float A = tileAspect;
  float Y = v * A;

  // Bays around the axis, with a spiral twist of whole bays per level.
  float bayCoord = a * (N / TAU) + u * twist;
  float bx = fract(bayCoord) * 2.0 - 1.0;
  float ax = abs(bx);

  // ---- Palette / gold ---------------------------------------------------------
  vec3 gold = mix(pal(0.6), pal(0.88), 0.45) * u_glow * (1.0 + 0.16 * gAudioHigh + 0.1 * gAudioBeat);
  vec3 hot = mix(pal(0.96), vec3(1.0), 0.5);
  vec3 deep = pal(0.02) * 0.65;
  float phase = hash11(lv * 3.17 + sd * 1.7 + 4.1);

  // ---- Geometry of a Gothic bay -------------------------------------------------
  float Yb = 0.055 * A;
  float Ys = 0.56 * A;
  float Ya = 0.94 * A;
  float w0 = 0.80;
  float Rarc = 1.35 * w0;
  float h0 = sqrt(max(2.0 * Rarc * w0 - w0 * w0, 1e-4));
  float kk = (Y - Ys) * (h0 / max(Ya - Ys, 1e-3));
  float xArch = w0 - Rarc + sqrt(max(Rarc * Rarc - kk * kk, 0.0));
  float lim = (Y >= Ys) ? xArch : w0;
  float dArch = lim - ax;
  float inY = smoothstep(Yb - 0.008, Yb + 0.018, Y) * smoothstep(Ya + 0.012, Ya - 0.012, Y);
  float inside = smoothstep(-0.02, 0.022, dArch) * inY;

  // ---- Stone fabric, fluted columns and moldings -------------------------------
  float grain = fbm(vec2(bx * 3.6 + lv * 1.9, Y * 2.7 + sd * 1.3), 3);
  vec3 stone = mix(pal(0.01) + pal(0.04), pal(0.09), 0.22 + 0.5 * grain) * (0.55 + 0.6 * smoothstep(1.0, 0.05, ax));
  stone += pal(0.22) * 0.07 * smoothstep(0.42, 0.82, grain);
  // Columns along the bay boundaries.
  float colZone = smoothstep(0.82, 0.9, ax);
  float flute = 0.72 + 0.28 * cos((ax - 0.9) * 76.0 + 0.4);
  stone += pal(0.3) * 0.13 * colZone * flute * smoothstep(0.05, 0.4, grain);
  stone *= 0.8 + 0.24 * colZone;
  // Column capitals at the springing line and plinth blocks at the sill.
  float capital = exp(-pow((Y - Ys + 0.015) / 0.04, 2.0)) * smoothstep(0.76, 0.9, ax);
  float plinth = exp(-pow((Y - Yb + 0.01) / 0.035, 2.0)) * smoothstep(0.78, 0.9, ax);
  stone += gold * (capital * 0.3 + plinth * 0.22);

  // ---- Leaded stained glass ------------------------------------------------------
  float flowPhase = TAU * (phase + flow * gPhase);
  float tG = 0.44 + 0.24 * sin(flowPhase + 0.85 * Y + 0.65 * sin(1.6 * bx + phase * 5.0) - 0.9 * bx * bx);
  tG += 0.06 * sin(0.5 * Y - 1.2 * bx + phase * 9.0);
  // Diamond quarry lattice.
  vec2 dg = vec2(bx * 2.3 + Y * 1.9, bx * 2.3 - Y * 1.9) + vec2(lv * 1.3, phase * 4.0);
  vec2 di = floor(dg);
  vec2 df = fract(dg) - 0.5;
  float paneHash = hash21(di + vec2(phase * 17.0, lv * 5.0));
  tG += (paneHash - 0.5) * 0.13;
  float ld = min(0.5 - abs(df.x), 0.5 - abs(df.y));
  float lead = smoothstep(0.085, 0.028, ld);
  vec3 glass = pal(clamp(tG, 0.1, 0.9));
  // Rich pane-local tint and backlight: brighter toward the rose and the sill.
  glass *= 0.45 + 0.42 * paneHash;
  glass *= 0.86 + 0.32 * exp(-pow((Y - 0.28 * A) / (0.45 * A), 2.0));
  glass *= u_glow * (1.0 + 0.14 * gAudioMid + 0.1 * gAudioBeat);
  glass = mix(glass, deep, lead * 0.8);

  // Vertical mullions dividing the lower lancets.
  float mull = exp(-pow((ax - 0.29) / 0.024, 2.0)) + exp(-pow((ax - 0.58) / 0.024, 2.0));
  mull += exp(-pow(bx / 0.026, 2.0)) * smoothstep(Ys - 0.04, Ys + 0.16, Y);
  vec3 mullCol = mix(pal(0.03) * 0.7, gold, 0.36) * 0.8;
  glass = mix(glass, mullCol, clamp(mull, 0.0, 1.0) * 0.82 * inside);

  // ---- Rose medallion in the lower window ----------------------------------------
  float Rm = min(0.3 * A, 0.52);
  vec2 rc = vec2(0.0, Yb + Rm + 0.022 * A);
  vec2 rq = vec2(bx, Y - rc.y);
  float rr = length(rq);
  float inRose = smoothstep(Rm + 0.02, Rm - 0.02, rr);
  if (inRose > 0.001) {
    float ma = atan(rq.y, rq.x) + ang * 1.0 + flowPhase * 0.25;
    float rf = clamp(rr / Rm, 0.0, 1.0);
    float petals = 0.5 + 0.5 * cos(ma * 8.0 + 2.4 * sin(rf * PI * 2.0 + phase * 5.0));
    float roseT = clamp(tG + 0.1 + 0.13 * sin(ma * 8.0 - phase * 7.0), 0.08, 0.9);
    vec3 rose = pal(roseT) * (0.5 + 0.42 * petals) * u_glow * (1.0 + 0.16 * gAudioMid + 0.12 * gAudioBeat);
    rose = mix(rose, deep, smoothstep(0.52, 0.12, petals) * 0.42);
    // Petal ribs and central boss.
    float ribs = pow(0.5 + 0.5 * cos(ma * 8.0 + 2.4 * sin(rf * PI * 2.0 + phase * 5.0)), 12.0);
    rose += gold * ribs * 0.28 * rf;
    rose += hot * exp(-pow(rf / 0.22, 2.0)) * (0.55 + 0.25 * gAudioBeat);
    // Concentric ring tracery.
    float ring1 = exp(-pow((rr - Rm * 0.64) / (0.028 * Rm + 0.01), 2.0));
    float ring2 = exp(-pow((rr - Rm * 0.92) / (0.03 * Rm + 0.01), 2.0));
    rose = mix(rose, mullCol, clamp(ring1, 0.0, 1.0) * 0.8);
    rose += gold * ring2 * 0.34;
    glass = mix(glass, rose, inRose);
  }
  float roseRing = exp(-pow((rr - Rm) / (0.022 * A + 0.015), 2.0));
  glass += gold * roseRing * 0.52 * inY;

  // ---- Apex oculus inside the pointed head ----------------------------------------
  float Yo = Ys + 0.46 * (Ya - Ys);
  float Ro = 0.235;
  vec2 oq = vec2(bx, Y - Yo);
  float ro = length(oq);
  float inOc = smoothstep(Ro + 0.018, Ro - 0.018, ro);
  if (inOc > 0.001) {
    float oa = atan(oq.y, oq.x) - ang * 1.0 + phase * 3.0;
    float of = clamp(ro / Ro, 0.0, 1.0);
    float spokes = pow(0.5 + 0.5 * cos(oa * 6.0 + phase * 4.0), 10.0);
    vec3 oc = pal(clamp(tG + 0.14 + 0.1 * sin(oa * 6.0), 0.08, 0.9)) * (0.55 + 0.32 * of) * u_glow;
    oc = mix(oc, deep, smoothstep(0.17, 0.05, abs(sin(oa * 3.0 + phase * 2.0))) * 0.45);
    oc += gold * spokes * 0.32 * of;
    oc += hot * exp(-pow(of / 0.28, 2.0)) * (0.5 + 0.2 * gAudioBeat);
    glass = mix(glass, oc, inOc);
  }
  float ocRing = exp(-pow((ro - Ro) / 0.028, 2.0));
  glass += gold * ocRing * 0.48 * inY;

  // ---- Composite bay -----------------------------------------------------------------
  vec3 bayCol = mix(stone, glass, inside);
  // Inner and outer archivolt moldings, glowing softly.
  float frame1 = exp(-pow(dArch / 0.046, 2.0)) * inY;
  float frame2 = exp(-pow((dArch + 0.105) / 0.03, 2.0)) * inY * smoothstep(Ys - 0.02, Ys + 0.06, Y);
  float sill = exp(-pow((Y - (Yb - 0.012)) / 0.03, 2.0)) * smoothstep(0.86, 0.74, ax);
  bayCol += gold * (frame1 * 0.62 + frame2 * 0.32 + sill * 0.32);
  bayCol *= 1.0 - 0.34 * exp(-pow(dArch / 0.14, 2.0)) * (1.0 - inside); // contact shadow outside arch

  // Transom rings and engaged shafts at every tile boundary.
  float yEdge = min(Y, A - Y);
  float ring1 = exp(-pow((yEdge - 0.016 * A) / 0.014, 2.0));
  float ring2 = exp(-pow((yEdge - 0.044 * A) / 0.011, 2.0));
  bayCol = mix(bayCol, bayCol * 0.42, exp(-pow(yEdge / 0.08, 2.0)));
  bayCol += gold * (ring1 * 0.52 + ring2 * 0.28);
  // Tiny gold studs along the spandrel between window head and transom.
  vec2 stc = vec2(bx * 2.0 + 0.5, (Y - Ya * 0.45) * 2.4);
  float stud = exp(-dot(fract(stc) - 0.5, fract(stc) - 0.5) * 55.0) * (1.0 - inside) * smoothstep(Ya - 0.02, Ya + 0.08, Y) * smoothstep(0.3, 0.8, ax) * 0.22;
  bayCol += gold * stud;

  // ---- Core fade, singularity, flare ------------------------------------------------
  float F = smoothstep(0.014, 0.085, r);
  vec3 col = bayCol * F;

  float coreK = u_core * (1.0 + 0.14 * gAudioBass + 0.28 * gAudioBeat + 0.45 * gPulse);
  // Swirling veil of light wrapped around the throat of the descent.
  float swirlA = a * (N * 0.5) + 13.0 * log(r + 0.06) + ang * 2.0;
  float swirl = pow(0.5 + 0.5 * sin(swirlA + 1.8 * sin(a * 2.0 - ang + 0.7)), 4.0);
  col += mix(pal(0.45), pal(0.8), 0.45) * swirl * exp(-r * 6.5) * 0.28 * coreK;
  col += pal(0.5) * exp(-r * 3.6) * 0.2 * coreK;
  col += hot * exp(-r * r * 190.0) * 1.75 * coreK;
  col += hot * exp(-r * 16.0) * 0.28 * coreK;
  // Anamorphic lens flare along the rolled horizontal axis.
  float flare = exp(-abs(q.y) * 115.0) * exp(-abs(q.x) * 2.5)
              + 0.42 * exp(-abs(q.x) * 160.0) * exp(-abs(q.y) * 3.8);
  col += hot * flare * (0.22 + 0.16 * gAudioBeat) * u_core;
  // Ghost reflections of the core strung along the flare.
  vec2 gq = rot(-0.03 + 0.03 * sin(ang + sd)) * q;
  float ghosts = exp(-pow(length((gq - vec2(-0.36, 0.02)) * vec2(1.0, 1.6)) / 0.026, 2.0)) * 0.16
               + exp(-pow(length((gq - vec2(0.44, -0.03)) * vec2(1.0, 1.4)) / 0.038, 2.0)) * 0.12
               + exp(-pow(length((gq - vec2(0.68, 0.05)) * vec2(1.0, 1.2)) / 0.055, 2.0)) * 0.06;
  col += mix(pal(0.45), pal(0.74), 0.5) * ghosts * coreK;

  // ---- Drifting light motes rushing outward with the descent ------------------------
  float dustAmt = clamp(u_dust, 0.0, 1.2);
  if (dustAmt > 0.01) {
    float CA = 46.0;
    float CL = 5.0;
    float ca = a + u * twist * (TAU / N);
    vec2 mp = vec2(ca * CA / TAU, u * CL);
    vec2 mc = floor(mp);
    vec2 mf = fract(mp) - 0.5;
    float mh = hash21(mc + vec2(sd * 1.3, 7.7));
    vec2 mo = (hash22(mc * 1.31 + 3.1) - 0.5) * 0.52;
    vec2 md = mf - mo;
    // Streaks are elongated radially (y) like long-exposure lights.
    float streak = exp(-pow(md.x / 0.055, 2.0)) * smoothstep(0.26, 0.035, abs(md.y - 0.07));
    float mote = smoothstep(0.8, 0.96, mh) * streak;
    float tw = pow(0.5 + 0.5 * sin(ang * 4.0 + mh * 80.0 + u * 3.0), 2.0);
    vec3 mcol = mix(pal(0.66), hot, 0.4 + 0.3 * fract(mh * 7.3));
    col += mcol * mote * (0.3 + 0.75 * tw + 0.4 * gAudioHigh) * dustAmt * 0.85 * F;
  }

  // ---- Beat shockwave and interaction ----------------------------------------------
  float beatR = (1.0 - gAudioBeat) * 1.55;
  col += mix(pal(0.68), hot, 0.4) * gAudioBeat * exp(-pow((r - beatR) * 6.5, 2.0)) * 0.2;

  vec2 pd = p - ptr;
  float pd2 = dot(pd, pd);
  col += mix(pal(0.6), hot, 0.35) * exp(-pd2 * 8.5) * gInteraction * 0.16;
  col += hot * exp(-pd2 * 78.0) * gInteraction * (0.4 + 0.22 * gAudioHigh);
  col += mix(pal(0.76), hot, 0.4) * pulseRing(p, 1.25, 0.055) * 0.65;
  col += pal(0.58) * pulseRing(p, 0.94, 0.2) * 0.26;
  col += pal(0.74) * pulseRing(p, 1.55, 0.12) * 0.16;

  // ---- Finish ----------------------------------------------------------------------
  col *= 1.0 + 0.08 * gAudioLevel + 0.06 * gAudioBeat;
  col *= 1.0 - 0.4 * smoothstep(0.78, 1.85, length(p * vec2(0.86, 1.0)));
  col += (hash21(gl_FragCoord.xy + gPhase * 23.0) - 0.5) * 0.01;
  return vec4(max(col, 0.0), 1.0);
}
`
