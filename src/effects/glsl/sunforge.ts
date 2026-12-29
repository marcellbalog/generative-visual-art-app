// Sunforge — a living star seen up close. Boiling convection cells and dark
// sunspots churn across the photosphere while the limb darkens into a blazing
// chromosphere. Colossal magnetic prominence arches loop above the surface,
// the corona throws wispy radial streamers into deep space, and a lens flare
// crowns the blaze. Click to send a shockwave through the corona.
export const SUNFORGE_SHADER = /* glsl */ `
// One Voronoi convection cell lookup. Returns 1 at the bright cell centre and
// 0 outside, while "edge" fades to 0 in the dark lanes between granules.
float sfCells(vec2 x, out float edge) {
  vec2 n = floor(x);
  vec2 f = fract(x);
  float f1 = 8.0;
  float f2 = 8.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 o = hash22(n + g + vec2(4.1, 7.3));
      vec2 r = g + o - f;
      float d = dot(r, r);
      if (d < f1) {
        f2 = f1;
        f1 = d;
      } else if (d < f2) {
        f2 = d;
      }
    }
  }
  f1 = sqrt(f1);
  f2 = sqrt(f2);
  edge = smoothstep(0.0, 0.16, f2 - f1);
  return 1.0 - smoothstep(0.02, 0.62, f1);
}

// One arching prominence anchored on the limb at polar angle theta. The loop
// is an ellipse standing on the surface (semi-axis span along the limb, height
// h outward). Returns (bright plasma core, soft halo).
vec2 sfLoop(vec2 q, float theta, float span, float h, float width, float off, float ang) {
  vec2 l = rot(-theta) * q;
  float u = l.y / max(span, 1e-3);
  float v = (l.x - 0.985) / max(h, 1e-3);
  float bend = max(1.0 - u * u, 0.0);
  // The arch breathes and meanders: its height swells and sags along the span
  // like a real flux rope instead of tracing a clean ellipse.
  float wob = bend * (0.17 * sin(u * 3.1 + off * 2.0 + ang * 2.0)
            + 0.085 * sin(u * 7.3 - ang * 2.0 + off * 1.3)
            + 0.05 * sin(u * 13.0 + ang * 2.0 + off * 3.1));
  float vv = v - 0.14 * wob;
  float f = u * u + vv * vv;
  float gr = 2.0 * sqrt(u * u / max(span * span, 1e-5) + vv * vv / max(h * h, 1e-5) + 1e-8);
  float d = abs(f - 1.0) / (gr + 1e-4);
  float valid = step(0.0, v) * (1.0 - smoothstep(0.88, 1.03, abs(u)));
  float arc = atan(vv, u);
  float strands = 0.5 + 0.5 * sin(arc * 7.0 - ang * 2.0 + off * 2.0 + 1.9 * sin(arc * 3.0 + off));
  float beads = 0.55 + 0.45 * pow(0.5 + 0.5 * sin(arc * 13.0 + off * 3.0 + ang * 2.0), 1.5);
  float w = width * (0.62 + 0.5 * strands);
  float dd = d + (strands - 0.5) * width * 0.55;
  float core = exp(-pow(dd / w, 2.0));
  // A second, thinner twisted filament braids around the main flux rope.
  float db = d + width * 1.05 * sin(arc * 4.0 + off * 3.1 + ang * 2.0) * (0.4 + 0.6 * bend);
  float braid = exp(-pow(db / (w * 0.62), 2.0)) * 0.62;
  core = max(core, braid) + 0.28 * core * braid;
  float halo = exp(-d / (w * 4.2)) * 0.55 + exp(-d / (w * 10.0)) * 0.24;
  // Fade the feet into the chromosphere.
  float feet = smoothstep(1.04, 0.84, abs(u));
  return vec2(core * feet, halo * mix(0.55, 1.0, feet)) * valid * (0.5 + 0.5 * strands) * (0.72 + 0.28 * beads);
}

vec3 sfCoolRamp(float h, vec3 cDeep, vec3 cMid, vec3 cHot, vec3 cWhite) {
  vec3 c = mix(cDeep, cMid, smoothstep(0.05, 0.42, h));
  c = mix(c, cHot, smoothstep(0.38, 0.78, h));
  c = mix(c, cWhite, smoothstep(0.74, 1.04, h) * 0.9);
  return c;
}

vec4 renderEffect(vec2 uv, vec2 p) {
  float ang = gPhase * TAU;
  float sd = gSeed * 0.013 + 1.7;
  vec2 ptr = toDesign(gPointer);
  float turns = floor(u_spin + 0.5);
  float pxq = 2.0 / (gResolution.y * 0.74 * max(u_size, 0.5));

  vec3 cDeep = pal(0.22);
  vec3 cMid = pal(0.55);
  vec3 cHot = pal(0.82);
  vec3 cWhite = mix(pal(0.985), vec3(1.0), 0.55);
  vec3 cRed = mix(cDeep, cMid, 0.45);

  float fitR = 0.74 / max(gAspect, 1.0);
  float R = fitR * u_size * (1.0 + 0.022 * gAudioBass + 0.016 * gAudioBeat);
  vec2 c = vec2(0.0, 0.015 * fitR);
  vec2 q = (p - c) / R;
  float r = length(q);
  float a = atan(q.y, q.x);
  float beat = gAudioBeat;
  float act = u_activity * (1.0 + 0.16 * gAudioMid);

  // ---- Deep-space backdrop ---------------------------------------------------
  vec3 col = pal(0.0) * 0.72 + pal(0.14) * 0.08 * exp(-r * 1.2);
  vec2 sp = uv * vec2(gAspect, 1.0) * 94.0 + vec2(sd * 4.1, sd * 2.3);
  vec2 sc = floor(sp);
  vec2 sf = fract(sp) - 0.5;
  float sh = hash21(sc + 2.7);
  vec2 so = (hash22(sc * 1.7 + 1.3) - 0.5) * 0.7;
  float star = smoothstep(0.06 + 0.045 * hash11(sh * 9.0), 0.0, length(sf - so)) * step(0.88, sh);
  float stw = 0.55 + 0.45 * sin(ang * 2.0 + sh * 70.0 + sd);
  col += mix(pal(0.86), vec3(1.0), 0.5) * star * stw * smoothstep(0.7, 1.7, r) * 0.85;

  // ---- Photosphere -----------------------------------------------------------
  if (r < 1.035) {
    vec2 qr = rot(-turns * ang + sd * 0.47) * q;
    float z = sqrt(max(1.0 - min(r * r, 1.0), 0.0));
    vec2 sh2 = qr / (0.56 + 0.44 * z);

    // Domain warp makes the convection boil and curl.
    vec2 wv = vec2(
      fbm(sh2 * 2.1 + vec2(sd * 1.3, 1.7) + circ(ang, 0.28), 4),
      fbm(sh2 * 2.1 + vec2(5.3, sd * 0.9) + circ(ang + 2.1, 0.28), 4)
    );
    vec2 x1 = sh2 * 4.6 + wv * 2.6 * u_surface + circ(ang, 0.36);
    vec2 x2 = sh2 * 12.0 - wv * 2.2 * u_surface + circ(ang + 1.3, 0.4);
    float lane1, lane2;
    float cell1 = sfCells(x1, lane1);
    float cell2 = sfCells(x2, lane2);

    // Sunspots: cooled, magnetised patches with a dark umbra and a warmer
    // penumbra, drifting with the rotation.
    vec2 sA = (hash22(vec2(sd, 2.3)) - 0.5) * 0.95 + vec2(-0.16, 0.12);
    vec2 sB = (hash22(vec2(sd, 5.7)) - 0.5) * 0.95 + vec2(0.2, -0.2);
    float sMask = 0.0;
    if (u_spots > 0.02) {
      float dA = length((sh2 - sA) * vec2(1.0, 1.15));
      float dB = length((sh2 - sB) * vec2(1.0, 1.1));
      float spotA = (1.0 - smoothstep(0.055, 0.14, dA)) * (0.72 + 0.28 * lane2);
      float spotB = (1.0 - smoothstep(0.035, 0.095, dB)) * (0.48 + 0.52 * lane2);
      float umbraA = 1.0 - smoothstep(0.0, 0.052, dA);
      float umbraB = 1.0 - smoothstep(0.0, 0.034, dB);
      sMask = clamp(spotA + 0.8 * spotB, 0.0, 1.0);
      sMask = clamp(sMask + 0.45 * (umbraA + umbraB), 0.0, 1.0) * clamp(u_spots, 0.0, 1.5);
    }

    // Large-scale active belts and bright faculae near the limb.
    float belts = fbm(sh2 * 1.35 + wv * 0.9 + vec2(2.1 + sd, 7.3) + circ(ang, 0.2), 3);
    float gran = (0.55 + 0.45 * lane1) * (0.6 + 0.4 * lane2);
    float fine = cell1 * (0.24 + 0.38 * cell2) + cell2 * 0.22;
    float heat = 0.46
      + (belts - 0.5) * 0.44
      + (gran - 0.75) * 0.55
      + fine * 0.42 * (0.65 + 0.35 * u_surface)
      + 0.1 * (lane2 - 0.6);
    heat *= 1.0 + 0.06 * gAudioMid + 0.05 * beat;
    heat = clamp(heat - sMask * 0.62, 0.0, 1.15);

    // Dark, meandering filaments snaking through active regions.
    float filN = fbm(sh2 * 2.7 + wv * 1.6 + vec2(sd * 2.1, 0.3) + circ(ang, 0.22), 3);
    float filament = smoothstep(0.03, 0.0, abs(filN - 0.56)) * smoothstep(0.1, 0.4, heat) * clamp(u_surface, 0.0, 1.4);
    heat -= filament * 0.34;

    vec3 surf = sfCoolRamp(clamp(heat, 0.0, 1.1), cDeep, cMid, cHot, cWhite);
    // Core of sunspots glows faintly in deep red.
    surf = mix(surf, cDeep * 1.05 + cRed * 0.5 * (1.0 - sMask * 0.7), clamp(sMask * 0.88, 0.0, 1.0));

    // Limb darkening: oblique view into cooler upper layers reddens the edge.
    float mu = sqrt(max(1.0 - min(r * r, 1.0), 0.0));
    float limb = pow(mu, 0.44);
    surf *= 0.34 + 0.66 * limb;
    surf = mix(surf, cRed * 1.05 + cMid * 0.22, (1.0 - limb) * 0.42);
    // Bright faculae clustered toward the limb.
    float fac = smoothstep(0.2, 0.72, belts * 0.65 + lane2 * 0.5) * smoothstep(0.72, 0.98, 1.0 - mu);
    surf += cHot * fac * 0.34 * (1.0 + 0.25 * gAudioHigh);
    // Chromospheric blush right at the edge.
    surf += cHot * exp(-pow((r - 1.0) * 55.0, 2.0)) * 0.42;

    float cover = 1.0 - smoothstep(1.0 - pxq * 1.8, 1.0 + pxq * 1.8, r);
    col = mix(col, surf * 1.06, cover);
  }

  // ---- Corona streamers ------------------------------------------------------
  if (r > 0.96) {
    float ro = max(r - 1.0, 0.0);
    vec2 ac = vec2(cos(a), sin(a));
    vec2 ac2 = vec2(cos(a * 2.0 + 0.4 + sd * 0.2), sin(a * 2.0 + 0.4 + sd * 0.2));
    vec2 ac3 = vec2(cos(a * 5.0 + 1.1), sin(a * 5.0 + 1.1));
    float ln = log(max(r, 1.0));
    float streamN = fbm(ac * 2.2 + ac2 * 0.8 + vec2(ln * 1.9 - sd, sd * 2.3 + 1.0) + circ(ang, 0.34), 4);
    float fineN = fbm(ac3 * 1.8 + ac * 1.5 + vec2(ln * 4.2, sd * 3.1 - 0.4) + circ(ang + 1.7, 0.28), 3);
    float stream = smoothstep(-0.08, 0.56, streamN) * (0.62 + 0.55 * fineN);
    float rid = pow(clamp(fineN * 1.35, 0.0, 1.0), 3.0);
    // Equatorial streamers reach farther; poles stay quieter.
    float eq = 0.52 + 0.48 * pow(1.0 - abs(ac.y), 2.2);
    float fall = exp(-ro * 2.35) / pow(max(r, 1.0), 1.75);
    float innerHalo = exp(-ro * 6.2) * 0.6 + 0.11 / (ro * ro * 20.0 + 0.32);
    float corI = u_corona * (0.9 + 0.24 * gAudioBass + 0.26 * beat);
    vec3 corInner = mix(cMid, cHot, 0.68);
    vec3 corOuter = mix(cHot, pal(0.66), 0.38);
    vec3 corCol = mix(corInner, corOuter, smoothstep(0.0, 0.8, ro));
    col += corCol * innerHalo * corI * 0.55;
    col += corCol * (stream * eq * 1.1 + rid * 0.42) * fall * corI * 1.12;
    // Crinkled spicule fringe at the limb.
    float spic = smoothstep(0.12, 0.72, fineN) * exp(-ro * 44.0);
    col += mix(cHot, cWhite, 0.4) * spic * 0.78 * (0.9 + 0.2 * gAudioHigh);
  }

  // ---- Magnetic prominence arches --------------------------------------------
  float loopBoost = 1.0 + 0.22 * gAudioBass + 0.3 * beat + 0.55 * gPulse;
  float loopW = 0.012 + 0.004 * act;
  for (int i = 0; i < 6; i++) {
    if (float(i) >= floor(u_loops + 0.5)) break;
    float fi = float(i);
    float h1 = hash11(fi * 5.17 + sd * 1.9 + 1.0);
    float h2 = hash11(fi * 7.31 + sd * 2.7 + 4.3);
    float theta;
    if (i == 0) theta = 2.15;
    else if (i == 1) theta = 0.82;
    else if (i == 2) theta = -0.42;
    else if (i == 3) theta = -1.82;
    else if (i == 4) theta = 3.04;
    else theta = 1.62;
    theta += 0.2 * (h1 - 0.5) + sd * 0.23;
    float span = 0.2 + 0.15 * h2;
    float h = 0.3 + 0.26 * h1;
    if (i == 0) {
      span = 0.3 + 0.09 * h2;
      h = 0.38 + 0.08 * h1;
    }
    // Keep arches near the top and bottom of the frame from being cropped.
    float low = smoothstep(-0.25, -1.1, sin(theta));
    float high = smoothstep(0.25, 0.8, sin(theta));
    h *= mix(1.0, 0.52, low) * mix(1.0, 0.58, high);
    span *= mix(1.0, 0.9, low) * mix(1.0, 0.88, high);
    float grow = 0.9 + 0.1 * sin(ang * 2.0 + fi * 1.7 + sd) + 0.05 * gAudioBass;
    vec2 lp = sfLoop(q, theta, span, h * grow, loopW, fi * 1.7 + sd, ang);
    float vis = smoothstep(0.985, 1.035, r);
    vec3 lc = mix(cHot, cWhite, 0.34 + 0.25 * lp.x);
    col += cDeep * lp.x * 0.3 * vis * loopBoost;
    col += cHot * lp.y * 0.22 * vis * loopBoost;
    col += lc * lp.x * 1.35 * vis * loopBoost;
    col += cMid * lp.y * 0.7 * vis * loopBoost;
  }

  // ---- Diffraction flare + anamorphic streak ---------------------------------
  vec2 fq = q;
  float spikeH = exp(-abs(fq.y) * 120.0) * exp(-abs(fq.x) * 1.5);
  float spikeV = exp(-abs(fq.x) * 140.0) * exp(-abs(fq.y) * 2.1);
  vec2 dg = rot(0.785398) * fq;
  float spikeD = exp(-abs(dg.y) * 190.0) * exp(-abs(dg.x) * 2.6) + exp(-abs(dg.x) * 190.0) * exp(-abs(dg.y) * 3.2);
  float flareI = u_flare * (0.75 + 0.3 * gAudioHigh + 0.22 * beat);
  col += mix(cHot, cWhite, 0.55) * (spikeH * 0.52 + spikeV * 0.24 + spikeD * 0.18) * flareI * smoothstep(0.98, 1.08, r) * 0.6;

  // ---- Solar wind sparks -----------------------------------------------------
  if (r > 1.05) {
    float NA = 84.0;
    float ca = (a / TAU + 0.5) * NA + sd * 2.0;
    float ci = floor(ca);
    float cf = fract(ca) - 0.5;
    float hh = hash11(ci * 3.77 + sd * 1.3);
    float rad = 1.12 + 0.92 * fract(hh + gPhase * (hh > 0.5 ? 1.0 : -1.0) + sd);
    float lat = cf * TAU / NA * rad;
    float spark = exp(-dot(vec2(lat, r - rad), vec2(lat, r - rad)) * 2600.0) * step(0.45, hh);
    float tw = 0.55 + 0.45 * sin(ang * 4.0 + hh * 50.0);
    col += mix(cHot, cWhite, 0.5) * spark * tw * (0.5 + 0.6 * gAudioHigh) * exp(-max(r - 1.0, 0.0) * 1.1) * 0.62;
  }

  // ---- Interaction -----------------------------------------------------------
  vec2 pd = p - ptr;
  float pd2 = dot(pd, pd);
  col += cHot * exp(-pd2 * 11.0) * gInteraction * 0.24;
  col += cWhite * exp(-pd2 * 90.0) * gInteraction * (0.55 + 0.3 * beat);
  col += cWhite * pulseRing(p, 1.2, 0.055) * 0.82;
  col += cHot * pulseRing(p, 0.92, 0.22) * 0.32;
  col += cMid * pulseRing(p, 1.55, 0.12) * 0.2;

  col *= 1.0 - 0.28 * smoothstep(0.95, 1.85, length(p * vec2(0.9, 1.0)));
  return vec4(col, 1.0);
}
`
