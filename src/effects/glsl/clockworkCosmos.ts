// Clockwork Cosmos — a magnificent brass orrery turning in the dark. A great
// skeletonised sun gear drives four meshing satellites, side gears and pinions;
// every tooth, spoke and jewel is rendered analytically with bevels, brushed
// metal sheen and soft shadows. Behind the mechanism an engraved astrolabe ring
// with tick marks, hour jewels and a slow golden rule circles a patinated
// teal-and-navy starfield. Click to send a shockwave through the clockwork.
export const CLOCKWORK_COSMOS_SHADER = /* glsl */ `
// Phase for gear B so that its teeth mesh with gear A along the centre line.
// Tooth peaks of A meet tooth gaps of B: Na*(phi + rotA) + Nb*(phi + PI + rotB)
// = PI (mod 2*PI). B therefore turns at -Na/Nb times A's rate, in reverse.
float cwMeshRot(float Na, float Nb, float phi, float rotA) {
  return (PI - Na * (phi + rotA) - Nb * (phi + PI)) / Nb;
}

// Analytic gear coverage: tooth profile, rim, six-or-fewer swept spokes, hub
// and a thin inner web ring. Returns coverage (0..1) and the local polar
// coordinates used for shading.
float cwGearMask(vec2 x, float R, float N, float S, float rotA, float aa, out float r, out float ang, out float tooth) {
  r = length(x);
  ang = atan(x.y, x.x) + rotA;
  tooth = smoothstep(-0.2, 0.26, cos(ang * N));
  float edgeR = R * (0.945 + 0.155 * tooth);
  float body = smoothstep(aa, -aa, r - edgeR);
  float Rin = R * 0.765;
  float rim = body * smoothstep(Rin - aa, Rin + aa, r);
  float Rh = R * 0.25;
  float hub = smoothstep(Rh + aa, Rh - aa, r);
  float sec = TAU / S;
  float aS = mod(ang + sec * 0.5, sec) - sec * 0.5;
  float hw = R * (0.068 + 0.012 * (r / R));
  float spoke = smoothstep(hw + aa, hw - aa, abs(aS) * r) * smoothstep(Rin + aa, Rin - aa, r);
  // Inner web ring ties the spokes together like an antique skeleton clock.
  float web = smoothstep(0.04 * R + aa, 0.04 * R - aa, abs(r - R * 0.43)) * smoothstep(Rin + aa, Rin - aa, r);
  // Small circular lightening holes between web and rim.
  return clamp(max(max(rim, hub), max(spoke, web)), 0.0, 1.0);
}

// Draw one gear over the existing colour field and return the result.
vec3 cwGearLayer(vec3 col, vec2 q, vec2 c, float R, float N, float S, float rotA, float gp) {
  float aa = 2.2 / gResolution.y;
  vec2 x = q - c;
  float r, ang, tooth;
  float mask = cwGearMask(x, R, N, S, rotA, aa, r, ang, tooth);

  // Soft cast shadow falling on whatever lies beneath this gear.
  vec2 xs = q - c - vec2(0.035, -0.045) * (0.6 + R / 0.4) * u_relief;
  float sh = 1.0 - smoothstep(R * 0.72, R * 1.24, length(xs));
  col *= 1.0 - 0.46 * u_relief * sh * (1.0 - mask);

  if (mask > 0.002) {
    float edgeR = R * (0.945 + 0.155 * tooth);
    float Rin = R * 0.765;
    float Rh = R * 0.25;

    // Material coordinates rotate with the gear, so the brushed sheen and
    // highlight pattern travel around with the metal.
    vec2 lx = rot(rotA) * x;
    vec2 ln = lx / max(r, 1e-4);
    float faceLight = clamp(dot(ln, normalize(vec2(-0.62, 0.78))), -1.0, 1.0);
    float grad = 0.5 + 0.5 * faceLight;
    float brushed = 0.92 + 0.08 * sin(r / R * 115.0 + 1.4 * sin(ang * 3.0 + gp));
    vec3 gcol = mix(pal(0.39), pal(0.56), grad);
    gcol = mix(gcol, pal(0.74), smoothstep(0.42, 1.0, grad) * 0.72);
    gcol *= brushed * (0.84 + 0.2 * smoothstep(Rh, Rin, r));
    // Warm bounce light from the lower-right keeps the dark side bronze, not black.
    gcol += pal(0.43) * 0.12 * smoothstep(0.1, -0.9, faceLight);

    // Sweeping anisotropic sheen.
    float sheen = pow(clamp(0.5 + 0.5 * sin(ang * 2.0 + r / R * 4.6 - 0.7 + gp), 0.0, 1.0), 2.4);
    gcol += pal(0.88) * sheen * (0.07 + 0.04 * gAudioHigh + 0.035 * gAudioBeat);

    // Bevels: outer tooth edge, inner rim, tooth crowns.
    float litSide = clamp(0.5 + 0.5 * dot(normalize(x + vec2(1e-4)), normalize(vec2(-0.65, 0.76))), 0.0, 1.0);
    float edgeHi = exp(-pow((r - edgeR + 0.012 * R) / (0.011 * R), 2.0));
    gcol += mix(pal(0.82), vec3(1.0), 0.4) * edgeHi * (0.28 + 0.72 * litSide) * u_polish * 0.62;
    float innerEdge = exp(-pow((r - Rin) / (0.011 * R), 2.0)) * smoothstep(0.35, 0.95, litSide);
    gcol += pal(0.86) * innerEdge * 0.28 * u_polish;
    float toothTip = smoothstep(0.55, 0.95, tooth) * smoothstep(R * 0.985, R * 1.075, r);
    gcol += pal(0.88) * toothTip * 0.14 * u_polish;
    // Darkened tooth roots give the rim depth.
    gcol *= 0.84 + 0.16 * smoothstep(R * 0.94, R * 1.0, r);

    // Rivets spaced around the rim.
    float rvA = (ang / TAU + 0.5) * 12.0;
    float rvF = fract(rvA) - 0.5;
    vec2 rv = vec2(rvF * TAU / 12.0 * R * 0.872, r - R * 0.872);
    float rivet = smoothstep(0.023 * R + aa, 0.012 * R, length(rv));
    gcol += pal(0.92) * rivet * 0.18 * u_polish;
    // Gold bezel around the jewel bearing.
    float bez = exp(-pow((r - Rh * 0.9) / (0.028 * R), 1.6));
    gcol = mix(gcol, pal(0.9), bez * 0.5);
    // Hub plate.
    gcol = mix(gcol, pal(0.33) * (0.8 + 0.35 * grad), smoothstep(Rh, Rh * 0.8, r) * 0.85);

    col = mix(col, gcol, mask);

    // Off-centre teal timing stud on the rim: breaks the gear's rotational
    // symmetry so every turn reads clearly, even on a slow-turning cog.
    vec2 mk = lx - R * 0.866 * vec2(cos(0.62), sin(0.62));
    float mkR = length(mk);
    float mkDot = smoothstep(0.062 * R + aa, 0.045 * R, mkR);
    float mkRing = exp(-pow((mkR - 0.062 * R) / (0.014 * R), 2.0));
    col = mix(col, pal(0.95), mkRing * 0.7 * mask);
    vec3 mkCol = mix(pal(0.1), pal(0.34), 0.45) + pal(0.44) * 0.22;
    vec2 mkh = mk - vec2(-0.018 * R, 0.018 * R);
    mkCol += vec3(0.88, 0.97, 1.0) * exp(-dot(mkh, mkh) / (R * R * 0.0007)) * (0.9 + 0.5 * gAudioBeat) * u_polish;
    col = mix(col, mkCol, mkDot * mask);

    // Enamel jewel bearing with a hard white sparkle.
    float jr = Rh * 0.56;
    float jm = smoothstep(jr + aa, jr - aa, r);
    vec3 jc = mix(pal(0.07), pal(0.32), smoothstep(jr, 0.0, r));
    jc += pal(0.18) * 0.45 * smoothstep(jr * 0.85, jr * 0.15, r);
    vec2 jh = lx - vec2(-jr * 0.34, jr * 0.37);
    jc += vec3(0.9, 0.97, 1.0) * exp(-dot(jh, jh) / (jr * jr * 0.06)) * (0.85 + 0.45 * gAudioBeat) * u_polish;
    // Tiny lower-right caustic inside the jewel.
    vec2 jl = lx - vec2(jr * 0.33, -jr * 0.3);
    jc += pal(0.5) * exp(-dot(jl, jl) / (jr * jr * 0.16)) * 0.3;
    col = mix(col, jc, jm);

    // Four-point glint that slowly twinkles on the brightest gears.
    vec2 gx = x - vec2(-R * 0.78, R * 0.72);
    float tw = pow(max(0.0, sin(gp * TAU + 1.1)), 8.0) * u_polish;
    float glint = (exp(-abs(gx.x) * 160.0) * exp(-abs(gx.y) * 700.0) + exp(-abs(gx.y) * 160.0) * exp(-abs(gx.x) * 700.0));
    col += mix(pal(0.9), vec3(1.0), 0.5) * glint * tw * 0.5 * (0.75 + 0.35 * gAudioHigh);
  }
  return col;
}

// Engraved astrolabe ring and rotating rule behind the gear train.
vec3 cwAstrolabe(vec3 col, vec2 q, float Rr, float ang, float turns, float sd, float pxq) {
  float r = length(q);
  float a = atan(q.y, q.x);
  // The engraved dial, its ticks and hour jewels stay fixed; only the golden
  // rule sweeps once around the dial per loop while the mechanism is running.
  float aq = a / TAU + 0.5 + sd * 0.031;

  // Engraved band base and multiple concentric grooves.
  float band = smoothstep(Rr - 0.115, Rr - 0.1, r) * (1.0 - smoothstep(Rr + 0.02, Rr + 0.03, r));
  vec3 gold = mix(pal(0.55), pal(0.8), 0.55);
  col = mix(col, pal(0.055) * 0.92 + pal(0.1) * 0.2, band * 0.72);
  float outerRim = exp(-pow((r - Rr) / 0.0075, 2.0));
  float innerRim = exp(-pow((r - (Rr - 0.108)) / 0.0045, 2.0));
  float midRim = exp(-pow((r - (Rr - 0.04)) / 0.0028, 2.0));
  col += gold * (outerRim * 1.25 + innerRim * 0.85 + midRim * 0.5) * u_engraving * (0.9 + 0.2 * gAudioBeat);
  // A soft gold halo spilling out of the ring.
  col += pal(0.55) * 0.12 * exp(-abs(r - Rr) * 46.0) * u_engraving * u_glow;

  // 72 engraved ticks, every sixth one long and crowned with a jewel.
  float nt = 72.0;
  float ta = aq * nt;
  float ti = floor(ta);
  float lat = abs(fract(ta) - 0.5) * (TAU / nt) * max(r, 0.2);
  float maj = step(abs(mod(ti, 6.0)), 0.5);
  float bandMinor = smoothstep(Rr - 0.078, Rr - 0.07, r) * (1.0 - smoothstep(Rr - 0.036, Rr - 0.028, r));
  float bandMajor = smoothstep(Rr - 0.102, Rr - 0.094, r) * (1.0 - smoothstep(Rr - 0.036, Rr - 0.028, r));
  float tickMin = smoothstep(0.0042 + pxq, 0.0012, lat) * bandMinor * (1.0 - maj);
  float tickMaj = smoothstep(0.007 + pxq, 0.0025, lat) * bandMajor * maj;
  float tickShade = 0.55 + 0.45 * smoothstep(Rr - 0.06, Rr - 0.02, r);
  col += gold * (tickMin * 0.72 + tickMaj * 1.25) * u_engraving * tickShade;

  // Twelve hour jewels sitting between the tick bands.
  float ja = fract(aq * 12.0) - 0.5;
  float jr = Rr - 0.058;
  vec2 jv = vec2(ja * TAU / 12.0 * jr, r - jr);
  float jd = length(jv);
  float hourIdx = floor(aq * 12.0);
  vec3 jcol = mod(hourIdx, 3.0) < 0.5 ? mix(pal(0.34), vec3(0.7, 0.95, 1.0), 0.25) : mix(pal(0.78), pal(0.97), 0.35);
  col += jcol * smoothstep(0.02 + pxq, 0.014, jd) * 0.8 * u_engraving * (0.85 + 0.35 * gAudioBeat);
  col += vec3(0.95, 0.98, 1.0) * exp(-pow(length(jv - vec2(-0.006, 0.006)) / 0.006, 2.0)) * u_engraving * 0.45;

  // Ornate rotating rule (pointer) sweeping the dial.
  float ruleTurns = turns > 0.5 ? 1.0 : 0.0;
  float pa = -ang * ruleTurns - sd * 0.54;
  vec2 rq = rot(-pa) * q;
  float rrx = rq.x;
  float halfW = 0.011 + 0.02 * smoothstep(Rr - 0.12, Rr - 0.02, rrx);
  float rule = smoothstep(halfW + pxq, halfW - pxq, abs(rq.y)) * smoothstep(0.5, 0.62, rrx) * (1.0 - smoothstep(Rr - 0.14, Rr - 0.115, rrx));
  // Forked tail and diamond tip of the rule.
  float tail = smoothstep(0.018, 0.005, abs(rq.y) - 0.05 * smoothstep(0.75, 0.42, rrx)) * smoothstep(0.34, 0.4, rrx) * (1.0 - smoothstep(0.6, 0.68, rrx));
  float tip = smoothstep(0.03 + pxq, 0.023, abs(rq.y) * 1.6 + abs(rrx - (Rr - 0.14)) * 0.8);
  float ruleM = clamp(max(rule, max(tail, tip)), 0.0, 1.0);
  float rl = clamp(0.5 + 0.5 * sign(rq.y) * -1.0, 0.0, 1.0);
  vec3 rgold = mix(pal(0.48), pal(0.86), 0.45 + 0.35 * smoothstep(rrx, 0.5, Rr));
  rgold += pal(0.98) * exp(-abs(rq.y + halfW * 0.55) * (160.0)) * 0.55;
  col = mix(col, rgold, ruleM * 0.92);
  float ruleJewel = smoothstep(0.032, 0.022, length(rq - vec2(Rr - 0.185, 0.0)));
  col = mix(col, jcol * 1.2 + vec3(0.2), ruleJewel * 0.95);

  // Faint repeating engraved arcs just inside the ring.
  float arc = abs(fract(aq * 24.0) - 0.5) * (TAU / 24.0) * r;
  float arcMark = smoothstep(0.012, 0.004, arc) * smoothstep(Rr - 0.155, Rr - 0.145, r) * (1.0 - smoothstep(Rr - 0.118, Rr - 0.112, r));
  col += pal(0.6) * arcMark * 0.4 * u_engraving;
  return col;
}

vec4 renderEffect(vec2 uv, vec2 p) {
  float ang = gPhase * TAU;
  float sd = gSeed * 0.017 + 2.9;
  vec2 ptr = toDesign(gPointer);
  float turns = floor(u_spin + 0.5);
  float fit = max(gAspect, 1.46);
  vec2 q = p * fit / max(u_size, 0.3);
  float pxq = 2.0 / gResolution.y;
  vec3 cHot = mix(pal(0.94), vec3(1.0), 0.5);
  float goldGlow = u_glow * (1.0 + 0.12 * gAudioBass + 0.18 * gAudioBeat);

  // ---- Midnight workshop backdrop --------------------------------------------
  float rq = length(q);
  vec3 col = pal(0.0) * 0.84;
  col += pal(0.13) * 0.34 * exp(-rq * 1.15);
  // Clouds of darkened patina and distant gold dust in the deep.
  vec2 nq = q * 1.15 + vec2(sd * 0.8, sd * 0.3) + circ(ang, 0.24);
  float neb = fbm(nq + 0.7 * vec2(fbm(nq * 0.8 + 3.3, 2), fbm(nq * 0.8 + 7.1, 2)), 4);
  col += pal(0.16) * smoothstep(-0.1, 0.6, neb) * 0.22;
  col += pal(0.3) * 0.07 * exp(-max(rq - 0.55, 0.0) * 1.4) * smoothstep(-0.2, 0.6, neb);
  // Distant pinprick stars behind the mechanism.
  vec2 sp = vec2(uv.x * gAspect, uv.y) * 88.0 + vec2(sd * 3.7, sd * 2.1);
  vec2 sc = floor(sp);
  vec2 sf = fract(sp) - 0.5;
  float sh = hash21(sc + 4.1);
  vec2 so = (hash22(sc * 1.7 + 1.9) - 0.5) * 0.68;
  float star = smoothstep(0.08, 0.0, length(sf - so)) * step(0.9, sh);
  col += mix(pal(0.8), vec3(1.0), 0.45) * star * (0.5 + 0.5 * sin(ang * 2.0 + sh * 70.0)) * 0.7 * smoothstep(0.55, 1.15, length(q));

  // ---- Astrolabe --------------------------------------------------------------
  float Rr = clamp(max(gAspect, 1.46) * 0.86, 1.08, 1.52);
  col = cwAstrolabe(col, q, Rr, ang, turns, sd, pxq);

  // ---- Gear train -------------------------------------------------------------
  float R0 = 0.44;
  float N0 = 24.0;
  float S0 = 6.0;
  float Rs = 0.30;
  float Ns = 16.0;
  float Ss = 4.0;
  float Rside = 0.26;
  float Nside = 12.0;
  float Sside = 6.0;
  float Rpin = 0.125;
  float Npin = 6.0;
  float Spin = 3.0;
  float D = R0 + Rs;
  float rotC = ang * turns + sd * 0.37;

  // Two mirrored outer trains: side gear, pinion and the meshing satellite.
  for (int k = 0; k < 2; k++) {
    float sideSign = k == 0 ? 1.0 : -1.0;
    float fi = float(k);
    vec2 cSide = vec2(sideSign * 1.18, -0.02 + 0.05 * sideSign);
    vec2 cSat = vec2(sideSign * D * 0.70711, D * 0.70711);
    vec2 pdir = normalize(cSat - cSide);
    vec2 cPin = cSide + pdir * (Rside + Rpin);
    float phiP = atan(pdir.y, pdir.x);
    float rotSide = ang * turns + sd * 0.61 + fi * 1.37 + (sideSign > 0.0 ? 0.0 : 0.7);
    // cwMeshRot already carries the pinion's reverse -Nside/Npin gearing.
    float rotPin = cwMeshRot(Nside, Npin, phiP, rotSide);
    float gp = gPhase + fi * 0.37 + (sideSign > 0.0 ? 0.0 : 0.21);
    col = cwGearLayer(col, q, cPin, Rpin, Npin, Spin, rotPin, gp);
    col = cwGearLayer(col, q, cSide, Rside, Nside, Sside, rotSide, gp + 0.19);
    // Vertical support arm from the side gear toward the centre.
    vec2 armA = vec2(sideSign * 0.64, 0.08);
    vec2 armB = vec2(sideSign * 1.02, -0.13);
    vec2 ab = armB - armA;
    float h = clamp(dot(q - armA, ab) / dot(ab, ab), 0.0, 1.0);
    float ad = length(q - (armA + ab * h));
    float arm = smoothstep(0.018 + pxq, 0.011, ad) * step(0.04, ad + 0.012) * smoothstep(0.0, 0.1, h) * smoothstep(1.0, 0.9, h);
    col = mix(col, mix(pal(0.36), pal(0.62), 0.5) + pal(0.85) * exp(-abs(ad - 0.011) * 260.0) * 0.5, arm * 0.8);
  }

  // Four satellite gears, each meshing with the central sun gear.
  for (int k = 0; k < 4; k++) {
    float fk = float(k);
    float phi = (fk + 0.5) * PI * 0.5 + (fract(sd * 0.137) - 0.5) * 0.04;
    vec2 cS = D * vec2(cos(phi), sin(phi));
    // cwMeshRot already carries the satellite's reverse -N0/Ns gearing.
    float rotS = cwMeshRot(N0, Ns, phi, rotC);
    float gp = gPhase + 0.21 + fk * 0.23;
    col = cwGearLayer(col, q, cS, Rs, Ns, Ss, rotS, gp);
  }

  // The great sun gear crowns the train.
  col = cwGearLayer(col, q, vec2(0.0), R0, N0, S0, rotC, gPhase + 0.42);

  // ---- Floating gold dust -----------------------------------------------------
  float dustAmt = u_dust;
  if (dustAmt > 0.01) {
    vec2 dp = (uv * vec2(gAspect, 1.0) + vec2(sd * 0.1, 0.0)) * 58.0;
    dp += vec2(0.35, 0.5) * sin(ang + vec2(0.0, 1.9));
    vec2 dc = floor(dp);
    vec2 df = fract(dp) - 0.5;
    float dh = hash21(dc + 2.7);
    vec2 doff = (hash22(dc * 1.31 + 4.1) - 0.5) * 0.6;
    float dd = length(df - doff);
    float mote = smoothstep(0.075, 0.0, dd) * step(0.84, dh);
    float tw = pow(0.5 + 0.5 * sin(ang * 3.0 + dh * 90.0), 2.0);
    vec3 dcol = mix(pal(0.72), pal(0.97), fract(dh * 7.3));
    col += dcol * mote * (0.35 + 0.95 * tw + 0.5 * gAudioHigh) * dustAmt * 0.8;
    // Large soft bokeh dust in the foreground.
    vec2 bp = uv * vec2(gAspect, 1.0) * 15.0 + vec2(0.4, 0.3) * cos(ang + 1.1);
    vec2 bc = floor(bp);
    vec2 bf = fract(bp) - 0.5;
    float bh = hash21(bc * 1.7 + 6.3);
    float bk = smoothstep(0.26, 0.08, length(bf - (hash22(bc * 1.3 + 2.1) - 0.5) * 0.6)) * step(0.86, bh);
    col += mix(pal(0.55), pal(0.86), 0.45) * bk * dustAmt * 0.12 * (0.6 + 0.4 * sin(ang * 2.0 + bh * 40.0));
  }

  // ---- Interaction ------------------------------------------------------------
  vec2 pd = p - ptr;
  float pd2 = dot(pd, pd);
  col += pal(0.9) * exp(-pd2 * 9.0) * gInteraction * 0.2;
  col += cHot * exp(-pd2 * 70.0) * gInteraction * 0.55;
  col += cHot * pulseRing(p, 1.22, 0.055) * 0.85;
  col += pal(0.72) * pulseRing(p, 0.92, 0.2) * 0.34;
  col += pal(0.52) * pulseRing(p, 1.55, 0.12) * 0.22;
  // Escapement flash: clicks and beats wake every jewel and bevel.
  float flash = 0.6 * gPulse + 0.3 * gAudioBeat;
  col += pal(0.82) * flash * 0.12 * smoothstep(0.3, 1.25, rq) * (1.0 - smoothstep(1.25, 1.75, rq));

  col *= goldGlow;
  // Warm/cool vignette framing the dial.
  col *= 1.0 - 0.3 * smoothstep(0.8, 1.72, length(p * vec2(0.86, 1.0)));
  return vec4(max(col, 0.0), 1.0);
}
`
