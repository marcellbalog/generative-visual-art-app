// Murmuration — a twilight murmuration of starlings that moves like one living
// thing. Thousands of wings are drawn analytically on concentric logarithmic
// grids: far motes, mid streaking birds and near gull-wing silhouettes all
// share the same swirling, ribbon-carved flock coordinates, orbiting a drifting
// heart. Three flock forms morph continuously with the loop (a river of wings,
// twin spirals or a crescent storm). The pointer opens a wind pocket that parts
// the flock; clicks blow it outward in a pressure wave. Sunset afterglow,
// streamed clouds, layered hills and a glinting marsh frame the spectacle.
export const MURMURATION_SHADER = /* glsl */ `
// Flock density (0..1) at canonical polar coordinates (r, aC).
float mrPresence(float r, float aC, float form, float ang) {
  float env = smoothstep(0.05, 0.18, r) * (1.0 - smoothstep(0.5, 0.92, r));
  float m = 0.0;
  if (form < 1.5) {
    // River of wings: two interleaved spiral ribbons plus a dense heart.
    float rib1 = sin(aC * 2.0 + 6.0 * r + 0.55 * sin(ang * 2.0 + r * 4.2 + 1.0));
    float rib2 = sin(aC * 3.0 - 4.5 * r + 1.25 + 0.5 * sin(ang + r * 5.0 + 0.4));
    m = smoothstep(-0.32, 0.45, rib1 * 0.78 + rib2 * 0.36);
    m = max(m, 0.7 * exp(-pow(r / 0.24, 2.0)));
  } else if (form < 2.5) {
    // Twin spirals winding out of a bright knot.
    float sp = sin(2.0 * aC + 4.4 * log(r + 0.13) + 0.6 * sin(ang + 7.0 * r + 0.6));
    float sp2 = sin(3.0 * aC - 2.6 * log(r + 0.13) - ang + 0.7);
    m = smoothstep(0.05, 0.72, abs(sp) * 0.82 + 0.28 * sp2);
    m = max(m, 0.62 * exp(-pow(r / 0.21, 2.0)));
  } else {
    // Crescent storm: a thick, breathing crescent with a companion knot.
    float ringR = 0.46 + 0.035 * sin(aC * 2.0 + ang + 0.7);
    float ringW = 0.11 + 0.04 * cos(aC - 0.6 + 0.4 * sin(ang));
    float ring = exp(-pow((r - ringR) / ringW, 2.0));
    float side = smoothstep(-0.8, 0.45, cos(aC - 0.9 + 0.25 * sin(ang)));
    m = ring * (0.25 + 0.75 * side);
    m = max(m, 0.55 * exp(-pow((r - 0.25) / 0.14, 2.0)));
  }
  return clamp(env * m, 0.0, 1.0);
}

// One flock layer on a polar cell grid. Every cell may hold one bird:
// mode 0 draws a comet-like streak, mode 1 draws a flapping gull-wing V.
vec3 mrLayer(float r, float aC, float ang, float form, float densK, float bsize,
             float NAng, float NRad, float offA, float offR, float seed, float mode, float bright, float probK) {
  vec2 g = vec2((aC + offA) * NAng / TAU + seed * 1.37, (r + offR) * NRad + seed * 0.71);
  vec2 ci = floor(g);
  vec2 cf = fract(g);
  // Cell centre in canonical coordinates (for a uniform density decision).
  float aC_c = ((ci.x + 0.5 - seed * 1.37) / NAng) * TAU - offA;
  float r_c = (ci.y + 0.5 - seed * 0.71) / NRad - offR;
  if (r_c < 0.03 || r_c > 1.05) return vec3(0.0);
  float pres = mrPresence(r_c, aC_c, form, ang);
  if (pres < 0.015) return vec3(0.0);
  float h0 = hash21(ci * 1.13 + seed * 7.7);
  if (h0 > pres * probK * densK) return vec3(0.0);

  float rx = hash11(ci.x * 3.31 + ci.y * 7.17 + seed * 11.0);
  float ry = hash11(ci.x * 5.73 + ci.y * 2.39 + seed * 17.0);
  // Local cell coordinates in half-cell units, centred on this bird.
  vec2 X0 = cf * 2.0 - 1.0;
  float X = X0.x - (rx - 0.5) * 0.34;
  float Y = X0.y - (ry - 0.5) * 0.28;
  float I = 0.0;

  if (mode < 0.5) {
    // ---- Streak bird (far / mid layers) --------------------------------------
    float drift = (hash11(ci.x * 1.91 + ci.y * 4.3 + seed * 3.0) - 0.5) * 0.55;
    float Ys = Y - drift * X - 0.07 * X * X;
    float len = (0.46 + 0.2 * ry) * bsize;
    float headX = 0.12;
    float u = (headX - X) / len;
    float t = clamp(u, 0.0, 1.0);
    float ww = (0.052 + 0.036 * rx) * bsize * mix(1.0, 0.2, t);
    float body = exp(-pow(Ys / ww, 2.0)) * smoothstep(-0.05, 0.08, u) * smoothstep(1.06, 0.8, u);
    float head = exp(-pow((X - headX + 0.03) / (0.095 * bsize), 2.0) - pow(Y / (0.1 * bsize), 2.0));
    I = body * 0.92 + head * 0.55;
  } else {
    // ---- Gull-wing V bird (near layer) -----------------------------------------
    float fl = 0.72 + 0.28 * sin(ang * 6.0 + rx * TAU + seed * 2.0);
    float run = 0.1 - X; // distance behind the head
    float span = (0.34 + 0.12 * ry) * bsize;
    float wingY = abs(Y) - (0.18 + 0.18 * fl) * run * bsize - 0.1 * run * run;
    float wl = smoothstep(0.0, 0.05, run) * smoothstep(span, span * 0.7, run);
    float wing = exp(-pow(wingY / (0.044 * bsize + 0.008), 2.0)) * wl;
    float body = exp(-pow((X - 0.08) / (0.085 * bsize + 0.01), 2.0) - pow(Y / (0.05 * bsize + 0.006), 2.0));
    I = wing * 0.95 + body * 0.7 * (0.65 + 0.35 * fl);
  }
  if (I < 0.002) return vec3(0.0);

  // Golden hour colour with per-bird warmth and wing-beat twinkle.
  vec3 warm = mix(pal(0.9), vec3(1.0, 0.97, 0.88), 0.4);
  vec3 bird = mix(pal(0.74), warm, 0.25 + 0.55 * ry);
  float tw = 0.72 + 0.28 * sin(ang * 8.0 + rx * 43.0 + seed);
  float glint = pow(max(sin(ang * 4.0 + ry * 37.0 + seed * 2.0), 0.0), 7.0) * u_sparkle;
  return bird * I * bright * (0.82 + 0.3 * tw + 0.65 * glint + 0.35 * gAudioHigh);
}

vec4 renderEffect(vec2 uv, vec2 p) {
  float ang = gPhase * TAU;
  float sd = gSeed * 0.017 + 2.7;
  vec2 ptr = toDesign(gPointer);
  float fit = 1.0 / max(gAspect, 1.0);
  float hy = -0.5 * fit;
  float orbitTurns = max(floor(u_motion + 0.5), 1.0);
  float form = max(floor(u_form + 0.5), 1.0);
  float twist = clamp(u_twist, 0.2, 2.2);
  float densK = clamp(u_flock, 0.2, 1.6);
  float bsize = clamp(u_size, 0.5, 1.6);
  float glowK = clamp(u_glow, 0.2, 1.8);
  float hazeK = clamp(u_haze, 0.0, 1.4);

  // ---- Camera: gentle drift, tilt and pan ------------------------------------------
  float bank = 0.02 * sin(ang + sd) + 0.012 * sin(ang * 2.0 + 0.8) + 0.03 * ptr.x * gInteraction;
  vec2 panU = vec2(0.04 * sin(ang + 0.7), 0.02 * sin(ang * 2.0 + 0.4))
            + 0.025 * ptr * gInteraction / max(fit, 0.02);
  vec2 P = rot(-bank) * p;
  vec2 U = vec2(P.x, P.y - hy) / fit - panU;
  vec2 ptrP = rot(-bank) * ptr;
  vec2 ptrU = vec2(ptrP.x, ptrP.y - hy) / fit - panU;
  float yU = U.y;

  // ---- Twilight sky -------------------------------------------------------------------
  vec3 col = pal(0.022) * 0.7;
  if (yU > -0.22) {
    // Dusk gradient: deep indigo zenith falling to a dark violet-blue horizon.
    vec3 cHor = mix(pal(0.32), pal(0.17), smoothstep(0.0, 0.22, yU + 0.03 * sin(U.x * 1.6 + 0.8)));
    vec3 cMid = mix(pal(0.16), pal(0.075), smoothstep(0.08, 0.55, yU + 0.06 * U.x));
    vec3 cTop = mix(pal(0.04), vec3(0.006, 0.008, 0.022), smoothstep(0.42, 1.2, yU));
    vec3 sky = mix(cHor, cMid, smoothstep(0.0, 0.3, yU + 0.025 * sin(U.x * 2.0)));
    sky = mix(sky, cTop, smoothstep(0.18, 0.82, yU + 0.06 * U.x));
    sky *= 0.62;
    // Low sun and ember afterglow on the left of the marsh.
    vec2 sunC = vec2(-0.58, 0.035);
    float sdist = length((U - sunC) * vec2(1.0, 1.45));
    float warmBand = exp(-pow((yU - 0.04) / 0.14, 2.0)) * (0.25 + 0.75 * exp(-pow((U.x + 0.5) / 0.66, 2.0)));
    vec3 ember = mix(pal(0.64), pal(0.76), 0.4);
    sky = mix(sky, ember, clamp(warmBand * 0.55 * glowK, 0.0, 0.82) * smoothstep(-0.04, 0.03, yU));
    sky += pal(0.64) * exp(-pow(sdist / 0.24, 2.0)) * 0.1 * glowK;
    sky += mix(pal(0.7), pal(0.8), 0.4) * smoothstep(0.046, 0.03, sdist) * 0.3 * glowK;
    // Streamed high clouds with warm under-lit rims.
    vec2 cq = vec2(U.x * 1.7 + sd * 0.4 + 0.3 * sin(ang + U.x * 2.0), yU * 5.2 - 0.35 + 0.12 * sin(ang + 1.0 + U.x * 1.5));
    float cn = fbm(cq + 0.5 * vec2(fbm(cq * 0.8 + 2.1, 2), fbm(cq * 0.8 + 5.3, 2)), 4);
    float cloudMask = smoothstep(0.28, 0.7, cn) * smoothstep(0.03, 0.2, yU + 0.05 * sin(U.x * 1.7 + 0.4));
    float rim = smoothstep(0.4, 0.68, cn) * (1.0 - smoothstep(0.68, 0.86, cn));
    vec3 cCol = mix(pal(0.09), pal(0.28), 0.3 + 0.55 * cn) * (0.5 + 0.45 * exp(-max(yU, 0.0) * 1.5));
    cCol += pal(0.6) * rim * (0.4 + 0.6 * exp(-max(yU, 0.0) * 2.2)) * glowK * 0.42;
    cCol += pal(0.34) * rim * 0.2 * smoothstep(0.2, 0.7, yU);
    sky = mix(sky, cCol, cloudMask * 0.68 * (0.45 + 0.55 * hazeK));
    // First stars in the deepening indigo.
    vec2 sp = U * 62.0 + vec2(sd * 3.1, sd * 1.7);
    vec2 sc = floor(sp);
    vec2 sf = fract(sp) - 0.5;
    float sh = hash21(sc + 5.1);
    vec2 so = (hash22(sc * 1.3 + 1.9) - 0.5) * 0.66;
    float star = smoothstep(0.085, 0.01, length(sf - so)) * step(0.9, sh);
    float stw = 0.55 + 0.45 * sin(ang * 2.0 + sh * 80.0);
    sky += mix(pal(0.82), vec3(1.0), 0.5) * star * stw * smoothstep(0.28, 0.7, yU) * 0.85;
    col = sky;
  }

  // ---- Distant hills, marsh water and foreground silhouettes -------------------------
  if (yU < 0.13) {
    float ridge = 0.03 + 0.032 * sin(U.x * 1.25 + 0.7 + sd) + 0.017 * sin(U.x * 3.6 + 1.9)
                + 0.01 * sin(U.x * 8.4 + 0.3) + 0.014 * (fbm(vec2(U.x * 2.5 + sd, 1.7), 2) - 0.5);
    float hillMask = smoothstep(ridge + 0.012, ridge - 0.012, yU);
    vec3 hillCol = mix(pal(0.09), pal(0.024), smoothstep(ridge, -0.55, yU));
    hillCol += pal(0.22) * 0.2 * smoothstep(0.35, 0.8, fbm(vec2(U.x * 6.5 + sd, yU * 10.0), 3)) * smoothstep(-0.5, 0.0, yU);
    hillCol += pal(0.58) * 0.14 * exp(-pow((yU - ridge) / 0.024, 2.0)) * (0.3 + 0.7 * exp(-pow((U.x + 0.42) / 0.75, 2.0))) * glowK;
    // Tiny tree spikes along the ridge.
    float spikes = 0.006 * pow(max(sin(U.x * 58.0 + sd * 2.0) * sin(U.x * 21.0 + 0.7), 0.0), 0.55);
    hillCol += pal(0.024) * 0.4 * smoothstep(ridge + spikes + 0.006, ridge - 0.004, yU) * (1.0 - hillMask);
    col = mix(col, hillCol, hillMask * 0.96);

    // Marsh water catching the sunset (between the far hills and the foreground).
    float waterTop = -0.2 + 0.035 * sin(U.x * 1.7 + 0.4 + sd);
    float waterMask = smoothstep(waterTop + 0.03, waterTop - 0.02, yU);
    vec3 water = mix(pal(0.08), pal(0.02), smoothstep(0.0, 0.5, -yU - 0.2));
    float shimmer = sin(yU * 190.0 + 2.6 * sin(U.x * 27.0 + ang * 2.0)) * sin(yU * 71.0 - ang * 2.0 + 1.0 + 1.4 * sin(U.x * 13.0));
    float wref = exp(-pow((U.x + 0.48) / 0.3, 2.0)) * (0.38 + 0.45 * shimmer);
    water += pal(0.6) * wref * 0.14 * glowK * exp(-max(-yU - 0.2, 0.0) * 2.4);
    water += pal(0.4) * 0.07 * smoothstep(0.35, 0.8, fbm(vec2(U.x * 3.6 + sd, yU * 26.0 + 0.5 * sin(ang + U.x * 5.0)), 3)) * exp(-max(-yU - 0.2, 0.0) * 1.8);
    col = mix(col, water, waterMask);

    // Near foreground bank with reeds.
    float fg = -0.37 + 0.055 * sin(U.x * 1.9 + 0.3 + sd) + 0.03 * sin(U.x * 4.3 + 1.0);
    float fgMask = smoothstep(fg + 0.018, fg - 0.018, yU);
    vec3 fgCol = pal(0.018) * 0.52 + pal(0.07) * 0.2 * smoothstep(0.3, 0.8, fbm(vec2(U.x * 5.0 + sd, yU * 8.5), 3));
    float reeds = 0.012 * pow(max(sin(U.x * 47.0 + sd) * sin(U.x * 19.0 + 1.3), 0.0), 0.5);
    fgCol += pal(0.026) * 0.5 * smoothstep(fg + reeds + 0.007, fg - 0.004, yU);
    col = mix(col, fgCol, fgMask * 0.97);
    col += pal(0.3) * 0.035 * exp(-pow(yU / 0.065, 2.0)) * exp(-pow((U.x + 0.35) / 0.85, 2.0)) * glowK;
  }

  // ---- The flock -----------------------------------------------------------------------
  vec2 C = vec2(0.085 * sin(ang + 0.5 + sd * 0.2), 0.17 + 0.075 * sin(ang * 2.0 + 1.1));
  vec2 qU = U - C;
  // Pointer wind pocket: push birds aside around the cursor.
  vec2 pg = U - ptrU;
  float gd = length(pg);
  qU += normalize(pg + vec2(1e-4, 2e-4)) * 0.12 * gInteraction * pow(smoothstep(0.36, 0.0, gd), 1.25);
  // Click pressure wave + bass breathing.
  float age = 1.0 - gPulse;
  qU *= 1.0 + 0.18 * gPulse * sin(age * PI) + 0.035 * gAudioBeat - 0.045 * gAudioBass;
  float r = length(qU);
  float a = atan(qU.y, qU.x);
  float aC = a - ang * orbitTurns - twist * 0.95 * log(r + 0.17);

  // Soft luminous haze in the shape of the flock.
  float presPx = mrPresence(r, aC, form, ang);
  float mistN = fbm(vec2(cos(aC), sin(aC)) * 2.1 + vec2(r * 2.6 + sd, aC * 1.2 + 0.2 * ang), 3);
  vec3 mistCol = mix(pal(0.3), pal(0.64), 0.4 + 0.35 * mistN);
  col += mistCol * smoothstep(0.12, 0.8, presPx) * (0.18 + 0.2 * mistN) * 0.55 * (0.55 + 0.45 * hazeK) * (1.0 + 0.25 * gAudioMid);
  col += pal(0.5) * 0.08 * exp(-r * 2.6) * 0.5 * (1.0 + 0.4 * gAudioBass);
  // Click wind ember at the pointer.
  col += mix(pal(0.72), vec3(1.0), 0.4) * exp(-gd * gd * 22.0) * gInteraction * 0.16;

  // Far, mid and near layers of birds.
  vec3 layerFar = mrLayer(r, aC, ang, form, densK, 0.95 * bsize, 148.0, 38.0, 0.0, 0.0, 1.7, 0.0, 0.52, 1.0);
  vec3 layerMid = mrLayer(r, aC, ang, form, densK, 1.08 * bsize, 84.0, 21.0, 0.37, 0.21, 5.3, 0.0, 0.9, 0.96);
  vec3 layerNear = mrLayer(r, aC, ang, form, densK, 1.28 * bsize, 46.0, 11.0, 0.71, 0.44, 9.1, 1.0, 1.28, 0.8);
  col += (layerFar + layerMid + layerNear) * (1.0 + 0.12 * gAudioLevel);

  // A few stray birds orbiting just outside the main body add life and depth.
  for (int i = 0; i < 7; i++) {
    float fi = float(i);
    float oa = ang * (1.0 + mod(fi, 2.0)) + fi * 1.7 + sd;
    float orad = 0.72 + 0.22 * hash11(fi * 4.7 + sd);
    vec2 dp = vec2(cos(oa) * orad, sin(oa) * orad * 0.78 + 0.06 * sin(oa * 2.0 + fi));
    vec2 dq = qU - dp;
    float sp = exp(-(dq.x * dq.x * 3200.0 + dq.y * dq.y * 21000.0)) * (0.55 + 0.45 * sin(ang * 6.0 + fi * 2.1));
    col += mix(pal(0.66), pal(0.94), 0.45) * sp * 0.85 * (0.75 + 0.4 * gAudioHigh);
  }

  // ---- Beat / click ribbons and interaction ---------------------------------------------
  float beatR = (1.0 - gAudioBeat) * 1.5;
  col += mix(pal(0.62), pal(0.9), 0.5) * gAudioBeat * exp(-pow((length(qU) - beatR) * 6.8, 2.0)) * 0.24;

  vec2 pd = p - ptr;
  float pd2 = dot(pd, pd);
  col += pal(0.76) * exp(-pd2 * 78.0) * gInteraction * (0.42 + 0.2 * gAudioHigh);
  col += mix(pal(0.76), vec3(1.0), 0.45) * pulseRing(p, 1.25, 0.055) * 0.72;
  col += pal(0.6) * pulseRing(p, 0.94, 0.2) * 0.28;
  col += pal(0.78) * pulseRing(p, 1.55, 0.12) * 0.18;

  // ---- Finish ---------------------------------------------------------------------------
  col *= 1.0 + 0.06 * gAudioLevel + 0.06 * gAudioBeat;
  col *= 1.0 - 0.34 * smoothstep(0.85, 1.9, length(p * vec2(0.84, 1.0)));
  col += (hash21(gl_FragCoord.xy + gPhase * 17.0) - 0.5) * 0.011;
  return vec4(max(col, 0.0), 1.0);
}
`
