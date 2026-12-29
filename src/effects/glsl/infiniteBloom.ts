// Infinite Bloom — a living slice through a 4D quaternion Julia set. The slice
// plane tumbles through four dimensions over the loop, so the fractal folds,
// opens and re-forms into new lacework, coloured by escape contours and
// glowing orbit-trap filigree.
export const INFINITE_BLOOM_SHADER = /* glsl */ `
vec4 ibQmul(vec4 a, vec4 b) {
  return vec4(
    a.x * b.x - a.y * b.y - a.z * b.z - a.w * b.w,
    a.x * b.y + a.y * b.x + a.z * b.w - a.w * b.z,
    a.x * b.z - a.y * b.w + a.z * b.x + a.w * b.y,
    a.x * b.w + a.y * b.z - a.z * b.y + a.w * b.x
  );
}

vec4 renderEffect(vec2 uv, vec2 p) {
  float ang = gPhase * TAU;
  float sd = gSeed * 0.017 + 4.2;
  vec2 ptr = toDesign(gPointer);
  float flowTurns = floor(u_flow + 0.5);
  float tumble = max(floor(u_tumble + 0.5), 1.0);
  float zoom = 1.15 * max(u_zoom, 0.3);
  vec2 q = p * zoom;

  // 4D slice plane: u lives in the (x,w) plane, v in the (y,z) plane; both
  // angles advance by whole turns per loop, with bass wobbling the slice.
  float th1 = ang + 0.55 * sd + 0.22 * gAudioBass * sin(ang + sd);
  float th2 = -tumble * ang + 0.9 + 0.16 * gAudioBass * sin(ang * 2.0 + 1.3);
  vec4 z = vec4(q.x * cos(th1), q.y * cos(th2), q.y * sin(th2), q.x * sin(th1));

  // Seed-jittered classic quaternion constant.
  vec4 c = vec4(-0.2, 0.6, 0.2, 0.2)
         + 0.1 * vec4(hash11(sd + 1.3), hash11(sd + 2.7), hash11(sd + 3.9), hash11(sd + 5.1))
         - 0.05;

  float trap = 1e6;
  float trap2 = 1e6;
  float r2 = 0.0;
  float it = 0.0;
  float escaped = 0.0;
  for (int i = 0; i < 42; i++) {
    z = ibQmul(z, z) + c;
    r2 = dot(z, z);
    trap = min(trap, abs(z.y) + 0.35 * abs(z.w));
    trap2 = min(trap2, abs(z.x) + 0.5 * abs(z.z));
    if (r2 > 36.0) {
      escaped = 1.0;
      it = float(i) + 1.0;
      break;
    }
  }
  // Smooth escape count. Points that start far outside the set escape on the
  // first step with a negative count, so they fade out instead of glowing.
  float muRaw = 42.0;
  if (escaped > 0.5) {
    muRaw = it - log2(max(0.5 * log(r2), 1e-6));
  }
  float muC = clamp(muRaw, 0.0, 42.0);
  float nearFade = escaped > 0.5 ? smoothstep(-0.35, 1.7, muRaw) : 1.0;
  float glow = exp(-muC * 0.5) * nearFade * (1.0 + 0.32 * gAudioBass + 0.38 * gAudioBeat + 0.2 * gAudioLevel);
  float halo = exp(-muC * 0.15) * nearFade;
  float stripe = 0.5 + 0.5 * sin(muC * (1.15 * u_bands) + trap * 9.0 + flowTurns * ang + 1.3 * trap2 + 0.8 * gAudioMid);
  float inside = 1.0 - escaped;
  vec3 cHot = mix(pal(0.95), vec3(1.0), 0.5);

  // ---- Escaping region: halo, contour bands and boundary glow ---------------
  vec3 col = pal(0.0) * 0.85;
  col += pal(0.18 + 0.24 * stripe) * halo * halo * 0.34;
  col += pal(0.46 + 0.36 * stripe) * glow * 0.72;
  col += cHot * pow(glow, 2.4) * 0.55;

  // Orbit-trap filigree (threads where the orbit skims a plane).
  float fil = smoothstep(0.16, 0.0, trap) * (0.55 + 0.45 * sin(muC * 2.3 + flowTurns * ang));
  float fil2 = smoothstep(0.2, 0.0, trap2);
  float detail = clamp(u_detail, 0.0, 1.0);
  col += mix(pal(0.68 + 0.22 * stripe), cHot, 0.42) * fil * glow * (0.28 + 0.85 * detail) * (0.92 + 0.24 * gAudioHigh);
  col += pal(0.56) * fil2 * glow * 0.26 * (0.4 + 0.85 * detail);

  // ---- Trapped region: deep velvet with glowing trap lace -------------------
  float lace = smoothstep(0.16, 0.0, trap);
  float lace2 = smoothstep(0.13, 0.0, trap2);
  float hemi = smoothstep(0.0, 0.45, trap2 + 0.25);
  vec3 inCol = pal(0.05 + 0.22 * stripe + 0.2 * hemi) * (0.44 + 0.42 * hemi);
  inCol += pal(0.58 + 0.26 * stripe) * lace * 0.3 * detail;
  inCol += cHot * smoothstep(0.04, 0.0, trap) * 0.34 * detail * (0.9 + 0.3 * gAudioHigh);
  inCol += pal(0.64) * lace2 * 0.4 * detail;
  col = mix(col, inCol, inside);

  // ---- Audio + interaction ---------------------------------------------------
  float r = length(p);
  float beatR = (1.0 - gAudioBeat) * 1.3;
  col += cHot * gAudioBeat * exp(-pow((r - beatR) * 6.5, 2.0)) * 0.3;

  vec2 pd = p - ptr;
  float pd2 = dot(pd, pd);
  col += cHot * exp(-pd2 * 9.0) * gInteraction * 0.22;
  col += mix(pal(0.7), cHot, 0.4) * exp(-pd2 * 2.0) * gInteraction * 0.16;
  col += cHot * pulseRing(p, 1.15, 0.065) * 0.62;
  col += pal(0.68) * pulseRing(p, 0.9, 0.24) * 0.24;

  col *= 1.0 - 0.28 * smoothstep(0.9, 1.75, r);
  return vec4(col, 1.0);
}
`
