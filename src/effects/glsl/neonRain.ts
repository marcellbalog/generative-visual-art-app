// Neon Rain — a rain-slick cyberpunk avenue in one-point perspective. Two
// canyons of shuttered towers, lit windows and vertical neon glyph signs recede
// into a glowing haze while hover cars streak across the sky and an eclipsed
// neon moon hangs over the vanishing point. The wet street mirrors every sign
// and window through rippling puddles. The camera can fly forward down the
// avenue: the streetscape repeats every eight blocks, so integer periods per
// loop stay perfectly seamless. Click to send a ripple across the road.
export const NEON_RAIN_SHADER = /* glsl */ `
const float NR_W = 0.94;
const float NR_H = 0.24;
const float NR_L = 2.5;
const float NR_BLOCKS = 8.0;
const float NR_REP = 20.0; // NR_L * NR_BLOCKS

// Sky, stars, storm clouds and the eclipsed neon moon.
vec3 nrSky(vec2 P, float hy, float vpX, float ang, float sd) {
  vec2 d = P - vec2(vpX, hy);
  vec3 col = mix(pal(0.17) * 0.7, pal(0.025) * 0.95, smoothstep(0.0, 0.58, d.y));
  col += pal(0.55) * exp(-max(d.y, 0.0) * 8.5) * exp(-abs(d.x) * 1.25) * 0.2;
  col += pal(0.34) * exp(-max(d.y, 0.0) * 4.5) * exp(-abs(d.x) * 0.9) * 0.1;

  // Bruised storm clouds drifting across the canyon mouth.
  vec2 cq = vec2(d.x * 1.85 + sd * 0.6, d.y * 4.7 - 0.3) + circ(ang, 0.26) * vec2(1.0, 0.45);
  vec2 cw = vec2(fbm(cq * 0.85 + vec2(sd, 3.1), 3), fbm(cq * 0.85 + vec2(5.7, sd), 3));
  float cl = fbm(cq + cw * 0.9, 4);
  float cMask = smoothstep(-0.1, 0.48, cl) * smoothstep(0.0, 0.22, d.y + 0.03);
  col += mix(pal(0.27), pal(0.43), cl) * cMask * 0.33 * (0.55 + 0.45 * exp(-d.y * 1.8));
  col += pal(0.7) * pow(cMask, 2.0) * (1.0 - smoothstep(0.1, 0.5, d.y)) * 0.1;

  // Sparse stars above the light pollution.
  vec2 sp = vec2(P.x * gAspect * 86.0 + 12.0, P.y * 86.0 + 4.0);
  vec2 sc = floor(sp);
  vec2 sf = fract(sp) - 0.5;
  float sh = hash21(sc + 3.7 + sd);
  vec2 so = (hash22(sc * 1.31 + 1.7) - 0.5) * 0.7;
  float star = smoothstep(0.08, 0.0, length(sf - so)) * step(0.92, sh);
  float stw = 0.55 + 0.45 * sin(ang * 2.0 + sh * 90.0);
  col += mix(pal(0.86), vec3(1.0), 0.5) * star * stw * smoothstep(hy + 0.2, hy + 0.56, P.y) * 0.8;

  // The eclipsed neon moon hanging above the vanishing point.
  vec2 mc = vec2(vpX * 0.92, hy + 0.265);
  vec2 mq = P - mc;
  float mr = 0.1;
  float md = length(mq);
  float tint = smoothstep(-mr, mr, mq.x * 0.6 + mq.y * 0.8);
  vec3 ringCol = mix(pal(0.63), pal(0.85), tint);
  col += ringCol * exp(-max(md - mr, 0.0) * 16.0) * 0.4;
  col += pal(0.78) * 0.075 / (md * md * 22.0 + 0.16);
  // Slanted orbital ring behind the disc.
  vec2 rq = rot(-0.34) * mq;
  float er = length(vec2(rq.x, rq.y * 3.6)) - mr * 1.7;
  col += mix(pal(0.65), pal(0.86), 0.45) * exp(-pow(er * 74.0, 2.0)) * 0.42;
  // Dark disc with a softly lit lower limb.
  float disc = 1.0 - smoothstep(mr - 0.004, mr + 0.002, md);
  vec3 mcol = mix(pal(0.02) * 0.7, pal(0.15) * 0.72, smoothstep(mr, 0.0, md));
  mcol += pal(0.27) * 0.26 * smoothstep(-mr, mr, -mq.y + mq.x * 0.35);
  col = mix(col, mcol, disc * 0.94);
  // Blazing crescent rim.
  float rim = exp(-pow((md - mr) * 210.0, 2.0));
  col += ringCol * rim * 1.75;
  // Anamorphic flare across the sky.
  col += pal(0.82) * exp(-abs(mq.y) * 130.0) * exp(-abs(mq.x) * 4.2) * 0.48;
  return col;
}

// Building segment lookup along the street. zEff is world depth (view depth +
// camera travel); blocks wrap every NR_BLOCKS so forward flight loops cleanly.
void nrBlock(float zEff, float side, float sd, out float bi, out float bf, out float H) {
  float zb = (zEff + 0.7 + (side > 0.0 ? 1.25 : 0.0)) / NR_L;
  float raw = floor(zb);
  bi = mod(raw, NR_BLOCKS);
  bf = zb - raw;
  float h1 = hash21(vec2(bi * 1.31 + side * 7.7, 3.3 + sd));
  float h2 = hash21(vec2(bi * 2.17 + side * 4.1, 9.1 + sd));
  float h3 = hash21(vec2(bi * 3.73 + side * 1.9, 5.7 + sd));
  H = 1.08 + 2.3 * h1 * h1 + (h2 > 0.72 ? 0.65 + 0.85 * h2 : 0.0);
  // Some towers step back into a crown.
  float crown = step(0.55, fract(h3 * 3.7)) * smoothstep(0.08, 0.17, bf) * (1.0 - smoothstep(0.8, 0.9, bf));
  H -= crown * (0.16 + 0.34 * h1);
}

// Façade shading at a wall hit point. bf is the fraction along the current
// building block (0..1) and zView the true view distance for depth fading.
vec3 nrWallShade(float yw, float side, float sd, float ang, float H, float bi, float bf, float zView) {
  float bh1 = hash21(vec2(bi * 1.31 + side * 7.7, 3.3 + sd));
  float bh2 = hash21(vec2(bi * 2.17 + side * 4.1, 9.1 + sd));
  float bh3 = hash21(vec2(bi * 3.73 + side * 1.9, 5.7 + sd));

  // Aged concrete and glass-clad towers in cool night tones.
  vec3 wall = mix(pal(0.035), pal(0.14), bh1) * (0.58 + 0.2 * bh2);
  wall += pal(0.24) * 0.1 * smoothstep(0.4, 0.9, bh2) * (0.5 + 0.5 * sin(yw * 2.2 + bf * 9.0 + sd));
  float seamZ = abs(fract(bf * 10.0 + bh1 * 3.0) - 0.5);
  float seamY = abs(fract(yw * 4.6 + bh2 * 4.0) - 0.5);
  wall *= 0.72 + 0.28 * smoothstep(0.44, 0.5, min(seamZ, seamY));
  // Vertical rain stains (periodic in bf so the block tiles cleanly).
  float stain = 0.5
    + 0.22 * sin(bf * TAU * 3.0 + yw * 2.1 + bi * 1.7)
    + 0.16 * sin(bf * TAU * 7.0 - yw * 1.6 + bh1 * 11.0)
    + 0.12 * sin(bf * TAU * 13.0 + yw * 0.8 + bh2 * 5.0);
  wall *= 0.78 + 0.4 * smoothstep(0.25, 0.75, stain);

  // Window grid: whole columns per block, floors by height.
  float nCols = 24.0 + floor(bh1 * 7.0);
  float floorH = 0.082 + 0.024 * bh3;
  vec2 g = vec2(bf * nCols + floor(bh1 * 3.0), yw / floorH + side * 1.7);
  vec2 ci = floor(g);
  vec2 cf = fract(g) - 0.5;
  float wh = hash21(ci + vec2(sd * 2.7, bi * 5.1 + side * 11.3 + floor(bh1 * 3.0)));
  float litProb = 0.17 + 0.16 * bh2;
  float lit = step(litProb, wh);
  float winBody = smoothstep(0.37, 0.32, abs(cf.x)) * smoothstep(0.39, 0.33, abs(cf.y));
  winBody *= step(0.07, yw) * (1.0 - smoothstep(H - 0.1, H - 0.06, yw));
  float farFade = smoothstep(18.0, 5.0, zView);
  float nearDim = 0.34 + 0.66 * smoothstep(1.0, 2.4, zView);
  float blinds = mix(1.0, 0.72 + 0.28 * step(0.42, fract(cf.y * 9.0 + wh * 3.0)), step(0.62, fract(bh3 * 7.1)));
  float wSel = hash21(ci * 1.61 + 4.2);
  vec3 wcol;
  if (wSel < 0.5) wcol = mix(pal(0.86), pal(0.97), 0.5);
  else if (wSel < 0.78) wcol = mix(pal(0.73), vec3(1.0), 0.08);
  else wcol = mix(pal(0.5), vec3(1.0), 0.08);
  float wI = (0.32 + 0.58 * hash21(ci * 2.3 + 7.7)) * blinds;
  wall += wcol * lit * winBody * wI * (0.55 + 0.65 * farFade) * nearDim * 0.86;
  wall *= 1.0 - 0.24 * (1.0 - lit) * winBody;
  // Shimmer of glass catching the moon on dark windows.
  wall += mix(pal(0.35), pal(0.56), 0.5) * 0.06 * (1.0 - lit) * winBody * smoothstep(0.55, 0.9, stain);
  // Average glow of distant windows where individual panes blur together.
  wall += mix(pal(0.68), pal(0.84), 0.5) * litProb * 0.07 * (1.0 - farFade) * smoothstep(0.08, 0.3, yw) * (1.0 - smoothstep(H - 0.2, H - 0.06, yw));

  // Ground-floor shopfronts: warm/neon glazing with glowing awnings.
  float shopZone = smoothstep(0.04, 0.07, yw) * (1.0 - smoothstep(0.2, 0.26, yw));
  float shopOn = step(0.3, fract(bh1 * 9.7 + side * 0.31));
  float shopSel = fract(bh2 * 11.3 + side * 0.17);
  vec3 shopCol = shopSel < 0.42 ? pal(0.5) : (shopSel < 0.78 ? pal(0.75) : mix(pal(0.91), vec3(1.0), 0.12));
  float shopPat = smoothstep(0.42, 0.35, abs(fract(bf * 5.0 + bh3 * 2.0) - 0.5));
  float neonK = u_neon;
  float shop = shopZone * shopOn * shopPat;
  wall += shopCol * shop * 0.7 * neonK * (0.78 + 0.22 * sin(ang * 2.0 + bh1 * 30.0));
  float awnY = 0.27 + 0.02 * sin(bh2 * 12.0);
  float awn = exp(-pow((yw - awnY) / 0.014, 2.0)) * step(0.32, bh3) * smoothstep(0.02, 0.12, bf) * (1.0 - smoothstep(0.88, 0.98, bf));
  wall += shopCol * awn * 1.15 * neonK * (0.85 + 0.15 * sin(ang * 3.0 + bh2 * 40.0));

  // Vertical neon sign mounted on each façade.
  float signOn = step(0.16, bh2);
  float sw = 0.14 + 0.085 * fract(bh1 * 7.1);
  float shg = min(0.42 + 0.52 * fract(bh3 * 4.3), max(H - 0.92, 0.18));
  float syc = 0.62 + shg * 0.5 + 0.16 * fract(bh2 * 8.3);
  float sc = 0.28 + 0.42 * fract(bh3 * 2.3 + bh1 * 0.7);
  float su = (bf - sc) * NR_L / sw;
  float sv = (yw - syc) / shg;
  float edgeZ = max(abs(su), abs(sv));
  float inside = step(edgeZ, 1.0);
  float sFade = smoothstep(26.0, 11.0, zView);
  float frame = smoothstep(0.78, 0.91, edgeZ) * inside;
  vec2 gu = (vec2(su, sv) * 0.5 + 0.5) * vec2(2.0, 5.0);
  vec2 gi = floor(gu);
  vec2 gf = fract(gu) - 0.5;
  float gh = step(0.4, hash21(gi + vec2(bi * 7.1 + side * 13.0, bh1 * 5.0)));
  float glyph = gh * smoothstep(0.44, 0.32, abs(gf.x)) * smoothstep(0.44, 0.32, abs(gf.y))
              * smoothstep(0.72, 0.55, abs(su)) * smoothstep(0.92, 0.82, abs(sv));
  float scSel = fract(bh1 * 13.7 + side * 0.21);
  vec3 sCol = scSel < 0.38 ? pal(0.5) : (scSel < 0.74 ? pal(0.75) : mix(pal(0.93), vec3(1.0), 0.3));
  float flick = 0.82 + 0.18 * sin(ang * 3.0 + bh2 * 40.0 + side);
  float signBoost = 1.0 + 0.25 * gAudioBeat + 0.4 * gPulse;
  wall += sCol * (frame * 1.35 + glyph * 1.2) * signOn * flick * sFade * signBoost * neonK;
  wall += sCol * inside * 0.085 * signOn * neonK;
  float halo = exp(-max(edgeZ - 1.0, 0.0) * 7.0) * (1.0 - inside);
  wall += sCol * halo * 0.34 * signOn * signBoost * neonK;
  // Tiny indicator bulbs along the sign edge.
  float bulbs = smoothstep(0.11, 0.03, abs(sv + 0.92)) * smoothstep(0.16, 0.06, abs(su)) * step(0.5, bh1);
  wall += mix(pal(0.95), vec3(1.0), 0.4) * bulbs * 1.25 * signOn * flick * sFade * inside * neonK;

  // A horizontal neon tube below the sign, on some blocks.
  float stripOn = step(0.52, fract(bh3 * 9.1 + side * 0.13));
  float stripY = 0.4 + 0.07 * bh1;
  float strip = exp(-pow((yw - stripY) / 0.016, 2.0)) * smoothstep(0.05, 0.15, bf) * (1.0 - smoothstep(0.85, 0.95, bf)) * stripOn;
  vec3 stripCol = fract(bh1 * 5.9 + 0.2) < 0.5 ? pal(0.5) : pal(0.75);
  wall += stripCol * strip * 1.05 * (0.82 + 0.18 * sin(ang * 2.0 + bh1 * 24.0)) * signBoost * neonK;

  return wall * (1.0 + 0.06 * gAudioMid);
}

// Everything above the horizon (also reused for street reflections).
vec3 nrAbove(vec2 P, float hy, float vpX, float ang, float sd, float camZ) {
  vec3 col = nrSky(P, hy, vpX, ang, sd);
  float dx = P.x - vpX;
  float dy = P.y - hy;
  if (dy > 0.0 && abs(dx) > 0.0012) {
    float side = dx < 0.0 ? -1.0 : 1.0;
    float z = NR_W / max(abs(dx), 0.0015);
    float bi, bf, H;
    nrBlock(z + camZ, side, sd, bi, bf, H);
    float yw = NR_H + dy * z;
    float topEdge = (H - NR_H) / z;
    float pxd = 2.0 / (gResolution.y * max(gAspect, 1.0));
    float aa = pxd * 1.35;
    float m = 1.0 - smoothstep(topEdge - aa, topEdge + aa, dy);
    if (m > 0.001) {
      vec3 wc = nrWallShade(yw, side, sd, ang, H, bi, bf, z);
      // Atmospheric haze toward the vanishing point.
      float fog = 1.0 - exp(-max(z - 1.2, 0.0) * 0.075 * u_fog);
      vec3 fogCol = mix(pal(0.09), pal(0.3), 0.35) * 0.58;
      wc = mix(wc, fogCol, fog * 0.85);
      // Rain-lit roof rim.
      float rim = exp(-pow((dy - topEdge) / (pxd * 1.6), 2.0));
      wc += mix(pal(0.52), pal(0.76), 0.45) * rim * 0.28;
      col = mix(col, wc, m);
    }
  }
  // Hot magenta/cyan haze hugging the horizon.
  col += mix(pal(0.55), pal(0.32), 0.45) * exp(-abs(dy) * 11.0) * exp(-abs(dx) * 1.4) * 0.1 * u_fog;
  return col;
}

// Wet street with puddles, painted markings and sign reflections. Every
// pattern is periodic over NR_REP along the road so driving forward loops.
vec3 nrGround(vec2 P, float hy, float vpX, float ang, float sd, float camZ) {
  float dx = P.x - vpX;
  float dy = P.y - hy;
  float tg = NR_H / max(-dy, 1e-4);
  float wx = dx * tg;
  float wZ = tg + camZ;
  float wA = wZ * (TAU / NR_REP);
  vec3 col = pal(0.045) * 0.95 + pal(0.13) * 0.14;
  float curb = smoothstep(NR_W - 0.17, NR_W - 0.1, abs(wx));
  col = mix(col, pal(0.075) * 1.0 + pal(0.15) * 0.14, curb * 0.65);
  float grain = 0.5 + 0.3 * sin(wA * 11.0 + wx * 17.0 + 1.3 * sin(wA * 4.0 - wx * 5.0))
              + 0.2 * sin(wA * 7.0 - wx * 23.0 + 2.0);
  col *= 0.75 + 0.45 * grain;
  // Faded centre dashes (12 whole dashes per city period) and edge lines.
  float df = fract(wZ * 0.6 + 0.08);
  float dash = smoothstep(0.52, 0.6, df) * (1.0 - smoothstep(0.94, 0.99, df));
  float lane = smoothstep(0.0065, 0.0025, abs(wx)) * dash * (1.0 - curb);
  col += mix(pal(0.9), pal(0.98), 0.4) * lane * 0.26;
  float edgeLine = smoothstep(0.0045, 0.001, abs(abs(wx) - NR_W * 0.56)) * (1.0 - curb);
  col += pal(0.85) * edgeLine * 0.1;

  // Puddles gather in the camber of the road; all terms are periodic in wZ.
  float pudN = 0.5
    + 0.22 * sin(wA * 2.0 + 1.5 * sin(wx * 1.7 + sd) + 0.4)
    + 0.15 * sin(wA * 5.0 - wx * 2.6 + 0.8 * sin(wx * 3.1 + sd) + 1.7)
    + 0.07 * sin(wA * 9.0 + wx * 4.3 + sd * 2.0)
    + 0.08 * (fbm(vec2(wx * 2.1 + sd, 0.8 * sin(wA * 3.0) + 0.6 * cos(wA * 4.0) + sd * 1.3), 3) - 0.5);
  float pud = smoothstep(0.4, 0.6, pudN) * (1.0 - 0.45 * smoothstep(3.5, 0.5, tg));
  float wet = clamp(u_wet, 0.0, 1.4);
  float rip = 0.011 * sin(wA * 3.0 - ang * 4.0 + wx * 7.0 + 1.6 * sin(wx * 3.0 + wA * 1.0))
            + 0.006 * sin(wA * 6.0 + wx * 13.0 - ang * 6.0 + sd)
            + 0.004 * sin(wx * 24.0 + wA * 2.0 + ang * 6.0);
  // Mirror sample points (flipped above the horizon), wobbling with ripples.
  float ry = -dy * (0.86 + 0.13 * pud);
  vec2 pr = vec2(vpX + dx + rip * (0.45 + 0.3 * min(tg, 3.0)) * (0.35 + 0.9 * pud), hy + ry);
  vec3 refl = nrAbove(pr, hy, vpX, ang, sd, camZ);
  vec3 refl2 = nrAbove(vec2(pr.x + rip * 0.7, hy + ry * 1.08), hy, vpX, ang, sd, camZ);
  refl = refl * 0.62 + refl2 * 0.38;
  float fres = 0.3 + 0.7 * smoothstep(0.24, 0.11, -dy);
  float water = clamp((0.36 + 0.56 * pud) * fres, 0.0, 1.0) * wet;
  col *= 1.0 - 0.2 * pud;
  col += refl * water * 1.34 * (1.0 + 0.14 * gAudioBeat + 0.06 * gAudioMid);
  // Sharp wet glints in the puddles.
  float glint = pow(0.5 + 0.5 * sin(wA * 10.0 + wx * 47.0 - ang * 8.0 + 3.0 * pudN), 18.0) * pud * wet;
  col += mix(pal(0.66), pal(0.84), 0.5) * glint * 0.18 * (1.0 + 0.4 * gAudioHigh);

  // Haze into the horizon.
  float fog = 1.0 - exp(-max(tg - 1.1, 0.0) * 0.1 * u_fog);
  col = mix(col, mix(pal(0.09), pal(0.3), 0.4) * 0.5, fog * 0.8);
  return col;
}

// One layer of falling rain streaks (thin, slanted, seamless over the loop).
// q.y advances with gPhase, so fixed drops move toward smaller P.y: downward.
float nrRain(vec2 P, float hy, float seed, float slant, float cols, float rows, float speed, float density) {
  vec2 q = P + vec2(P.y - hy) * vec2(slant, 0.0);
  q.x *= cols;
  q.y *= rows;
  q.y += gPhase * speed;
  vec2 ci = floor(q);
  vec2 cf = fract(q);
  float h = hash11(ci.x * 7.13 + seed * 1.7);
  float row = hash11(ci.x * 1.31 + ci.y * 2.17 + seed);
  float present = step(0.32, h);
  float xPos = 0.2 + 0.6 * row;
  float dx = (cf.x - xPos) / cols;
  float width = 0.0018 + 0.0018 * hash11(ci.x * 3.7 + ci.y * 1.3 + seed);
  float len = 0.28 + 0.35 * hash11(ci.x * 5.1 + ci.y * 4.3 + seed);
  float yStart = 0.15 + 0.7 * hash11(ci.x * 2.9 + ci.y * 6.1 + seed);
  float yEnd = min(yStart + len, 0.98);
  float seg = smoothstep(yStart, yStart + 0.12, cf.y) * (1.0 - smoothstep(yEnd - 0.12, yEnd, cf.y));
  float streak = exp(-pow(dx / width, 2.0)) * seg;
  return present * streak * density * (0.65 + 0.35 * hash11(ci.x * 9.3 + ci.y + seed * 3.0));
}

vec4 renderEffect(vec2 uv, vec2 p) {
  float ang = gPhase * TAU;
  float sd = gSeed * 0.017 + 2.3;
  vec2 ptr = toDesign(gPointer);
  float hy = -0.035;
  float vpX = 0.022 + (hash11(sd * 1.7) - 0.5) * 0.05;
  float speed = max(floor(u_speed + 0.5), 0.0);
  // Forward travel: one loop advances an integer number of full city periods.
  float camZ = gPhase * speed * NR_REP;
  // Bass gently breathes the canyon framing.
  vec2 pc = vec2(vpX, hy) + (p - vec2(vpX, hy)) * (1.0 - 0.012 * gAudioBass - 0.008 * gAudioBeat);
  float dx = pc.x - vpX;
  float dy = pc.y - hy;

  vec3 col;
  bool groundHit = false;
  if (dy < -0.0006) {
    float tg = NR_H / (-dy);
    float wx = dx * tg;
    if (abs(wx) <= NR_W) {
      col = nrGround(pc, hy, vpX, ang, sd, camZ);
      groundHit = true;
    }
  }
  if (!groundHit) {
    if (dy >= -0.0006) {
      col = nrAbove(pc, hy, vpX, ang, sd, camZ);
    } else {
      // Below the horizon but outside the road: the ray has struck a wall base.
      float side = dx < 0.0 ? -1.0 : 1.0;
      float z = NR_W / max(abs(dx), 0.0015);
      float yw = NR_H + dy * z;
      float bi, bf, H;
      nrBlock(z + camZ, side, sd, bi, bf, H);
      if (yw >= 0.0 && yw < H) {
        col = nrWallShade(yw, side, sd, ang, H, bi, bf, z);
        float fog = 1.0 - exp(-max(z - 1.2, 0.0) * 0.075 * u_fog);
        col = mix(col, mix(pal(0.09), pal(0.3), 0.35) * 0.58, fog * 0.85);
      } else {
        col = nrSky(pc, hy, vpX, ang, sd);
      }
    }
  }

  // ---- Hover traffic ---------------------------------------------------------
  for (int i = 0; i < 4; i++) {
    if (float(i) >= floor(u_traffic + 0.5)) break;
    float fi = float(i);
    float dir = fract(hash11(fi * 7.7 + sd * 1.3)) > 0.5 ? 1.0 : -1.0;
    float raw = fract(hash11(fi * 9.1 + sd * 2.1) + gPhase * (1.0 + mod(fi, 2.0)));
    float prog = dir > 0.0 ? raw : 1.0 - raw;
    vec2 vc = vec2(mix(-1.18, 1.18, prog), hy + 0.13 + 0.34 * fract(hash11(fi * 4.3 + sd)));
    vc.y += 0.012 * sin(ang * 2.0 + fi * 2.1 + sd);
    vec2 dv = pc - vc;
    float fadeEdge = smoothstep(-1.18, -1.02, vc.x) * smoothstep(1.18, 1.02, vc.x);
    float tailX = -dv.x * dir;
    float tail = exp(-pow(dv.y / 0.0042, 2.0)) * exp(-max(tailX, 0.0) * 16.0) * smoothstep(-0.008, 0.012, tailX) * (1.0 - smoothstep(0.14, 0.22, tailX));
    float head = exp(-(dv.x * dv.x * 9000.0 + dv.y * dv.y * 95000.0));
    float hv = fract(hash11(fi * 3.7 + sd + 1.1));
    vec3 vcol = dir > 0.0 ? pal(0.75) : pal(0.5);
    vec3 vhot = mix(vcol, vec3(1.0), 0.55);
    col += vcol * tail * 1.55 * fadeEdge * (1.0 + 0.35 * gAudioHigh);
    col += vhot * head * 2.4 * fadeEdge;
    col += vcol * exp(-length(dv * vec2(1.0, 2.6)) * 24.0) * 0.14 * fadeEdge;
    // Wingtip running lights.
    vec2 wl = dv - vec2(0.0, 0.011);
    col += (dir > 0.0 ? pal(0.5) : pal(0.75)) * exp(-(wl.x * wl.x * 9000.0 + wl.y * wl.y * 120000.0)) * 0.85 * fadeEdge;
    float flick = 0.75 + 0.25 * sin(ang * 4.0 + fi * 3.0 + hv * 20.0);
    col += vcol * tail * 0.3 * flick * fadeEdge;
  }

  // ---- Rain ------------------------------------------------------------------
  float rainAmt = clamp(u_rain, 0.0, 1.5);
  if (rainAmt > 0.01) {
    float rA = nrRain(pc, hy, 1.0 + sd, 0.22, 34.0, 1.55, 14.0, 0.85);
    float rB = nrRain(pc, hy, 5.0 + sd, 0.3, 23.0, 1.15, 10.0, 0.8);
    float rC = nrRain(pc, hy, 9.0 + sd, 0.16, 52.0, 2.2, 21.0, 0.65);
    vec3 rainCol = mix(pal(0.74), vec3(1.0), 0.45);
    col += mix(rainCol, pal(0.74), 0.45) * (rA * 0.19 + rB * 0.26) * rainAmt * (0.85 + 0.3 * gAudioHigh + 0.12 * gAudioMid);
    col += mix(pal(0.5), pal(0.74), 0.5) * rC * 0.12 * rainAmt;
  }

  // ---- Interaction -----------------------------------------------------------
  vec2 pd = p - ptr;
  float pd2 = dot(pd, pd);
  col += mix(pal(0.66), pal(0.84), 0.5) * exp(-pd2 * 9.0) * gInteraction * 0.22;
  col += mix(pal(0.84), vec3(1.0), 0.5) * exp(-pd2 * 70.0) * gInteraction * 0.5;
  col += mix(pal(0.84), vec3(1.0), 0.5) * pulseRing(p, 1.25, 0.05) * 0.85;
  col += pal(0.66) * pulseRing(p, 0.94, 0.2) * 0.34;
  // Clicking shimmers the wet street.
  col += pal(0.8) * exp(-abs(pc.y - hy) * 5.0) * gPulse * 0.1 * (1.0 - smoothstep(0.0, 1.0, abs(pc.x - ptr.x)));

  // Cinematic finish: neon bloom, filmic vignette and faint chromatic haze.
  col *= 1.0 + 0.12 * gAudioBeat + 0.05 * gAudioLevel;
  col *= 1.0 - 0.3 * smoothstep(0.95, 1.85, length(p * vec2(0.86, 1.0)));
  return vec4(max(col, 0.0), 1.0);
}
`
