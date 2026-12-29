// Firework Finale — a pyrotechnic show over a rippling bay. Rockets climb from
// the horizon and burst into peonies, rings, willows and crossettes; each spark
// is an analytic radial streak with gravity droop and late-life crackle. The
// water mirrors every burst through rippled, shimmering reflections, and the
// whole display sits behind a quiet city skyline. Click anywhere to launch a
// firework of your own.
export const FIREWORK_FINALE_SHADER = /* glsl */ `
// Fraction of the shell's radial expansion reached at normalised age t.
float fwGrowth(float t) {
  t = clamp(t, 0.0, 1.0);
  return (1.0 - exp(-2.7 * t)) / (1.0 - exp(-2.7));
}

// One expanding shell of sparks. pn is the pixel relative to the burst centre,
// normalised by the burst radius. Every angular cell owns one spark that flies
// along a radial path with gravity droop; the spark is drawn as a tapered
// head-to-tail segment so trails stay smooth at any output size.
vec3 fwLayer(
  vec2 pn, float t, float N, float speedMul, float spread, float tail, float grav,
  float seedCell, vec3 cA, vec3 cB, float crackle
) {
  float phi = atan(pn.y, pn.x);
  float a = (phi / TAU + 0.5) * N;
  float cell = floor(a);
  float th = ((cell + 0.5) / N - 0.5) * TAU;
  vec2 dir = vec2(cos(th), sin(th));
  float h1 = hash11(cell * 1.37 + seedCell);
  float h2 = hash11(cell * 2.91 + seedCell * 1.7 + 3.1);
  float spd = speedMul * (1.0 + spread * (h1 - 0.5));
  float tailT = clamp(tail * (0.72 + 0.55 * h1), 0.0, t);
  float tA = t - tailT;
  vec2 B = dir * (spd * fwGrowth(t)) - vec2(0.0, grav * t * t);
  vec2 A = dir * (spd * fwGrowth(tA)) - vec2(0.0, grav * tA * tA);
  vec2 AB = B - A;
  float h = clamp(dot(pn - A, AB) / max(dot(AB, AB), 1e-6), 0.0, 1.0);
  vec2 dv = pn - (A + AB * h);
  float w = 0.0095 + 0.0075 * h2;
  float trail = exp(-dot(dv, dv) / (w * w)) * (0.1 + 0.9 * pow(h, 1.5));
  vec2 dh = pn - B;
  float head = exp(-dot(dh, dh) / (w * w * 0.62)) * 1.15;

  // Late-life crackle: sparks twinkle and pop instead of simply fading.
  float tw = 0.5 + 0.5 * sin(t * (32.0 + 16.0 * gAudioHigh) + h1 * 43.0 + seedCell);
  float crack = smoothstep(0.18, 0.55, t) * crackle;
  float twk = mix(1.0, 0.12 + 1.9 * tw * tw, crack);
  float lifeFade = smoothstep(0.0, 0.03, t) * (1.0 - smoothstep(0.64, 1.0, t));
  vec3 col = mix(cA, cB, h2);
  return col * (trail + head) * twk * lifeFade * (0.62 + 0.66 * h2) * 1.35;
}

vec3 fwExplode(vec2 P, vec2 center, float t, float R, float kind, float seedB, float hueA, float hueB) {
  vec3 cHot = mix(pal(0.96), vec3(1.0), 0.62);
  vec3 cA = pal(clamp(hueA, 0.0, 1.0));
  vec3 cB = pal(clamp(hueB, 0.0, 1.0));
  vec2 pn = (P - center) / max(R, 1e-4);
  float g = 0.2 * u_gravity;
  float tr = u_trails;
  vec3 col = vec3(0.0);

  if (kind < 0.4) {
    // Peony / chrysanthemum: two shells of fine fiery streaks.
    col += fwLayer(pn, t, 52.0, 1.0, 0.44, 0.2 * tr, g, seedB + 1.0, cA, cB, u_crackle);
    col += fwLayer(pn, t, 34.0, 0.58, 0.5, 0.16 * tr, g, seedB + 7.3, cB, mix(cB, cHot, 0.5), u_crackle) * 0.74;
  } else if (kind < 0.62) {
    // Ring: a crisp expanding crown of sparks with an inner peony filling it.
    col += fwLayer(pn, t, 64.0, 1.0, 0.022, 0.14 * tr, g, seedB + 2.1, cA, mix(cA, cHot, 0.35), u_crackle) * 1.3;
    col += fwLayer(pn, t, 34.0, 0.5, 0.45, 0.16 * tr, g, seedB + 8.7, cB, cA, u_crackle) * 0.78;
  } else if (kind < 0.82) {
    // Willow: long golden fronds that droop heavily under gravity.
    col += fwLayer(pn, t, 44.0, 1.0, 0.32, 0.3 * tr, g * 2.1, seedB + 3.3, mix(cA, cB, 0.35), cB, u_crackle);
    col += fwLayer(pn, t, 28.0, 0.6, 0.4, 0.23 * tr, g * 2.3, seedB + 9.1, cB, cA, u_crackle) * 0.76;
  } else {
    // Crossette: two interleaved shells of different radii.
    col += fwLayer(pn, t, 42.0, 1.0, 0.5, 0.17 * tr, g, seedB + 4.4, cA, cB, u_crackle) * 1.1;
    col += fwLayer(pn, t, 42.0, 0.68, 0.35, 0.17 * tr, g, seedB + 11.5, cB, cA, u_crackle) * 0.95;
  }

  // Birth flash, cooling from white-hot into colour.
  float q2 = dot(pn, pn);
  float flash = exp(-t * 15.0) * exp(-q2 * 32.0);
  col += mix(cHot, vec3(1.0), 0.5) * flash * 2.4;
  col += cA * exp(-q2 * 1.5) * (1.0 - t) * 0.2 * smoothstep(0.0, 0.08, t);
  float hotMix = exp(-t * 4.5) * 0.72;
  col = mix(col, col * 0.65 + cHot * 0.55 * dot(col, vec3(0.333)), hotMix);
  col *= 1.0 - smoothstep(0.68, 1.0, t);
  return col * (1.0 + 0.32 * gAudioBeat + 0.2 * gAudioBass) * (1.0 + 0.08 * gAudioHigh);
}

// All scheduled shells plus the click-launched one, evaluated at design point P.
vec3 fwShows(vec2 P, float H, float horizonY) {
  float sd = gSeed * 0.013 + 2.2;
  vec3 cHot = mix(pal(0.96), vec3(1.0), 0.62);
  vec3 col = vec3(0.0);
  float count = clamp(floor(u_shells + 0.5), 3.0, 7.0);

  for (int i = 0; i < 7; i++) {
    float fi = float(i);
    if (fi >= count) break;
    float h1 = hash11(fi * 3.17 + sd * 1.9 + 1.0);
    float h2 = hash11(fi * 5.71 + sd * 2.3 + 4.7);
    float h3 = hash11(fi * 7.13 + sd * 0.7 + 9.1);
    float h4 = hash11(fi * 2.47 + sd * 3.3 + 6.2);
    float start = fract(0.03 + (fi + 0.35 + 0.5 * h4) / count * 0.9);
    float age = fract(gPhase - start + 1.0);
    float launchDur = 0.075;
    float life = 0.54;
    if (age < life) {
      vec2 center = vec2((h1 - 0.5) * 1.32, H * (0.08 + 0.37 * h2));
      float R = H * u_size * (0.36 + 0.2 * h3);
      float sx = center.x * 0.5 + (h4 - 0.5) * 0.4;
      float kind = hash11(fi * 9.31 + sd + 3.7);
      float hueA = 0.36 + 0.56 * hash11(fi * 4.17 + sd + 1.3);
      float hueB = clamp(hueA + 0.1 + 0.1 * (h3 - 0.5), 0.0, 1.0);

      if (age < launchDur) {
        // Rocket climb with a sparkling, beaded exhaust trail.
        float u = age / launchDur;
        vec2 base = vec2(sx, horizonY - 0.02 * H);
        vec3 acc = vec3(0.0);
        for (int k = 0; k < 5; k++) {
          float uk = u - float(k) * 0.055;
          if (uk > 0.0) {
            float e = 1.0 - pow(1.0 - uk, 2.2);
            vec2 rk = mix(base, center, e);
            rk.x += 0.03 * H * sin(uk * 14.0 + sd + fi);
            vec2 dv = (P - rk) / H;
            float w = 0.012 - 0.0016 * float(k);
            float flick = 0.55 + 0.45 * sin(uk * 60.0 + float(k) * 2.3 + fi * 3.0);
            float kf = float(k);
            acc += mix(cHot, pal(0.84), 0.4) * exp(-dot(dv, dv) / (w * w)) * pow(0.62, kf) * flick;
          }
        }
        col += acc * u_rockets * 1.5 * (1.0 + 0.45 * gAudioHigh);
      } else {
        float t = (age - launchDur) / (life - launchDur);
        col += fwExplode(P, center, t, R * (1.0 + 0.045 * gAudioBeat), kind, fi * 13.7 + sd, hueA, hueB);
      }
    }
  }

  // Click-launched firework at the pointer.
  if (gPulse > 0.004) {
    float tp = clamp(1.0 - gPulse, 0.0, 1.0);
    float Rc = H * u_size * 0.58;
    col += fwExplode(P, gPulsePos, tp, Rc * (1.0 + 0.05 * gAudioBeat), 0.3, 71.3 + sd, 0.8, 0.56);
  }
  return col;
}

// Dark city silhouette sitting on the horizon (1 inside a building, 0 in sky).
float fwSkyline(float x, float y, float horizonY, float H, float sd) {
  float cx = x / 0.135 + 5.0 + sd * 0.37;
  float ci = floor(cx);
  float cf = fract(cx);
  float hh = hash11(ci * 1.37 + sd * 2.1);
  float top = horizonY + H * (0.03 + 0.17 * pow(hh, 2.3));
  float body = step(0.12, cf) * step(cf, 0.88);
  float mask = body * (1.0 - smoothstep(top - 0.002, top + 0.003, y)) * step(horizonY - 0.02, y);
  float antTop = top + H * 0.05;
  float ant = step(0.8, hh) * body * step(abs(cf - 0.5), 0.045)
            * smoothstep(top - 0.002, top + 0.002, y) * (1.0 - smoothstep(antTop - 0.002, antTop + 0.003, y));
  return clamp(mask + ant, 0.0, 1.0);
}

vec4 renderEffect(vec2 uv, vec2 p) {
  float ang = gPhase * TAU;
  float sd = gSeed * 0.013 + 2.2;
  float H = 1.0 / max(gAspect, 1.0);
  float horizonY = -0.45 * H;
  vec2 ptr = toDesign(gPointer);

  // ---- Night sky -------------------------------------------------------------
  vec3 col = mix(pal(0.16) * 0.34, pal(0.0) * 0.72, smoothstep(0.28, 0.92, uv.y));
  col += pal(0.1) * 0.14 * exp(-max(uv.y - 0.28, 0.0) * 10.0);
  float haze = fbm(vec2(uv.x * gAspect, uv.y) * 2.3 + vec2(sd) + circ(ang, 0.22), 3);

  vec2 sp = uv * vec2(gAspect, 1.0) * 96.0;
  vec2 sc = floor(sp);
  vec2 sf = fract(sp) - 0.5;
  float sh = hash21(sc + 3.3 + sd);
  vec2 so = (hash22(sc * 1.7 + 1.1) - 0.5) * 0.7;
  float star = smoothstep(0.055 + 0.05 * sh, 0.0, length(sf - so)) * step(0.9, sh);
  float stw = 0.55 + 0.45 * sin(ang * 2.0 + sh * 60.0);
  col += mix(pal(0.86), vec3(1.0), 0.5) * star * stw * smoothstep(0.4, 0.88, uv.y) * 0.8;

  // ---- Fireworks + drifting smoke lit by them ---------------------------------
  vec3 fwSky = fwShows(p, H, horizonY);
  float fwLum = dot(fwSky, vec3(0.32, 0.5, 0.18));
  float smoke = smoothstep(-0.25, 0.65, haze) * smoothstep(0.2, 0.64, uv.y);
  col += pal(0.16) * 0.1 * smoke;
  col += mix(pal(0.6), fwSky, 0.35) * smoke * min(fwLum, 1.2) * 0.6;
  col += fwSky * (1.0 + 0.14 * gAudioBeat + 0.05 * gAudioBass);

  // Hovering sparkler ember at the pointer.
  vec2 pdv = p - ptr;
  float pg = exp(-dot(pdv, pdv) * 140.0) * gInteraction;
  col += mix(pal(0.86), vec3(1.0), 0.5) * pg * (0.75 + 0.25 * sin(ang * 9.0)) * 0.8;

  // ---- City skyline in front of the sky ---------------------------------------
  float cityMask = fwSkyline(p.x, p.y, horizonY, H, sd);
  vec3 cityCol = pal(0.0) * 0.22;
  vec2 wq = vec2(p.x / 0.013, (p.y - horizonY) / (H * 0.016)) + vec2(sd * 3.1, 0.0);
  vec2 wc = floor(wq);
  vec2 wf = fract(wq) - 0.5;
  float wh = hash21(wc + 5.3);
  float win = step(0.76, wh) * smoothstep(0.32, 0.16, max(abs(wf.x), abs(wf.y)));
  float wtw = 0.65 + 0.35 * sin(ang * 2.0 + wh * 70.0);
  cityCol += mix(pal(0.74), pal(0.94), wh) * win * wtw * 0.8;
  float aboveH = smoothstep(horizonY - 0.004, horizonY + 0.003, p.y);
  col = mix(col, cityCol, cityMask * u_skyline * aboveH);

  // ---- Rippling water with mirrored fireworks ---------------------------------
  if (p.y < horizonY + 0.004) {
    float yW = horizonY - p.y;
    float dnorm = clamp(yW / (0.55 * H), 0.0, 1.2);
    vec3 water = pal(0.0) * 0.55 + pal(0.08) * 0.32 * exp(-dnorm * 2.4);
    water += pal(0.16) * 0.16 * exp(-dnorm * 4.2);
    water += pal(0.1) * 0.1 * smoke * exp(-dnorm * 1.5);

    float wob = sin(yW * (88.0 / H) - ang * 3.0 + 1.8 * sin(p.x * 13.0 + ang * 2.0)) * 0.6
              + sin(yW * (150.0 / H) + p.x * 28.0 + ang * 2.0) * 0.4;
    float amp = (0.008 + 0.026 * dnorm) * (0.25 + 0.75 * u_water);
    // Compressed mirror so tall bursts reflect inside the short water strip.
    vec2 pRef = vec2(p.x + amp * wob, horizonY + yW * 2.5);
    vec3 fwRef = fwShows(pRef, H, horizonY);
    float shimmer = 0.58 + 0.42 * sin(yW * (125.0 / H) - ang * 4.0 + p.x * 16.0 + 1.2 * wob);
    water += fwRef * u_water * shimmer * 0.95 * exp(-dnorm * 0.45) * (1.0 + 0.14 * gAudioBeat);

    float cityRef = fwSkyline(pRef.x, pRef.y, horizonY, H, sd);
    water = mix(water, pal(0.0) * 0.32, cityRef * u_skyline * 0.8 * smoothstep(0.0, 0.1, dnorm));

    float gl = pow(0.5 + 0.5 * sin(yW * (230.0 / H) + p.x * (60.0 + 30.0 * dnorm) + ang * 3.0), 12.0);
    water += pal(0.55) * gl * 0.07 * (0.4 + 0.6 * (1.0 - min(dnorm, 1.0)));
    water *= 1.0 - 0.3 * smoothstep(0.55, 1.1, dnorm);
    col = mix(col, water, smoothstep(horizonY + 0.004, horizonY - 0.003, p.y));
  }

  // Soft horizon haze line.
  col += pal(0.5) * 0.045 * exp(-abs(p.y - horizonY) * 150.0 / H);
  col *= 1.0 - 0.24 * smoothstep(0.95, 1.8, length(p * vec2(0.82, 1.0)));
  return vec4(col, 1.0);
}
`
