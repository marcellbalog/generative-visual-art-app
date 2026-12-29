// Liquid Silk — a height field of broad, multi-scale domain-warped folds, shaded
// as a glossy liquid surface with two studio lights, cool shadow bounce and a
// travelling iridescent sheen.
export const LIQUID_SILK_SHADER = /* glsl */ `
float silkHeight(vec2 q, float ang, float sd) {
  vec2 w = vec2(
    fbm(q * 0.68 + circ(ang, 0.32) + vec2(sd), 3),
    fbm(q * 0.68 + vec2(5.2, 1.3) + circ(ang + 2.1, 0.32) + vec2(sd), 3)
  );
  vec2 qq = q + w * u_distortion * 0.85;
  float h = fbm(qq * 0.95 + vec2(3.1) + circ(ang + 4.0, 0.22), 4);
  // Broad satin folds travelling through the surface.
  float f = 0.3 * sin(qq.x * 1.7 * u_folds + w.y * 2.0 + 0.5 * sin(ang))
          * cos(qq.y * 1.35 * u_folds - w.x * 1.8 + 0.4 * cos(ang));
  f += 0.1 * sin(qq.x * 2.6 * u_folds - qq.y * 1.9 * u_folds + w.x * 2.2 + sin(ang + 1.0));
  // Audio: bass sends low ripples across the liquid, highs add fine shimmer.
  f += 0.1 * gAudioBass * sin(qq.x * 3.6 + qq.y * 2.4 + ang * 2.0 + w.x * 2.0);
  f += 0.042 * gAudioHigh * sin(qq.x * 8.5 - qq.y * 6.5 + ang * 3.0 + w.y * 3.0);
  return (h * 1.2 + f) * u_depth;
}

vec4 renderEffect(vec2 uv, vec2 p) {
  float ang = gPhase * TAU;
  float sd = gSeed * 0.013 + 0.7;
  vec2 ptr = toDesign(gPointer);
  vec2 q = p * u_scale + vec2(sd, -sd);

  // Pointer presses a smooth dimple into the liquid.
  vec2 pd = p - ptr;
  float pr = length(pd);
  float ptrMask = exp(-pr * pr * 5.0) * gInteraction;
  q += pd * 0.4 * ptrMask;

  float e = 0.012 / max(u_scale, 0.4);
  float hC = silkHeight(q, ang, sd);
  float hX = silkHeight(q + vec2(e, 0.0), ang, sd);
  float hY = silkHeight(q + vec2(0.0, e), ang, sd);
  vec2 grad = vec2(hX - hC, hY - hC) / e;

  vec3 n = normalize(vec3(-grad.x * 0.46 * u_gloss, -grad.y * 0.42 * u_gloss, 1.0));
  vec3 V = vec3(0.0, 0.0, 1.0);
  vec3 L1 = normalize(vec3(-0.42, 0.58, 0.62));
  vec3 L2 = normalize(vec3(0.55, -0.35, 0.5));

  float diff = clamp(dot(n, L1), 0.0, 1.0);
  float diff2 = clamp(dot(n, L2), 0.0, 1.0);
  vec3 H1 = normalize(L1 + V);
  vec3 H2 = normalize(L2 + V);
  float ndH1 = clamp(dot(n, H1), 0.0, 1.0);
  float spec1 = pow(ndH1, 112.0 * u_gloss + 52.0);
  float spec2 = pow(clamp(dot(n, H2), 0.0, 1.0), 34.0 * u_gloss + 20.0);
  float sheen = pow(ndH1, 9.0);
  float fres = pow(1.0 - clamp(n.z, 0.0, 1.0), 3.0);

  // Body colour flows between palette stops with the height field and a slow hue current.
  float hnorm = clamp(hC * 0.9 + 0.5, 0.0, 1.0);
  float hue = clamp(
    0.44 + 0.36 * sin(q.x * 0.62 + q.y * 0.5 + sin(ang) + sd) + 0.36 * (hnorm - 0.5),
    0.0,
    1.0
  );
  vec3 base = pal(0.12 + 0.64 * hue);
  vec3 warm = pal(0.86);
  vec3 white = vec3(1.0);
  vec3 coolBounce = mix(vec3(0.1, 0.17, 0.44), pal(0.3), 0.25);

  vec3 col = base * (0.1 + 0.96 * diff * diff);
  col += coolBounce * (0.2 + 0.35 * diff2) * (0.3 + 0.5 * (1.0 - hnorm)) * 0.66;
  col += warm * sheen * (0.12 + 0.18 * gAudioMid) * u_chroma;
  col += base * 0.2 * smoothstep(0.05, 0.55, hC) * u_chroma;
  col += mix(warm, white, 0.7) * spec1 * (0.7 + 0.5 * gAudioBeat + 0.28 * gAudioHigh) * u_gloss;
  col += mix(pal(0.68), white, 0.55) * spec2 * 0.22 * u_gloss;
  col += pal(0.68) * fres * 0.2;

  // Deep valleys fall into shadow for contrast.
  col *= 0.24 + 0.76 * smoothstep(-0.55, 0.15, hC);
  col += pal(0.95) * pow(clamp(1.0 - n.z, 0.0, 1.0), 2.0) * 0.1;

  // Interaction highlights.
  col += mix(warm, white, 0.5) * pulseRing(p, 1.0, 0.11) * 0.4;
  col += mix(warm, white, 0.5) * ptrMask * 0.1;
  return vec4(col, 1.0);
}
`
