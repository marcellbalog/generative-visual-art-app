// Murmuration — a twilight river of starlings pouring across the sky. The view
// is a horizontally periodic world (period L): every wing is an occupant of a
// cell in a streaming coordinate, advected from left to right by a whole number
// of periods per loop, so the flock crosses the frame forever without a seam.
// Bird membership follows a serpentine ribbon (or a double stream, or a rising
// wing-shaped plume) that bends and folds with the loop; membership softens
// over the cell hash so wings join and leave the river gracefully. Each bird
// banks along the local ribbon tangent, and three nested layers draw distant
// motes, streaking mid-distance birds and near gull-wing silhouettes. A low sun,
// ember afterglow, streamed clouds, layered hills and a glinting marsh frame it.
export const MURMURATION_SHADER = /* glsl */ `
const float MR_L = 3.4;
const float MR_W0 = TAU / 3.4;

// ---- Ribbon geometry in canonical stream coordinates (ph = w0 * x) ------------
float mrMainY(float ph, float ang, float form, float sd, float bend) {
  if (form < 1.5) {
    // Serpent river: one great S-curved ribbon sweeping across the whole sky.
    return 0.6 + bend * (0.27 * sin(ph + ang + 0.5 + sd * 0.2)
                       + 0.1 * sin(2.0 * ph - ang * 2.0 + 1.15)
                       + 0.04 * sin(3.0 * ph + ang * 3.0 + 0.4));
  } else if (form < 2.5) {
    // Double tide: two braided rivers crossing each other.
    return 0.6 + bend * (0.21 * sin(ph - ang + 0.4)
                       + 0.08 * sin(2.0 * ph + ang * 2.0 + 1.0));
  }
  // Rising wing: a tall arch of wings flaring upward from low shoulders.
  float bump = pow(0.5 + 0.5 * cos(ph + 0.25 * sin(ang + 0.5)), 2.0);
  return 0.36 + 0.42 * bump + bend * (0.08 * sin(2.0 * ph + ang + 0.6)
                                    + 0.045 * sin(3.0 * ph - ang * 2.0 + 1.3));
}

float mrMainW(float ph, float ang, float form, float bend) {
  float breath = 1.0 + 0.06 * gAudioBass + 0.045 * gAudioBeat;
  if (form < 1.5) {
    float w = 0.16 + bend * (0.07 * sin(ph - ang * 2.0 + 0.8) + 0.042 * sin(2.0 * ph + ang + 2.0));
    return max(w, 0.055) * breath;
  } else if (form < 2.5) {
    float w = 0.15 + bend * (0.055 * sin(2.0 * ph - ang * 2.0 + 0.4) + 0.035 * sin(3.0 * ph + ang + 1.0));
    return max(w, 0.055) * breath;
  }
  float bump = pow(0.5 + 0.5 * cos(ph + 0.25 * sin(ang + 0.5)), 1.6);
  float w = 0.055 + 0.23 * bump + 0.035 * sin(2.0 * ph + ang + 1.0);
  return max(w, 0.05) * breath;
}

float mrSecondY(float ph, float ang, float form, float sd, float bend, float y0) {
  if (form < 1.5) {
    // Fork: a second lobe peels off and rejoins the main river.
    return y0 + 0.17 + 0.09 * sin(2.0 * ph + ang * 2.0 + 1.0) + 0.055 * sin(3.0 * ph - ang + 0.3);
  }
  // Double tide's second stream.
  return 0.67 + bend * (0.19 * sin(ph + 2.1 + 0.8 * sin(ang + 0.5) - ang)
                      + 0.07 * sin(2.0 * ph + ang * 2.0 + 0.5));
}

float mrSecondW(float ph, float ang, float form, float bend, out float gate) {
  float breath = 1.0 + 0.06 * gAudioBass + 0.045 * gAudioBeat;
  if (form < 1.5) {
    float wedge = 0.075 * max(0.0, sin(ph - ang + 1.35));
    gate = smoothstep(0.006, 0.05, wedge);
    return (0.025 + wedge) * breath;
  }
  gate = 1.0;
  float w = 0.135 + bend * (0.05 * sin(2.0 * ph + ang * 2.0 + 1.0) + 0.032 * sin(3.0 * ph - ang + 0.3));
  return max(w, 0.05) * breath;
}

// Density and local ribbon slope at a canonical point p = (x, y).
float mrFlock(vec2 p, float ang, float form, float sd, float bend, out float slope) {
  float ph = p.x * MR_W0;
  float eps = 0.04;
  float y0 = mrMainY(ph, ang, form, sd, bend);
  float w0 = mrMainW(ph, ang, form, bend);
  float dy0 = (mrMainY((p.x + eps) * MR_W0, ang, form, sd, bend) - mrMainY((p.x - eps) * MR_W0, ang, form, sd, bend)) / (2.0 * eps);
  float e0 = (p.y - y0) / max(w0, 0.03);
  // Crisp-ribbon falloff: a dense core with a soft feathered edge.
  float g0 = smoothstep(0.1, 0.78, exp(-e0 * e0 * 1.15));
  float m = g0;
  float gw = g0 + 1e-4;
  float sw = g0 * dy0;
  if (form < 2.5) {
    float gate;
    float y1 = mrSecondY(ph, ang, form, sd, bend, y0);
    float w1 = mrSecondW(ph, ang, form, bend, gate);
    float dy1 = (mrSecondY((p.x + eps) * MR_W0, ang, form, sd, bend, y0) - mrSecondY((p.x - eps) * MR_W0, ang, form, sd, bend, y0)) / (2.0 * eps);
    float e1 = (p.y - y1) / max(w1, 0.02);
    float g1 = smoothstep(0.1, 0.78, exp(-e1 * e1 * 1.15)) * gate;
    m = max(m, g1);
    gw += g1;
    sw += g1 * dy1;
  }
  slope = sw / gw;
  return clamp(m, 0.0, 1.0);
}

// One streaming layer of birds on a periodic cell grid. Every cell owns at most
// one bird placed at a random point inside the cell, so a 3×3 neighbourhood is
// sampled to let large, tilted birds cross cell borders without clipping. This
// also breaks the cell lattice: spacing, size, banking and wing phase all vary
// per bird like a real flock instead of a tiled pattern.
vec3 mrLayer(vec2 W, float ang, float presPx, float slopePx, float densK, float bsize,
             float NX, float NY, float passes, float seed, float mode, float bright, float probK) {
  float shift = gPhase * passes * MR_L;      // whole periods per loop => seamless
  float xw = mod(W.x - shift, MR_L);        // bird coordinate in the moving frame
  vec2 g0 = vec2(xw / MR_L * NX, W.y * NY);
  vec2 base = floor(g0);
  float cellW = MR_L / NX;
  float cellH = 1.0 / NY;
  float p = clamp(presPx * probK * densK, 0.0, 1.0);
  vec3 acc = vec3(0.0);

  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 ci = base + vec2(float(i), float(j));
      float h0 = hash21(ci * 1.13 + seed * 7.7) + (hash11(ci.x * 2.17 + ci.y * 3.91 + seed * 5.0) - 0.5) * 0.2;
      if (p > h0 - 0.14) {
        float vis = smoothstep(h0 - 0.14, h0 + 0.14, p);
        float rx = hash11(ci.x * 3.31 + ci.y * 7.17 + seed * 11.0);
        float ry = hash11(ci.x * 5.73 + ci.y * 2.39 + seed * 17.0);
        float rz = hash11(ci.x * 1.93 + ci.y * 4.61 + seed * 23.0);
        // Pixel position relative to the bird's random point inside this cell.
        vec2 cf = g0 - ci;
        vec2 off = (vec2(rx, ry) - 0.5) * vec2(0.9, 0.86);
        vec2 pLoc = (cf - 0.5 - off) * vec2(cellW, cellH);
        // Birds bank with the ribbon tangent, each with its own tilt, scale and
        // wing beat so the flock reads as countless individuals.
        float tilt = slopePx * 0.8 + (rz - 0.5) * 0.55;
        vec2 dirT = normalize(vec2(1.0, tilt));
        vec2 nrmT = vec2(-dirT.y, dirT.x);
        float tx = dot(pLoc, dirT) / cellH;
        float ty = dot(pLoc, nrmT) / cellH;
        float bsc = bsize * (0.72 + 0.56 * fract(rx * 7.31 + ry * 3.17));
        float I = 0.0;
        if (mode < 0.5) {
          // ---- Comet-streak bird (far / mid layers) ----------------------------
          float drift = (hash11(ci.x * 1.91 + ci.y * 4.3 + seed * 3.0) - 0.5) * 0.45;
          float Ys = ty - drift * tx - 0.08 * tx * tx;
          float len = (0.48 + 0.18 * ry) * bsc;
          float u = (0.11 - tx) / len;
          float t = clamp(u, 0.0, 1.0);
          float ww = (0.075 + 0.045 * rx) * bsc * mix(1.0, 0.2, t);
          float body = exp(-pow(Ys / ww, 2.0)) * smoothstep(-0.05, 0.08, u) * smoothstep(1.05, 0.8, u);
          float head = exp(-pow((tx - 0.08) / (0.095 * bsc + 0.012), 2.0) - pow(ty / (0.09 * bsc + 0.012), 2.0));
          I = body * 0.9 + head * 0.55;
        } else {
          // ---- Flapping gull-wing silhouette (near layer) ------------------------
          float fl = 0.68 + 0.32 * sin(ang * 6.0 + rx * TAU + seed * 2.0);
          float run = 0.1 - tx;
          float span = (0.46 + 0.14 * ry) * bsc;
          float wingY = abs(ty) - (0.22 + 0.2 * fl) * run * bsc - 0.13 * run * run;
          float wl = smoothstep(0.0, 0.06, run) * smoothstep(span, span * 0.7, run);
          float wing = exp(-pow(wingY / (0.064 * bsc + 0.014), 2.0)) * wl;
          float body = exp(-pow((tx - 0.08) / (0.105 * bsc + 0.014), 2.0) - pow(ty / (0.07 * bsc + 0.012), 2.0));
          I = wing * 0.96 + body * 0.68 * (0.65 + 0.35 * fl);
        }
        if (I > 0.002) {
          vec3 warm = mix(pal(0.9), vec3(1.0, 0.97, 0.88), 0.4);
          vec3 bird = mix(pal(0.74), warm, 0.25 + 0.55 * ry);
          float tw = 0.72 + 0.28 * sin(ang * 8.0 + rx * 43.0 + seed);
          float glint = pow(max(tw * 1.25 - 0.3, 0.0), 6.0) * u_sparkle;
          acc += bird * I * bright * vis * (0.84 + 0.28 * tw + 0.65 * glint + 0.35 * gAudioHigh);
        }
      }
    }
  }
  return acc;
}

vec4 renderEffect(vec2 uv, vec2 p) {
  float ang = gPhase * TAU;
  float sd = gSeed * 0.017 + 2.7;
  vec2 ptr = toDesign(gPointer);
  float fit = 1.0 / max(gAspect, 1.0);
  float hy = -0.5 * fit;
  float passes = max(floor(u_motion + 0.5), 1.0);
  float form = max(floor(u_form + 0.5), 1.0);
  float bend = clamp(u_twist, 0.25, 2.2);
  float densK = clamp(u_flock, 0.2, 1.6);
  float bsize = clamp(u_size, 0.5, 1.6);
  float glowK = clamp(u_glow, 0.2, 1.8);
  float hazeK = clamp(u_haze, 0.0, 1.4);

  // ---- Camera: gentle drift, tilt and pan ------------------------------------------
  float bank = 0.018 * sin(ang + sd) + 0.01 * sin(ang * 2.0 + 0.8) + 0.028 * ptr.x * gInteraction;
  vec2 panU = vec2(0.04 * sin(ang + 0.7), 0.02 * sin(ang * 2.0 + 0.4))
            + 0.022 * ptr * gInteraction / max(fit, 0.02);
  vec2 P = rot(-bank) * p;
  vec2 U = vec2(P.x, P.y - hy) / fit - panU;
  vec2 ptrP = rot(-bank) * ptr;
  vec2 ptrU = vec2(ptrP.x, ptrP.y - hy) / fit - panU;
  float yU = U.y;

  // ---- Twilight sky -------------------------------------------------------------------
  vec3 col = pal(0.022) * 0.7;
  if (yU > -0.22) {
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

  // ---- The flowing river of wings -----------------------------------------------------
  vec2 W = U;
  // Pointer wind pocket: bend the stream's sampling coordinates around the cursor.
  vec2 pg = U - ptrU;
  float gd = length(pg);
  W += normalize(pg + vec2(1e-4, 2e-4)) * 0.14 * gInteraction * pow(smoothstep(0.4, 0.0, gd), 1.25);
  // Click pressure wave: push the river outward from the pointer, then let it close.
  float age = 1.0 - gPulse;
  vec2 relP = W - ptrU;
  W = ptrU + relP * (1.0 + 0.16 * gPulse * sin(age * PI) + 0.03 * gAudioBeat);

  // Soft luminous mist streaming with the ribbon shapes.
  float slopePx;
  float xCan = mod(W.x - gPhase * passes * MR_L + 0.5 * MR_L, MR_L) - 0.5 * MR_L;
  float presPx = mrFlock(vec2(xCan, W.y), ang, form, sd, bend, slopePx);
  float mistN = fbm(vec2(W.x * 2.2 + 0.4 * sin(ang + W.y * 3.0), W.y * 5.0 - 0.3 * ang + sd), 3);
  vec3 mistCol = mix(pal(0.3), pal(0.64), 0.4 + 0.35 * mistN);
  col += mistCol * smoothstep(0.1, 0.8, presPx * (0.55 + 0.45 * mistN)) * 0.13 * (0.55 + 0.45 * hazeK) * (1.0 + 0.25 * gAudioMid);
  col += mix(pal(0.72), vec3(1.0), 0.4) * exp(-gd * gd * 22.0) * gInteraction * 0.7 * 0.16;

  // Three streaming layers: far motes, mid streaks, near gull-wing silhouettes.
  vec3 layerFar = mrLayer(W, ang, presPx, slopePx, densK, 0.86 * bsize, 98.0, 38.0, passes, 1.7, 0.0, 0.5, 0.84);
  vec3 layerMid = mrLayer(W, ang, presPx, slopePx, densK, 1.0 * bsize, 66.0, 24.0, passes, 5.3, 0.0, 0.86, 0.72);
  vec3 layerNear = mrLayer(W, ang, presPx, slopePx, densK, 1.08 * bsize, 36.0, 13.0, passes, 9.1, 1.0, 1.22, 0.5);
  col += (layerFar + layerMid + layerNear) * (1.0 + 0.12 * gAudioLevel);

  // ---- Beat / click rings and interaction ----------------------------------------------
  float beatR = (1.0 - gAudioBeat) * 1.5;
  col += mix(pal(0.62), pal(0.9), 0.5) * gAudioBeat * exp(-pow((length(U - ptrU) - beatR) * 6.8, 2.0)) * 0.16 * (1.0 - smoothstep(0.03, 0.2, dot(col, vec3(0.333))));

  vec2 pd = p - ptr;
  float pd2 = dot(pd, pd);
  col += pal(0.76) * exp(-pd2 * 78.0) * gInteraction * (0.34 + 0.16 * gAudioHigh);
  col += mix(pal(0.76), vec3(1.0), 0.45) * pulseRing(p, 1.25, 0.05) * 0.42;
  col += pal(0.6) * pulseRing(p, 0.94, 0.18) * 0.12;

  // ---- Finish ---------------------------------------------------------------------------
  col *= 1.0 + 0.06 * gAudioLevel + 0.06 * gAudioBeat;
  col *= 1.0 - 0.34 * smoothstep(0.85, 1.9, length(p * vec2(0.84, 1.0)));
  col += (hash21(gl_FragCoord.xy + gPhase * 17.0) - 0.5) * 0.011;
  return vec4(max(col, 0.0), 1.0);
}
`
