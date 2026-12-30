// Storm Chaser — flying beside a rotating supercell at dusk. The horizon banks
// and swings as the camera circles the storm; a logarithmic spiral mesocyclone
// churns overhead, a tapered condensation funnel snakes down to the plains,
// and a wet highway with streaming lane dashes leads straight into the debris
// cloud. Forked cloud-to-ground lightning strikes on a seamless schedule (and on
// click), sheet-lightning flashes through the cloud deck, and wind-driven rain
// sweeps across the frame.
export const STORM_CHASER_SHADER = /* glsl */ `
// ---- Lightning helpers -------------------------------------------------------
float scN1(float x, float seed) {
  float i = floor(x);
  float f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(hash11(i + seed), hash11(i + 1.0 + seed), f);
}

float scJag(float x, float seed) {
  return (scN1(x, seed) - 0.5) * 2.0
       + (scN1(x * 2.7 + 5.0, seed + 3.7) - 0.5) * 0.9
       + (scN1(x * 6.1 + 2.0, seed + 9.1) - 0.5) * 0.4;
}

// A forked-free jagged bolt from A to B drawn as a hot core with a wide glow.
float scBolt(vec2 P, vec2 A, vec2 B, float seed, float w) {
  vec2 ab = B - A;
  float len = max(length(ab), 1e-4);
  vec2 dir = ab / len;
  vec2 nrm = vec2(-dir.y, dir.x);
  vec2 rel = P - A;
  float t = dot(rel, dir) / len;
  float lat = dot(rel, nrm);
  float tc = clamp(t, 0.0, 1.0);
  float env = pow(max(sin(tc * PI), 1e-4), 0.5);
  float off = (scJag(tc * 7.0 + 0.3, seed) * 0.085 + scJag(tc * 2.7 + 1.0, seed + 17.0) * 0.055) * len * env;
  float d = abs(lat - off);
  float core = exp(-pow(d / (w * 0.55 + 0.0006), 2.0));
  float glow = exp(-d / (w * 3.2)) * 0.42 + exp(-d / (w * 10.0)) * 0.14;
  return (core + glow) * smoothstep(0.0, 0.03, tc) * smoothstep(1.0, 0.95, tc);
}

// Envelope of the k-th scheduled strike (four per loop).
float scEnv(float fk, float phase, float sd) {
  float t0 = fk < 0.5 ? 0.10 : fk < 1.5 ? 0.34 : fk < 2.5 ? 0.56 : 0.80;
  float age = fract(phase - t0 + 1.0);
  float dur = 0.10 + 0.02 * hash11(fk * 2.3 + sd);
  if (age >= dur) return 0.0;
  float a = age / dur;
  float e = exp(-a * 4.2) * (0.6 + 0.4 * sin(a * 88.0 + fk * 2.1 + sd));
  return max(e, 0.0) * (1.0 - smoothstep(0.85, 1.0, a));
}

vec2 scFromU(vec2 u, float fit, float hy) {
  return vec2(u.x * fit, hy + u.y * fit);
}

// Wind-blown rain streak layer. q.y advances with gPhase, so drops fall down.
float scRain(vec2 P, float hy, float seed, float slant, float cols, float rows, float speed, float density) {
  vec2 q = P + vec2(P.y - hy) * vec2(slant, 0.0);
  q.x *= cols;
  q.y *= rows;
  q.y += gPhase * speed;
  vec2 ci = floor(q);
  vec2 cf = fract(q);
  float h = hash11(ci.x * 7.13 + seed * 1.7);
  float row = hash11(ci.x * 1.31 + ci.y * 2.17 + seed);
  float present = step(0.38, h);
  float xPos = 0.2 + 0.6 * row;
  float dx = (cf.x - xPos) / cols;
  float width = 0.0014 + 0.0014 * hash11(ci.x * 3.7 + ci.y * 1.3 + seed);
  float len = 0.3 + 0.38 * hash11(ci.x * 5.1 + ci.y * 4.3 + seed);
  float yStart = 0.12 + 0.65 * hash11(ci.x * 2.9 + ci.y * 6.1 + seed);
  float yEnd = min(yStart + len, 0.98);
  float seg = smoothstep(yStart, yStart + 0.1, cf.y) * (1.0 - smoothstep(yEnd - 0.14, yEnd, cf.y));
  float streak = exp(-pow(dx / width, 2.0)) * seg;
  return present * streak * density * (0.6 + 0.4 * hash11(ci.x * 9.3 + ci.y + seed * 3.0));
}

vec4 renderEffect(vec2 uv, vec2 p) {
  float ang = gPhase * TAU;
  float sd = gSeed * 0.017 + 3.1;
  vec2 ptr = toDesign(gPointer);
  float fit = 1.0 / max(gAspect, 1.0);
  float hy = -0.17 * fit;

  // ---- Scheduled strikes + click strike: compute flash and envelopes ----------
  float flash = 0.0;
  for (int k = 0; k < 4; k++) {
    float fk = float(k);
    flash += scEnv(fk, gPhase, sd) * (0.9 + 0.35 * hash11(fk * 4.1 + 2.0 + sd));
  }
  float cEnv = pow(clamp(gPulse, 0.0, 1.0), 1.5) * step(0.01, gPulse);
  flash += cEnv * 0.45 + gAudioBeat * 0.38 + gAudioBass * 0.06;
  float stormFlash = clamp(flash, 0.0, 2.4) * u_lightning;
  float flight = floor(u_flight + 0.5);
  float flyK = flight < 0.5 ? 0.15 : (flight < 1.5 ? 1.0 : 1.55);
  float turb = clamp(u_turbulence, 0.2, 2.0);

  // ---- Camera: banked, panning chase-plane circling the storm ------------------
  float bank = flyK * (0.145 * sin(ang + 0.7 + sd * 0.2) + 0.065 * sin(ang * 2.0 + 1.2) + 0.045 * turb * sin(ang * 3.0 + 2.2))
             + 0.24 * ptr.x * gInteraction * fit + 0.035 * gAudioMid * sin(ang * 2.0 + 0.4)
             + 0.05 * gPulse * sin(ang + 1.0);
  vec2 pan = flyK * vec2(0.15 * sin(ang + 0.4 + sd * 0.1) + 0.05 * sin(ang * 2.0 + 1.6),
                         0.045 * sin(ang * 2.0 + 0.7 + sd * 0.1))
           + gInteraction * vec2(ptr.x * 0.16, -ptr.y * 0.09)
           + (gPulsePos - ptr) * 0.05 * gPulse;
  vec2 P = rot(-bank) * (p - pan);   // rolled world-space point
  vec2 U = vec2(P.x, P.y - hy) / fit; // isotropic storm units: horizon y = 0

  // ---- Sky and supercell cloud deck ---------------------------------------------
  vec3 col = vec3(0.0);
  float yU = U.y;
  if (yU > -0.04) {
    // Dusk gradient: ember horizon -> dusty coral/steel -> deep storm indigo.
    vec3 horizonC = mix(pal(0.62), pal(0.42), smoothstep(0.0, 0.22, yU + 0.03 * sin(U.x * 1.7 + 0.8)));
    vec3 midC = mix(pal(0.38), pal(0.25), smoothstep(0.12, 0.5, yU + 0.08 * U.x));
    vec3 topC = mix(pal(0.14), pal(0.035), smoothstep(0.35, 1.1, yU));
    vec3 baseSky = mix(horizonC, midC, smoothstep(0.02, 0.34, yU + 0.02 * sin(U.x * 2.1)));
    baseSky = mix(baseSky, topC, smoothstep(0.24, 0.82, yU + 0.08 * U.x));
    col = baseSky;
    // Sunset afterglow low on the left horizon.
    float glow = exp(-pow((U.x + 0.58) / 0.7, 2.0) - pow(max(yU, 0.0) / 0.21, 2.0));
    col += pal(0.74) * glow * 0.22 * u_glow;
    col += pal(0.56) * 0.05 * exp(-max(yU, 0.0) * 5.0) * u_glow;

    // Log-spiral mesocyclone in a perspective-flattened sky plane.
    vec2 su = vec2(U.x, yU * 1.95);
    vec2 vc = vec2(0.09, 0.67 + 0.025 * sin(ang * 2.0 + sd));
    vec2 d = su - vc;
    float rc = length(d) + 1e-3;
    float ac = atan(d.y, d.x);
    float swA = ac + ang + 1.28 * log(rc + 0.28) + 0.42 * sin(ang * 2.0 + rc * 2.2)
              + 0.26 * sin(ac * 3.0 - ang * 2.0 + 0.5);
    vec2 dirC = vec2(cos(swA), sin(swA));
    vec2 nq = dirC * (1.05 + 0.45 * rc) + vec2(rc * 2.05 + sd * 1.3, sd * 0.7) + circ(ang, 0.32);
    vec2 nw = vec2(fbm(nq * 0.8 + vec2(sd, 2.1), 2), fbm(nq * 0.8 + vec2(6.3, sd), 2));
    float n1 = fbm(nq + 0.62 * turb * nw, 4);
    float n2 = fbm(nq * 2.15 + dirC.yx * 1.4 + vec2(3.7, 0.8) + circ(ang + 1.7, 0.36), 3);
    float rid = ridged(nq * 1.55 + vec2(rc * 1.9 + sd, sd * 1.1) + circ(ang + 2.2, 0.3), 3);
    float dens = n1 * 0.68 + n2 * 0.28 + rid * 0.3 * (0.65 + 0.35 * u_clouds);
    float deck = smoothstep(-0.08, 0.5, dens * (0.78 + 0.22 * u_clouds));
    deck = clamp(deck * u_clouds, 0.0, 1.0);
    // Lowering wall cloud near the vortex base (where the funnel attaches).
    float rw = length(vec2((U.x - 0.02) * 1.1, (yU - 0.37) * 2.1));
    float wall = exp(-rw * rw * 3.4);
    deck = clamp(deck + wall * 0.38, 0.0, 1.0);
    // Keep a glowing slit of sunset sky above the horizon.
    float cut = smoothstep(0.03, 0.15, yU + 0.05 * sin(U.x * 2.2 + 0.7) + 0.025 * sin(ang + U.x));
    deck *= cut;

    vec3 cDark = mix(pal(0.09), pal(0.35), clamp(0.16 + 0.55 * n2 + 0.32 * rid, 0.0, 1.0));
    vec3 cLit = mix(pal(0.46), pal(0.68), 0.5 + 0.32 * n1);
    float lowLit = exp(-max(yU, 0.0) * 2.2) * (0.52 + 0.48 * smoothstep(0.9, -0.6, U.x));
    float rimC = smoothstep(0.08, 0.58, deck) * (1.0 - smoothstep(0.66, 0.95, deck));
    vec3 cloudCol = cDark * (0.74 + 0.5 * deck);
    // Billowing mid-tones and warm sunset rims.
    cloudCol += cLit * (rimC * 0.52 + 0.1 + rid * 0.18) * lowLit * 0.82 * u_glow;
    cloudCol += pal(0.74) * (rimC * 0.42 + pow(max(n1 - 0.25, 0.0), 2.0) * 0.28) * lowLit * 0.8 * u_glow;
    cloudCol += pal(0.5) * pow(max(rid, 0.0), 1.5) * 0.2 * (0.32 + 0.68 * lowLit);
    cloudCol += pal(0.58) * 0.16 * exp(-max(yU, 0.0) * 2.1) * deck * lowLit * u_glow;
    // Blue-white lightning blooming inside the cloud bodies.
    cloudCol += vec3(0.6, 0.7, 1.0) * stormFlash * (0.16 + 0.95 * deck) * (0.45 + 0.65 * n1) * 0.62;
    col = mix(col, cloudCol, deck * 0.95);
    // Thin ragged scud streaming under the cloud base.
    float scudMask = smoothstep(0.02, 0.08, yU) * (1.0 - smoothstep(0.16, 0.3, yU));
    float scud = fbm(vec2(U.x * 4.2 + 0.8 * sin(ang + yU * 3.0), yU * 13.0 + sd + 0.4 * sin(ang * 2.0 + U.x * 3.0)), 3);
    col += pal(0.17) * smoothstep(0.25, 0.8, scud) * scudMask * 0.32;
  }

  // ---- Plains and the streaming highway -----------------------------------------
  float xBot = -0.012 + 0.06 * sin(ang * 2.0 + 0.9);
  if (yU <= 0.02) {
    float yn = max(-yU, 0.0);
    float z = 1.0 / max(yn, 0.012);
    vec3 gcol = mix(pal(0.075), pal(0.022), smoothstep(0.0, 0.55, yn));
    // Rolling field texture in perspective.
    float field = fbm(vec2(U.x * z * 0.7 + sd, z * 0.62 + sd * 1.3), 3);
    gcol += pal(0.22) * 0.3 * smoothstep(0.26, 0.8, field) * smoothstep(0.02, 0.3, yn);
    gcol += pal(0.36) * 0.1 * smoothstep(0.35, 0.85, fbm(vec2(U.x * 3.1 + 1.3, z * 0.9 + sd), 2)) * smoothstep(0.02, 0.22, yn);
    // Wet horizon sheen reflecting the sunset.
    gcol += pal(0.56) * 0.16 * exp(-yn * 8.0) * exp(-pow((U.x + 0.5) / 0.95, 2.0)) * u_glow;
    // Two-lane highway leading into the storm.
    float rw = 0.02 + 0.44 * yn;
    float rx = (U.x - xBot * 0.6) / rw;
    float road = (1.0 - smoothstep(0.93, 1.0, abs(rx))) * smoothstep(0.0, 0.018, yn);
    if (road > 0.002) {
      vec3 asphalt = mix(pal(0.028), pal(0.09), 0.35 + 0.45 * fbm(vec2(rx * 5.5 + sd, z * 1.1 + sd), 2));
      // Sunset sheen smeared along the wet road.
      float sheen = exp(-pow((rx + 0.22) / 0.5, 2.0)) * (0.55 + 0.45 * sin(z * 1.1 - ang * 4.0 + 1.6 * sin(rx * 5.0)));
      asphalt += pal(0.56) * sheen * 0.16 * exp(-yn * 0.7) * u_glow;
      // Streaming centre dashes (three whole cycles per loop, moving toward camera).
      float df = fract(z * 0.55 + gPhase * 3.0);
      float dash = smoothstep(0.52, 0.6, df) * (1.0 - smoothstep(0.9, 0.97, df));
      dash *= (1.0 - smoothstep(0.07, 0.12, abs(rx)));
      asphalt += mix(pal(0.82), vec3(1.0), 0.3) * dash * 0.62;
      // Edge lines.
      asphalt += pal(0.7) * smoothstep(0.03, 0.008, abs(abs(rx) - 0.87)) * 0.2 * exp(-yn * 1.4);
      // Lightning glare on the wet surface.
      asphalt += vec3(0.55, 0.65, 0.92) * stormFlash * 0.22 * (0.5 + 0.5 * field) * exp(-yn * 2.0);
      gcol = mix(gcol, asphalt, road * 0.96);
    }
    gcol += vec3(0.52, 0.62, 0.9) * stormFlash * 0.16 * exp(-yn * 4.2) * (0.6 + 0.4 * field);
    gcol = mix(gcol, mix(pal(0.3), pal(0.5), 0.45) * 0.5, exp(-yn * 22.0) * 0.45);
    col = gcol;
  }

  // ---- Distant tree line and low hills along the horizon ---------------------------
  if (yU > -0.06 && yU < 0.13) {
    float hill = 0.026 + 0.016 * sin(U.x * 2.2 + sd * 0.7) + 0.012 * sin(U.x * 5.1 + 1.7)
               + 0.02 * (fbm(vec2(U.x * 3.4 + sd, 1.7), 3) - 0.5);
    float treeTop = hill + 0.012 * pow(max(sin(U.x * 46.0 + sd * 2.0) * sin(U.x * 17.0 + 0.7), 0.0), 0.6)
                  + 0.007 * sin(U.x * 73.0 + 2.0);
    float treeMask = smoothstep(treeTop + 0.006, treeTop - 0.006, yU) * smoothstep(-0.06, -0.02, yU);
    vec3 treeCol = pal(0.024) * 0.62 + pal(0.12) * (0.1 + 0.1 * smoothstep(-0.02, 0.05, yU));
    treeCol += pal(0.5) * 0.06 * exp(-pow((U.x + 0.55) / 0.8, 2.0)) * u_glow;
    col = mix(col, treeCol, treeMask * 0.94);
  }

  // ---- The condensation funnel ---------------------------------------------------
  float xTop = 0.02 + 0.1 * sin(ang + 0.4 + sd * 0.3);
  float yNorm = clamp(yU / 0.48, 0.0, 1.0);
  float xc = mix(xBot, xTop, smoothstep(0.0, 1.0, yNorm));
  xc += 0.04 * turb * sin(yU * 9.5 - ang * 2.0 + 1.1) * smoothstep(0.0, 0.32, yU);
  float hw = mix(0.078, 0.33, pow(yNorm, 1.5)) * (1.0 + 0.05 * gAudioBass) * clamp(u_funnel, 0.4, 1.8);
  hw += 0.105 * exp(-pow(yU / 0.085, 2.0)) * clamp(u_funnel, 0.5, 1.6);
  if (yU > -0.08 && yU < 0.68) {
    float xf = (U.x - xc) / hw;
    float yMask = smoothstep(-0.012, 0.02, yU) * (1.0 - smoothstep(0.48, 0.6, yU));
    float fMask = (1.0 - smoothstep(0.975, 1.015, abs(xf))) * yMask * smoothstep(-0.14, 0.02, yU);
    // Haze hugging the funnel silhouette.
    float halo = exp(-abs(xf) * 1.25) * yMask * smoothstep(0.02, 0.12, yU) * 0.11;
    col += mix(pal(0.1), pal(0.34), 0.4) * halo * (1.0 + 0.7 * stormFlash);
    if (fMask > 0.002) {
      float phi = asin(clamp(xf, -1.0, 1.0));
      float swF = ang * 3.0 + phi * 2.3 + 10.5 * yU + 1.35 * sin(ang * 2.0 + yU * 8.0 + phi * 2.0);
      vec2 fq = vec2(cos(swF), sin(swF)) * (1.15 + 0.45 * yU) + vec2(yU * 6.6 + sd, phi * 1.3 + sd * 0.8) + circ(ang, 0.3);
      float fn = fbm(fq + 0.5 * vec2(fbm(fq * 0.8 + 2.1, 2), fbm(fq * 0.8 + 5.7, 2)), 4);
      float fn2 = fbm(fq * 2.25 + vec2(4.1, sd) + circ(ang + 1.1, 0.3), 3);
      float ribs = 0.5 + 0.5 * sin(yU * 52.0 - ang * 4.0 + phi * 4.0 + 4.0 * fn + 1.6 * sin(phi * 3.0 + ang));
      ribs = smoothstep(0.2, 0.86, ribs);
      float edge = sqrt(max(1.0 - xf * xf, 0.0));
      float side = clamp(-xf, 0.0, 1.0);
      vec3 fcol = mix(pal(0.06), pal(0.28), 0.25 + 0.65 * fn);
      fcol += pal(0.46) * ribs * (0.14 + 0.26 * fn2) * (0.25 + 0.75 * edge) * 0.85;
      // Amber sunset rim on the left flank and a cool bounce on the right.
      fcol += pal(0.72) * pow(side, 1.55) * (0.24 + 0.5 * fn) * edge * 0.95 * u_glow;
      fcol += pal(0.38) * 0.22 * (1.0 - side) * edge * (0.4 + 0.6 * fn2);
      fcol += vec3(0.62, 0.73, 1.0) * stormFlash * (0.5 + 0.9 * fn) * (0.32 + 0.68 * edge) * 0.95;
      fcol *= 0.58 + 0.42 * edge;
      fcol *= 1.0 - 0.42 * smoothstep(0.3, 0.56, yU);
      col = mix(col, fcol, fMask);
    }
  }

  // ---- Swirling debris cloud at the funnel base ----------------------------------
  {
    float ye = 0.022;
    vec2 db = vec2((U.x - xBot) / 0.36, (yU - ye) / 0.082);
    float dbR = length(db) + 1e-3;
    float dbA = atan(db.y, db.x);
    float swD = dbA - ang * 2.0 + 2.1 * log(dbR + 0.2);
    vec2 dd = vec2(cos(swD), sin(swD)) * (1.0 + dbR * 1.35) + vec2(dbR * 2.2 + sd, sd * 0.6) + circ(ang, 0.34);
    float dn = fbm(dd, 3);
    float dbMask = (1.0 - smoothstep(0.45, 1.18, dbR)) * (0.38 + 0.62 * smoothstep(-0.15, 0.55, dn));
    dbMask *= smoothstep(-0.8, -0.1, dbA + 0.3 * dn); // keep the dust cloud from filling the whole ellipse
    vec3 dcol = mix(pal(0.07), pal(0.26), 0.25 + 0.55 * dn);
    dcol += pal(0.56) * 0.34 * smoothstep(0.15, 0.8, dn) * exp(-max(yU, 0.0) * 5.0) * u_glow;
    dcol += vec3(0.52, 0.62, 0.9) * stormFlash * 0.22 * (0.4 + 0.6 * dn);
    col = mix(col, dcol, dbMask * 0.78);
    // Orbiting debris and dust specks around the base.
    for (int i = 0; i < 10; i++) {
      float fi = float(i);
      float orb = ang * (1.0 + mod(fi, 2.0)) + fi * 1.9;
      float rad = 0.05 + 0.22 * hash11(fi * 3.7 + sd);
      vec2 dp = vec2(xBot + cos(orb) * rad, 0.025 + 0.018 * sin(fi * 2.3) + sin(orb) * rad * 0.19);
      vec2 dv = (U - dp) / vec2(1.0, 1.6);
      float spk = exp(-dot(dv, dv) * 52000.0) * (0.55 + 0.45 * sin(orb * 3.0 + fi));
      col += mix(pal(0.55), pal(0.82), 0.4) * spk * 0.8 * (1.0 + 0.6 * stormFlash);
    }
  }

  // ---- Lightning bolts (scheduled + click) ---------------------------------------
  vec3 boltCol = vec3(0.82, 0.88, 1.0);
  float xr = min(gAspect, 1.75) * 0.72;
  for (int k = 0; k < 4; k++) {
    float fk = float(k);
    float e = scEnv(fk, gPhase, sd);
    if (e > 0.012) {
      float seed = fk * 7.7 + sd * 1.3;
      float ax = mix(-xr, xr, hash11(fk * 5.3 + 1.2 + sd));
      float bx2 = clamp(ax + (hash11(fk * 2.9 + 5.1 + sd) - 0.5) * 0.6, -xr * 1.08, xr * 1.08);
      float ay = 0.34 + 0.16 * hash11(fk * 4.7 + 3.3 + sd);
      vec2 A = scFromU(vec2(ax, ay), fit, hy);
      vec2 B = scFromU(vec2(bx2, -0.015), fit, hy);
      float w = 0.0034 + 0.0008 * hash11(fk * 3.1 + sd);
      float bI = e * u_lightning;
      col += boltCol * scBolt(P, A, B, seed, w) * bI * 2.5;
      // Two forked branches peeling off the main channel.
      vec2 ab = B - A;
      float len = length(ab);
      vec2 nrm = normalize(vec2(-ab.y, ab.x));
      for (int j = 0; j < 2; j++) {
        float fj = float(j);
        float tb = 0.26 + 0.2 * fj + 0.16 * hash11(fk * 3.3 + fj * 5.1 + sd);
        float tbEnv = pow(max(sin(tb * PI), 1e-4), 0.5);
        float offB = (scJag(tb * 7.0 + 0.3, seed) * 0.085 + scJag(tb * 2.7 + 1.0, seed + 17.0) * 0.055) * len * tbEnv;
        vec2 S = mix(A, B, tb) + nrm * offB;
        float sideB = hash11(fk * 2.1 + fj * 7.7 + 4.0 + sd) > 0.5 ? 1.0 : -1.0;
        vec2 E = S + normalize(ab) * len * (0.2 + 0.16 * hash11(fk + fj * 3.0 + sd)) + nrm * sideB * len * (0.16 + 0.2 * hash11(fk * 5.0 + fj + sd));
        E.x = clamp(E.x, -xr * 1.15, xr * 1.15);
        col += boltCol * scBolt(P, S, E, seed + 31.0 + fj * 11.0, w * 0.62) * bI * 1.5;
      }
    }
  }
  if (cEnv > 0.012) {
    vec2 CA = gPulsePos + vec2(0.04 * fit, 0.34 * fit);
    vec2 CB = vec2(gPulsePos.x, clamp(gPulsePos.y, hy - 0.22 * fit, hy + 0.26 * fit));
    vec2 cab = CB - CA;
    float cl = max(length(cab), 1e-3);
    vec2 cn = normalize(vec2(-cab.y, cab.x));
    float cbI = cEnv * u_lightning;
    col += boltCol * scBolt(P, CA, CB, 92.3 + sd, 0.0023) * cbI * 1.38;
    for (int j = 0; j < 2; j++) {
      float fj = float(j);
      float tb = 0.34 + 0.2 * fj;
      float offC = (scJag(tb * 7.0 + 0.3, 92.3 + sd) * 0.085 + scJag(tb * 2.7 + 1.0, 92.3 + sd + 17.0) * 0.055) * cl * pow(max(sin(tb * PI), 1e-4), 0.5);
      vec2 S = mix(CA, CB, tb) + cn * offC;
      float sideC = fj < 0.5 ? -1.0 : 1.0;
      vec2 E = S + normalize(cab) * cl * (0.22 + 0.12 * fj) + cn * sideC * cl * (0.24 + 0.1 * fj);
      col += boltCol * scBolt(P, S, E, 140.0 + fj * 9.0 + sd, 0.0017) * cbI * 0.78;
    }
  }

  // ---- Wind-driven rain ------------------------------------------------------------
  float rainAmt = clamp(u_rain, 0.0, 1.5);
  if (rainAmt > 0.01) {
    float rA = scRain(P, hy, 1.0 + sd, -0.36, 36.0, 1.5, 14.0, 0.85);
    float rB = scRain(P, hy, 5.0 + sd, -0.44, 22.0, 1.1, 10.0, 0.8);
    float rC = scRain(P, hy, 9.0 + sd, -0.3, 52.0, 2.1, 20.0, 0.6);
    vec3 rainCol = mix(pal(0.7), vec3(0.9, 0.95, 1.0), 0.5);
    col += rainCol * (rA * 0.17 + rB * 0.23) * rainAmt * (0.8 + 0.3 * stormFlash + 0.2 * gAudioHigh);
    col += mix(pal(0.5), pal(0.78), 0.5) * rC * 0.11 * rainAmt;
  }

  // ---- Interaction -------------------------------------------------------------------
  vec2 pd = p - ptr;
  float pd2 = dot(pd, pd);
  // Rings only paint over dark areas, so they never push bright clouds or the
  // sunset horizon past the bloom threshold into a white flare.
  float darkBg = 1.0 - smoothstep(0.035, 0.2, dot(col, vec3(0.333)));
  col += mix(pal(0.5), pal(0.74), 0.5) * exp(-pd2 * 9.0) * gInteraction * 0.07 * darkBg;
  col += mix(pal(0.78), vec3(1.0), 0.45) * exp(-pd2 * 70.0) * gInteraction * (0.2 + 0.12 * gAudioHigh) * (0.35 + 0.65 * darkBg);
  col += mix(pal(0.78), vec3(1.0), 0.45) * pulseRing(p, 1.25, 0.035) * 0.4 * darkBg;
  col += pal(0.58) * pulseRing(p, 0.94, 0.16) * 0.09 * darkBg;
  // Beat pressure ring rolling outward from the storm's heart.
  vec2 stormC = vec2(0.02 * fit, hy + 0.2 * fit);
  float sr = length(p - stormC);
  col += mix(pal(0.66), vec3(0.9, 0.95, 1.0), 0.5) * gAudioBeat * exp(-pow((sr - (1.0 - gAudioBeat) * 1.5) * 6.5, 2.0)) * 0.24 * darkBg;

  // ---- Finish --------------------------------------------------------------------------
  col *= 1.0 + 0.08 * gAudioLevel + 0.1 * gAudioBeat;
  col *= 1.0 - 0.4 * smoothstep(0.82, 1.88, length(p * vec2(0.84, 1.0)));
  col += (hash21(gl_FragCoord.xy + gPhase * 19.0) - 0.5) * 0.012;
  return vec4(max(col, 0.0), 1.0);
}
`
