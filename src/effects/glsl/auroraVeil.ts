// Aurora Veil — vertical light curtains with a sharp lower hem and rays that
// fade upward, hanging over a layered mountain horizon under a star field.
export const AURORA_VEIL_SHADER = /* glsl */ `
vec4 renderEffect(vec2 uv, vec2 p) {
  float ang = gPhase * TAU;
  float sd = gSeed * 0.019 + 2.3;
  vec2 ptr = toDesign(gPointer);

  // Night sky gradient (slightly lifted near the horizon).
  vec3 col = mix(pal(0.11) * 0.45, pal(0.01) * 0.75, smoothstep(0.08, 0.95, uv.y));
  col += pal(0.3) * 0.06 * exp(-uv.y * 6.0);

  float qx = p.x + u_distortion * 0.09 * sin(p.y * 6.5 + ang + sd);

  // Pointer pulls a local dip into the curtain.
  float pm = exp(-pow(qx - ptr.x, 2.0) * 2.6) * gInteraction;

  // ---- Main green curtain ---------------------------------------------------
  float baseY = -0.1 + 0.23 * u_wave * sin(qx * 1.45 + 0.5 * sin(ang) + sd)
              + 0.07 * u_wave * sin(qx * 3.1 - sd + 0.5 * cos(ang))
              + 0.32 * (ptr.y - 0.05) * pm
              + 0.09 * gAudioBass * sin(qx * 2.6 + ang) + 0.04 * gAudioMid * sin(qx * 4.3 - ang * 2.0);
  float up = p.y - baseY;
  float height = max(u_curtain, 0.25);
  float body = smoothstep(-0.012, 0.045, up) * exp(-max(up, 0.0) * (2.4 / height));
  float ray1 = fbm(vec2(qx * 3.5 + sd, 1.1 + 0.85 * sin(ang)), 4);
  float ray2 = ridged(vec2(qx * 7.2 + sd + 0.45 * cos(ang), 4.0 + 0.4 * sin(ang + 1.0)), 4);
  float rays = smoothstep(-0.18, 0.42, ray1) * (0.3 + 0.85 * ray2);
  rays *= (0.75 + 0.45 * u_rays) * (1.0 + 0.34 * gAudioHigh * (0.5 + 0.5 * sin(qx * 21.0 + ang)));
  // widen the light near the pointer
  rays += pm * 0.45 * exp(-max(up, 0.0) * 2.0);

  float curtainA = body * rays;
  float hem = exp(-pow((up - 0.012) * 32.0, 2.0)) * smoothstep(-0.012, 0.02, up) * (0.35 + 0.75 * ray2);

  // ---- Distant violet curtain ----------------------------------------------
  float baseY2 = 0.06 + 0.27 * u_wave * sin(qx * 1.02 + 2.2 - 0.16 * sin(ang) + sd)
               + 0.06 * sin(qx * 2.7 + 0.4 * cos(ang + 1.0));
  float up2 = p.y - baseY2;
  float body2 = smoothstep(-0.015, 0.06, up2) * exp(-max(up2, 0.0) * (2.0 / (height * 1.25)));
  float rayB = smoothstep(-0.15, 0.4, fbm(vec2(qx * 2.4 + sd + 9.0, 2.3 + 0.7 * sin(ang + 2.0)), 4));
  rayB *= 0.55 + 0.6 * ridged(vec2(qx * 5.1 + 3.0, 1.0 + 0.5 * cos(ang)), 3);
  float curtainB = body2 * rayB;

  // ---- Stars (behind the curtains) ------------------------------------------
  vec2 sp = uv * vec2(gAspect, 1.0) * 96.0;
  vec2 sc = floor(sp);
  vec2 sf = fract(sp) - 0.5;
  float srnd = hash21(sc + sd * 2.0);
  vec2 soff = (hash22(sc + 4.0) - 0.5) * 0.7;
  float star = smoothstep(0.08 * (0.55 + srnd), 0.0, length(sf - soff)) * step(0.915, srnd);
  float twinkle = 0.55 + 0.45 * sin(ang * 2.0 + srnd * 50.0);
  col += mix(pal(0.88), vec3(1.0), 0.55) * star * twinkle * u_stars * 0.85;

  // ---- Composite the aurora -------------------------------------------------
  vec3 green = pal(0.58);
  vec3 mint = pal(0.84);
  vec3 violet = pal(0.4 + 0.06 * sin(qx * 2.0 + sd));
  vec3 hot = mix(pal(0.97), vec3(1.0), 0.5);

  col += violet * curtainB * (0.5 + 0.32 * gAudioMid);
  col += green * curtainA * 0.42;
  col += mint * pow(clamp(curtainA, 0.0, 1.0), 2.4) * 0.95;
  col += mix(green, hot, 0.45) * hem * (0.5 + 0.75 * gAudioBeat + 0.3 * gAudioMid);
  col += violet * pow(clamp(curtainB, 0.0, 1.0), 2.0) * 0.28;

  // click ripple: a bright ring/halo of auroral light
  float ring = pulseRing(p, 1.0, 0.1);
  col += mint * ring * 0.45 * (0.4 + 0.6 * rays);
  col += violet * pulseRing(p, 0.78, 0.26) * 0.22;

  // ---- Mountain silhouettes --------------------------------------------------
  float rx = uv.x * 3.2 + sd * 0.8;
  float ridgeFar = 0.115 + 0.055 * fbm(vec2(rx, 2.0), 4) + 0.02 * fbm(vec2(rx * 3.0, 5.0), 3);
  float ridgeNear = 0.062 + 0.042 * fbm(vec2(rx * 1.35 + 5.0, 8.0), 4) + 0.014 * fbm(vec2(rx * 4.2, 1.0), 3);

  float farMask = smoothstep(ridgeFar + 0.004, ridgeFar - 0.004, uv.y);
  float nearMask = smoothstep(ridgeNear + 0.003, ridgeNear - 0.003, uv.y);
  float auroraAtHorizon = clamp(curtainA * 0.8 + curtainB * 0.4, 0.0, 1.0);

  vec3 farCol = pal(0.02) * 0.9 + pal(0.36) * 0.07 * auroraAtHorizon;
  vec3 nearCol = pal(0.0) * 0.55;
  // Rim light where the curtains graze the ridgeline.
  col = mix(col, farCol, farMask * 0.88);
  col += pal(0.55) * exp(-abs(uv.y - ridgeFar) * 260.0) * auroraAtHorizon * 0.55 * step(0.0, ridgeFar);
  col = mix(col, nearCol, nearMask * 0.96);
  col += mix(pal(0.5), mint, 0.4) * exp(-abs(uv.y - ridgeNear) * 420.0) * (0.15 + 0.6 * auroraAtHorizon) * 0.5;

  // keep stars out of the mountains
  col *= 1.0 - 0.25 * smoothstep(0.75, 1.5, length(p * vec2(0.85, 1.1)));
  return vec4(col, 1.0);
}
`
