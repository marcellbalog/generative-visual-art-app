// Nebula Bloom — layered billowing clouds orbiting a compact luminous core,
// carved by dark dust lanes and sprinkled with parallax star fields.
export const NEBULA_BLOOM_SHADER = /* glsl */ `
vec4 renderEffect(vec2 uv, vec2 p) {
  float ang = gPhase * TAU;
  float sd = gSeed * 0.021 + 3.1;
  vec2 ptr = toDesign(gPointer);

  // Core position (interactive: the pointer tugs it gently).
  vec2 center = vec2((u_coreX - 0.5) * 1.35, (u_coreY - 0.5) * 1.05);
  center += (ptr - center) * 0.2 * gInteraction;

  vec2 q = (p - center) * u_scale;
  float r = length(q);

  // Spiral twist strongest near the core.
  float sw = u_swirl * (1.15 * exp(-r * 1.15) + 0.22) + 0.1 * sin(ang);
  q = rot(sw) * q;
  q += vec2(sd);

  // Layered domain-warped clouds.
  vec2 w = vec2(
    fbm(q * 0.9 + circ(ang, 0.4) + vec2(0.0, 3.1), 4),
    fbm(q * 0.9 + vec2(5.2, 1.3) + circ(ang + 2.0, 0.4), 4)
  );
  vec2 qa = q + w * (1.0 * u_distortion);
  float d1 = fbm(qa * 1.02 + vec2(1.7) + circ(ang + 4.0, 0.3), 5);
  float d2 = fbm(qa * 2.25 - w * 0.9 + vec2(8.4) + circ(ang + 1.2, 0.35), 4);
  float dust = fbm(qa * 1.55 + vec2(12.0) + circ(ang + 5.5, 0.4), 3);

  float coreSize = max(u_coreSize, 0.2) * (1.0 + 0.3 * gAudioBass + 0.1 * gAudioBeat);
  float fall = exp(-r * (1.02 + 0.36 / coreSize));
  float billow = smoothstep(-0.36, 0.46, d1 * 0.95 + d2 * 0.5 + 0.12 * u_clouds);
  float clouds = billow * (0.4 + 0.6 * fall) * u_clouds;

  // Dark dust lanes carve rifts through the glow.
  float lane = smoothstep(0.04, 0.52, dust);
  clouds *= mix(0.3, 1.0, lane);
  clouds *= 1.0 + 0.26 * gAudioMid + 0.18 * gAudioBass;

  float rn = clamp(r / (1.12 / coreSize), 0.0, 1.0);
  vec3 outer = pal(0.13 + 0.12 * d1);
  vec3 mid = pal(0.52 + 0.24 * d2 + 0.1 * sin(ang + rn * 6.0));
  vec3 inner = pal(0.84 + 0.12 * d1 + 0.05 * cos(ang + rn * 4.0));
  vec3 hot = mix(pal(0.97), vec3(1.0), 0.4);

  // Clouds fade into a clean halo around the core so the core stays a perfect jewel.
  float coreFade = smoothstep(0.05, 0.36, r);
  // Deep-space backdrop with a quiet indigo lift around the nebula.
  vec3 col = mix(pal(0.0), pal(0.085), exp(-r * r * 0.5)) * 0.95;

  // Outer veil of cool plasma.
  col += outer * (0.3 + 0.7 * smoothstep(-0.15, 0.5, d1)) * 0.46 * (1.0 - 0.45 * rn);
  // Billowing clouds, brighter toward the core.
  col += mid * clouds * (0.5 + 0.8 * (1.0 - rn)) * 0.95 * (0.3 + 0.7 * coreFade);
  // Luminous inner ridges and hot folds.
  float ridge = smoothstep(0.4, 0.9, d2 * 0.5 + 0.5 + 0.28 * d1);
  col += inner * ridge * (0.32 + 0.68 * clouds) * 0.58 * (0.25 + 0.75 * coreFade);
  col += inner * pow(clamp(clouds, 0.0, 1.0), 2.1) * (0.35 + 0.65 * (1.0 - rn)) * 0.85 * (0.25 + 0.75 * coreFade);

  // Compact luminous core + anamorphic streak.
  float coreGlow = exp(-r * 5.2 / coreSize);
  float coreHot = exp(-r * r * 120.0 / (coreSize * coreSize));
  col += pal(0.9) * coreGlow * (0.42 + 0.32 * gAudioBass + 0.35 * gAudioBeat);
  col += hot * coreHot * (0.8 + 0.45 * gAudioBeat + 0.28 * gAudioBass);
  vec2 sr = rot(-0.38) * q;
  float streak = exp(-abs(sr.y) * 62.0) * exp(-abs(sr.x) * 2.2);
  col += mix(inner, hot, 0.5) * streak * 0.3 * (0.75 + 0.25 * sin(ang + 1.0)) * coreFade;

  // Audio beat shockwave rippling through the nebula.
  float shock = gAudioBeat * exp(-abs(r - (1.0 - gAudioBeat) * 1.2) * 8.0);
  col += mix(inner, hot, 0.3) * shock * 0.34;

  // Stars: hidden where clouds are bright.
  float starVis = 1.0 - smoothstep(0.32, 0.0, clamp(clouds * 0.9 + coreHot, 0.0, 1.0));
  vec2 sp = uv * vec2(gAspect, 1.0) * 118.0;
  vec2 sc = floor(sp);
  vec2 sf = fract(sp) - 0.5;
  float srnd = hash21(sc + sd * 3.0);
  vec2 soff = (hash22(sc * 1.7 + 3.0) - 0.5) * 0.72;
  float star = smoothstep(0.08 * (0.6 + srnd), 0.0, length(sf - soff)) * step(0.88, srnd);
  float twinkle = 0.55 + 0.45 * sin(ang * 2.0 + srnd * 60.0);
  col += mix(pal(0.86), vec3(1.0), 0.5) * star * twinkle * u_stars * (1.0 + 0.9 * gAudioHigh) * starVis * 0.95;

  vec2 sp2 = sp * 2.3 + 7.0;
  vec2 sc2 = floor(sp2);
  vec2 sf2 = fract(sp2) - 0.5;
  float srnd2 = hash21(sc2 + 5.0 + sd);
  float star2 = smoothstep(0.11, 0.0, length(sf2 - (hash22(sc2) - 0.5) * 0.6)) * step(0.92, srnd2);
  col += pal(0.82) * star2 * (0.5 + 0.5 * sin(ang + srnd2 * 30.0)) * u_stars * (1.0 + 0.7 * gAudioHigh) * starVis * 0.55;

  // Pointer light and ripples.
  float pg = exp(-length(p - ptr) * 5.5) * gInteraction;
  col += mix(inner, hot, 0.35) * pg * 0.18;
  col += inner * pulseRing(p, 1.05, 0.1) * 0.45;
  col += mid * pulseRing(p, 0.8, 0.3) * 0.24;

  col *= 1.0 - 0.3 * smoothstep(0.82, 1.62, length(p));
  return vec4(col, 1.0);
}
`
