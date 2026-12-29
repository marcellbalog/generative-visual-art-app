// Abyssal Drift — a bioluminescent jellyfish shoal drifting through a deep-sea
// cathedral. Shafts of sunlight pierce the blue darkness, plankton sparkles
// like drifting embers, and translucent jellyfish pulse their scalloped bells
// while lace-like oral arms and fine tentacles trail and sway beneath them.
// Click to send a glowing pressure wave through the shoal.
export const ABYSSAL_DRIFT_SHADER = /* glsl */ `
// One jellyfish, composited additively into col. p is the design-space point,
// c the bell centre, size the bell half-width, off a phase offset in [0,1].
vec3 abJelly(vec2 p, vec2 c, float size, float tilt, float off, float pulses, float hue, float depth, float ang, float hit) {
  vec2 q = rot(tilt) * (p - c);
  float wave = sin(ang * pulses + off * TAU);
  float pulse = 0.5 + 0.5 * wave;
  float hb = pow(pulse, 3.0);

  float w = size * (1.0 - 0.105 * hb);
  float h = size * 0.7 * (1.0 + 0.12 * hb);
  vec3 cBody = mix(pal(0.26 + 0.12 * hue), pal(0.55 + 0.2 * hue), 0.48);
  vec3 cRim = mix(pal(0.68 + 0.1 * hue), pal(1.0), 0.12 + 0.1 * hue + 0.72 * smoothstep(0.22, 0.95, hue));
  vec3 cTent = mix(pal(0.54 + 0.2 * hue), pal(0.9), 0.24 + 0.25 * hue + 0.4 * smoothstep(0.3, 0.95, hue));
  vec3 col = vec3(0.0);

  float pxq = 2.0 / gResolution.y;
  float aaN = 2.6 * pxq / max(size, 0.02);

  // ---- Bell ------------------------------------------------------------------
  float f = q.x / w;
  float v = q.y / h;
  float rimY = 0.02 + 0.052 * sin(f * 7.0 + ang * pulses + off * 4.0)
             + 0.032 * sin(f * 13.0 - ang * 2.0 + off * 2.0 + 1.0);
  float f2 = f * f;
  float ed = 1.0 - (f2 + v * v);
  float inside = smoothstep(-aaN, aaN, ed);
  float aboveRim = smoothstep(rimY - 0.045, rimY + 0.035, v);
  float bellMask = inside * aboveRim * smoothstep(1.02, 0.985, abs(f));

  if (bellMask > 0.001 && ed > -0.08) {
    // Translucent, glowing membrane that is thickest and brightest around the
    // apex and thins toward the scalloped rim.
    vec3 body = mix(pal(0.24 + 0.12 * hue), pal(0.5 + 0.2 * hue), 0.42)
              * (0.16 + 0.32 * max(ed, 0.0) + 0.16 * exp(-f2 * 2.3));
    float apex = exp(-(f2 * 4.0 + pow((v - 0.56) / 0.34, 2.0)));
    body += cRim * apex * 0.26;
    body += pal(0.82 + 0.1 * hue) * exp(-(f2 * 1.7 + pow((v - 0.34) / 0.44, 2.0))) * 0.09;
    // Radial canals fanning downward from the apex.
    float ca = atan(q.x, max(q.y, 0.0) + 0.22 * h);
    float canals = pow(0.5 + 0.5 * sin(ca * 9.0 + off * 5.0 + 0.5 * sin(ca * 3.0)), 11.0);
    body += cRim * canals * max(ed, 0.0) * 0.36 * smoothstep(0.82, 0.15, v);
    // Concentric ribs pulsing with the bell.
    float ribs = pow(0.5 + 0.5 * sin(ed * 17.0 - ang * pulses * 2.0 + off * 9.0), 6.0);
    body += cRim * ribs * 0.1 * max(ed, 0.0);
    // Hot margin along the dome silhouette.
    float rimW = 0.06 + 0.018 * hb;
    float rim = exp(-pow(ed / rimW, 2.0));
    body += cRim * rim * 0.95;
    // Scalloped skirt edge.
    float skirt = exp(-pow((v - rimY) / 0.034, 2.0)) * smoothstep(1.04, 0.9, abs(f));
    body += cRim * skirt * 0.62;
    // Tiny rim light beads along the skirt.
    float bead = pow(0.5 + 0.5 * sin(f * 19.0 + off * 8.0), 14.0) * skirt;
    body += vec3(1.0) * bead * 0.28;
    col += body * bellMask * depth * 0.96;
  }

  // ---- Tentacles and frilly oral arms ----------------------------------------
  float lenMax = size * mix(1.7, 2.55, 1.0 - depth) * u_tentacles * (0.94 + 0.1 * hb);
  float glowBoost = (0.88 + 0.24 * gAudioBeat + 0.34 * hb + 0.7 * hit) * depth * (0.8 + 0.22 * u_glow);
  float rootY = h * rimY;
  float below = smoothstep(rootY + 0.025, rootY - 0.05, q.y) * step(q.y, 0.0);
  if (below > 0.001) {
    for (int i = 0; i < 7; i++) {
      float fi = float(i);
      float u = (fi + 0.5) / 3.5 - 1.0;
      float oral = step(abs(u), 0.46);
      float xi = w * 0.84 * u;
      float hsh = hash11(fi * 3.17 + off * 23.0 + 1.3);
      float len = lenMax * mix(0.74 + 0.34 * hsh, 0.56 + 0.26 * hsh, oral);
      float t = clamp((rootY - q.y) / max(len, 1e-3), 0.0, 1.0);
      float ph = fi * 1.9 + off * 5.0;
      float amp = size * u_sway;
      // The current bends the tentacles sideways; the sway grows toward the tips.
      float sway = amp * (0.045 + 0.14 * t) * sin(t * (4.0 + 1.15 * fi) - ang * 2.0 + ph) * (0.3 + 0.7 * t)
                 + amp * 0.04 * t * sin(t * 11.0 + fi * 2.7 + ang * 2.0 + off * 4.0)
                 + amp * 0.06 * t * t * sin(ang + off * 7.0);
      float xc = xi * (1.0 - 0.2 * t) + sway;
      float dx = q.x - xc;
      float tailFade = 1.0 - smoothstep(0.72, 1.0, t);
      float tFade = smoothstep(0.0, 0.035, t) * tailFade;

      if (oral > 0.5) {
        // Ruffled ribbon-like oral arms with a bright central filament.
        float rw = size * mix(0.07, 0.014, sqrt(t)) * (0.85 + 0.15 * sin(t * 8.0 + fi));
        float frill = 0.58 + 0.42 * sin(t * 46.0 - ang * 4.0 + fi * 2.0 + 1.6 * sin(t * 9.0 + fi + off * 6.0));
        float ribbon = exp(-pow(dx / rw, 2.0)) * (0.3 + 0.7 * frill);
        float vein = exp(-pow(dx / (rw * 0.22), 2.0));
        float scallop = smoothstep(rw * 1.25, rw * 0.35, abs(dx));
        col += (cBody * 1.55 * ribbon * scallop + cRim * vein * 0.95) * tFade * glowBoost * 0.9;
      } else {
        // Fine trailing tentacles: bright hairline wrapped in a soft halo.
        float tw = size * mix(0.014, 0.0035, sqrt(t)) * (1.0 + 0.35 * sin(t * 28.0 + fi * 3.0 - ang * 4.0));
        float line = exp(-pow(dx / tw, 2.0));
        float halo = exp(-pow(dx / (tw * 4.2), 2.0)) * 0.24;
        col += (cTent * line * 0.95 + mix(cBody, cRim, 0.4) * halo) * tFade * glowBoost;
        // Glowing bead near the tip of some tentacles.
        float tipBead = exp(-(dx * dx + (t - 0.82) * (t - 0.82) * len * len * 0.35) * 5200.0 / max(size * 22.0, 0.05)) * step(0.45, hsh);
        col += cRim * tipBead * 0.35 * tailFade * glowBoost;
      }
    }
  }
  return col;
}

// Deep-water backdrop: gradient, surface light, god rays, haze and plankton.
vec3 abBackdrop(vec2 uv, vec2 p, float ang, float sd) {
  vec3 col = mix(pal(0.0) * 0.62, pal(0.19) * 0.82, smoothstep(0.0, 0.9, uv.y));
  col += pal(0.36) * 0.12 * smoothstep(0.25, 1.0, uv.y);
  col *= 1.0 + 0.08 * gAudioBass;

  // Light source beyond the surface.
  vec2 lsrc = toDesign(vec2(0.46 + 0.03 * sin(ang + sd), 1.12));
  vec2 rv = p - lsrc;
  float r = length(rv);
  float a = atan(rv.x, -rv.y);
  vec2 ac = vec2(cos(a), sin(a));

  // Moving caustic sheet just beneath the surface.
  float cst = fbm(vec2(p.x * 5.5 + 1.7 * sin(p.y * 4.0 + ang + sd), p.y * 3.2 - 1.3 * sin(p.x * 3.0 - ang + sd)) + circ(ang, 0.3), 3);
  float surface = exp(-max(lsrc.y - p.y, 0.0) * 2.6) * exp(-abs(rv.x) * 1.5);
  col += pal(0.5) * pow(0.5 + 0.5 * sin(cst * 16.0 + ang * 2.0), 4.0) * surface * u_shafts * 0.36;
  col += pal(0.6) * surface * u_shafts * (0.26 + 0.08 * gAudioBass);

  // God rays fanning out from the surface.
  float s1 = sin(a * 15.0 + 1.35 * sin(a * 5.0 + ang + sd) + 0.6 * sin(a * 11.0 - ang * 2.0 + 1.0));
  float s2 = sin(a * 29.0 - 1.7 * sin(a * 7.0 - ang + sd) + 2.1 + 0.5 * sin(a * 4.0 + ang * 2.0));
  float rayN = fbm(ac * 2.6 + vec2(sd * 1.1 + 0.4 * sin(ang + sd), sd * 1.7 + 0.35 * cos(ang + sd)), 3);
  float shaft = (pow(0.5 + 0.5 * s1, 3.2) * 0.9 + pow(0.5 + 0.5 * s2, 5.0) * 0.45) * (0.62 + 0.55 * rayN);
  float rayMask = exp(-r * 1.5) * smoothstep(-0.1, 0.42, -rv.y) * smoothstep(0.05, 0.35, r);
  vec3 rayCol = mix(pal(0.52), pal(0.78), 0.35 + 0.25 * rayN);
  col += rayCol * shaft * rayMask * u_shafts * (1.5 + 0.3 * gAudioMid + 0.28 * gAudioBeat);

  // Drifting murk and deep currents.
  vec2 mq = p * 1.35 + vec2(sd * 0.7, sd * 0.3) + circ(ang, 0.3) * vec2(1.0, 0.6);
  float murk = fbm(mq + 0.8 * vec2(fbm(mq * 0.8 + 3.1, 2), fbm(mq * 0.8 + 7.7, 2)), 4);
  float m2 = smoothstep(-0.15, 0.6, murk);
  col += pal(0.26) * m2 * 0.14 * (1.0 - smoothstep(0.1, 0.9, uv.y));
  col += pal(0.08) * 0.3 * exp(-max(p.y + 0.62, 0.0) * 3.0) * smoothstep(-0.4, 0.7, murk);
  // Faint far-off bloom of a distant shoal.
  col += pal(0.42) * 0.08 * m2 * exp(-r * 0.7);
  return col;
}

vec4 renderEffect(vec2 uv, vec2 p) {
  float ang = gPhase * TAU;
  float sd = gSeed * 0.017 + 3.4;
  vec2 ptr = toDesign(gPointer);
  float pulses = max(floor(u_pulse + 0.5), 1.0);
  float count = clamp(floor(u_jellies + 0.5), 2.0, 6.0);

  vec3 col = abBackdrop(uv, p, ang, sd);

  // ---- Plankton: fine marine snow and soft bokeh embers ----------------------
  float plk = clamp(u_plankton, 0.0, 1.2);
  if (plk > 0.01) {
    vec2 drift = vec2(0.0, 0.5) * sin(ang + sd) + vec2(0.7, 0.3) * cos(ang * 1.0 + 1.7) + circ(ang, 0.24);
    vec2 sp = (uv * vec2(gAspect, 1.0) + drift * vec2(gAspect, 1.0) * 0.035) * 74.0 + vec2(sd * 3.1, sd * 2.3);
    vec2 sc = floor(sp);
    vec2 sf = fract(sp) - 0.5;
    float sh = hash21(sc + 5.3);
    vec2 so = (hash22(sc * 1.7 + 2.9) - 0.5) * 0.62;
    float d = length(sf - so);
    float tw = pow(0.5 + 0.5 * sin(ang * 3.0 + sh * 80.0 + dot(sf, vec2(6.0, 4.0))), 2.0);
    float spec = smoothstep(0.085, 0.0, d) * step(0.76, sh);
    vec3 pcol = mix(pal(0.7 + 0.2 * fract(sh * 7.3)), vec3(0.85, 1.0, 1.0), 0.35);
    float sparkleI = (0.5 + 0.9 * tw) * (0.75 + 0.8 * gAudioHigh + 0.3 * gAudioBeat);
    col += pcol * spec * sparkleI * plk * 0.95;
    col += pcol * smoothstep(0.24, 0.0, d) * step(0.9, sh) * (0.25 + 0.35 * tw) * plk * 0.32;
    // Out-of-focus foreground bokeh.
    vec2 bp = (uv * vec2(gAspect, 1.0) - drift * vec2(gAspect, 1.0) * 0.06) * 21.0 + vec2(sd, sd * 2.0);
    vec2 bc = floor(bp);
    vec2 bf = fract(bp) - 0.5;
    float bh = hash21(bc * 1.3 + 8.1);
    vec2 bo = (hash22(bc * 1.1 + 4.3) - 0.5) * 0.6;
    float bd = length(bf - bo);
    float bokeh = smoothstep(0.26, 0.12, bd) * step(0.84, bh) * (0.45 + 0.55 * sin(ang * 2.0 + bh * 50.0));
    col += pal(0.6 + 0.2 * fract(bh * 11.0)) * bokeh * plk * 0.11;
  }

  // ---- Jellyfish shoal --------------------------------------------------------
  for (int i = 0; i < 6; i++) {
    if (float(i) >= count) break;
    float fi = float(i);
    vec2 cuv;
    float size;
    float tilt;
    float off;
    float hue;
    float depth;
    if (i == 0) {
      cuv = vec2(0.335, 0.55); size = 0.25; tilt = 0.13; off = 0.05; hue = 0.04; depth = 1.0;
    } else if (i == 1) {
      cuv = vec2(0.665, 0.49); size = 0.185; tilt = -0.16; off = 0.43; hue = 0.55; depth = 0.86;
    } else if (i == 2) {
      cuv = vec2(0.535, 0.77); size = 0.082; tilt = 0.22; off = 0.72; hue = 0.22; depth = 0.52;
    } else if (i == 3) {
      cuv = vec2(0.2, 0.31); size = 0.105; tilt = -0.24; off = 0.28; hue = 0.82; depth = 0.7;
    } else if (i == 4) {
      cuv = vec2(0.83, 0.27); size = 0.098; tilt = 0.2; off = 0.61; hue = 0.36; depth = 0.6;
    } else {
      cuv = vec2(0.1, 0.69); size = 0.066; tilt = 0.17; off = 0.9; hue = 0.66; depth = 0.45;
    }
    cuv += (vec2(hash11(fi * 3.3 + sd), hash11(fi * 5.7 + sd * 1.3)) - 0.5) * vec2(0.045, 0.055);
    size *= u_size;
    // Hovering bob and current push.
    vec2 bob = vec2(0.016 * sin(ang + off * TAU), 0.028 * cos(ang + off * 17.0)) * u_sway;
    bob += 0.008 * vec2(sin(ang * 2.0 + fi * 2.1), cos(ang * 2.0 + fi * 1.3 + sd)) * u_sway;
    vec2 c = toDesign(cuv) + bob;
    // A click sends a pressure wave that nudges the jellies outward.
    float age = 1.0 - gPulse;
    vec2 dv = c - gPulsePos;
    float cd = length(dv);
    float ringR = age * 1.55 * 1.25;
    float hit = gPulse * exp(-pow((cd - ringR) / 0.3, 2.0));
    c += normalize(dv + vec2(1e-4)) * 0.032 * gPulse * sin(age * PI);
    float tl = tilt + 0.07 * sin(ang + off * TAU + fi) * u_sway;
    vec3 jc = abJelly(p, c, size, tl, off, pulses, hue, depth, ang, hit);
    col += jc * u_glow * (1.0 + 0.16 * gAudioLevel + 0.1 * gAudioBeat);
  }

  // ---- Interaction ------------------------------------------------------------
  vec2 pd = p - ptr;
  float pd2 = dot(pd, pd);
  col += mix(pal(0.62), vec3(0.82, 1.0, 1.0), 0.45) * exp(-pd2 * 8.0) * gInteraction * 0.24;
  col += vec3(0.85, 1.0, 1.0) * exp(-pd2 * 80.0) * gInteraction * (0.5 + 0.2 * gAudioHigh);
  col += mix(pal(0.82), vec3(0.92, 1.0, 1.0), 0.5) * pulseRing(p, 1.25, 0.055) * 0.85;
  col += pal(0.6) * pulseRing(p, 0.92, 0.22) * 0.36;
  col += pal(0.44) * pulseRing(p, 1.55, 0.13) * 0.2;

  // Deep-water vignette and drifting blue noise.
  col *= 1.0 - 0.34 * smoothstep(0.75, 1.75, length(p * vec2(0.86, 1.0)));
  col += (hash21(gl_FragCoord.xy + gPhase * 13.0) - 0.5) * 0.012;
  return vec4(max(col, 0.0), 1.0);
}
`
