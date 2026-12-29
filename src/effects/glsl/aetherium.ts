// Aetherium — a true 3D ray-marched gyroscope relic drifting above a black
// mirror floor. A faceted crystal octahedron burns at the centre of four
// precessing, rippling chrome rings while luminous satellites orbit around
// them. An orbiting camera reveals a deep-space sky with a ringed planet, and
// the mirror floor reflects the whole artifact through slow, liquid ripples.
// Click to send a pulse ring across the floor and flare the crystal.
export const AETHERIUM_SHADER = /* glsl */ `
const float AE_FLOOR = -1.3;
const float AE_SCALE = 0.8;
const float AE_BOUND = 1.3;

mat3 rotX3(float a) {
  float c = cos(a);
  float s = sin(a);
  return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c);
}
mat3 rotY3(float a) {
  float c = cos(a);
  float s = sin(a);
  return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c);
}
mat3 rotZ3(float a) {
  float c = cos(a);
  float s = sin(a);
  return mat3(c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0);
}

float aeTorus(vec3 p, vec2 t) {
  vec2 q = vec2(length(p.xz) - t.x, p.y);
  return length(q) - t.y;
}

// Deep-space environment used both as the visible sky and as the reflection
// map for the chrome rings and crystal.
vec3 aeSky(vec3 d, float ang, float sd) {
  vec3 col = mix(pal(0.025) * 0.82, pal(0.12) * 0.88, smoothstep(-0.45, 0.85, d.y));
  // Soft nebula veils.
  vec2 nuv = d.xz / (abs(d.y) + 0.38) * 0.72 + vec2(sd * 0.6, sd * 0.3);
  vec2 nw = vec2(fbm(nuv * 0.9 + vec2(sd, 2.1) + circ(ang, 0.25), 3), fbm(nuv * 0.9 + vec2(4.7, sd) + circ(ang + 2.0, 0.25), 3));
  float n1 = fbm(nuv + nw * 0.85, 4);
  float n2 = fbm(nuv * 2.1 + nw * 0.6 + vec2(5.1, 2.3), 3);
  float nebA = smoothstep(-0.1, 0.58, n1) * smoothstep(-0.55, 0.3, d.y + 0.15);
  col += pal(0.25) * nebA * 0.36 * u_sky;
  col += pal(0.48) * smoothstep(0.08, 0.72, n1 * 0.72 + n2 * 0.48) * 0.25 * u_sky;
  col += pal(0.66) * pow(max(n2, 0.0), 3.0) * 0.12 * u_sky;

  // Stars on the celestial sphere.
  vec2 suv = vec2(atan(d.z, d.x) / TAU + 0.5, asin(clamp(d.y, -1.0, 1.0)) / PI + 0.5);
  vec2 sg = suv * vec2(148.0, 70.0) + vec2(sd * 3.7, sd * 2.1);
  vec2 sc = floor(sg);
  vec2 sf = fract(sg) - 0.5;
  float sh = hash21(sc + 3.1);
  vec2 so = (hash22(sc * 1.3 + 1.9) - 0.5) * 0.64;
  float star = smoothstep(0.13, 0.015, length(sf - so)) * step(0.87, sh);
  // Hide the atan wrap seam.
  star *= smoothstep(0.0, 0.035, min(suv.x, 1.0 - suv.x));
  float stw = 0.55 + 0.45 * sin(ang * 2.0 + sh * 85.0);
  col += mix(pal(0.82), vec3(1.0), 0.5) * star * stw * u_sky * 0.95;
  col += mix(pal(0.66), vec3(0.92, 0.98, 1.0), 0.5) * star * star * stw * u_sky * 0.35 * step(0.95, sh);

  // Ringed ice giant fixed far away in the celestial sphere. As the camera
  // orbits the relic it drifts across the sky like a real background object.
  vec3 md = normalize(vec3(-0.62, 0.02, -0.78));
  float ca = dot(d, md);
  if (ca > 0.93) {
    float rad = 0.135;
    float sr = sin(rad);
    vec3 mx = normalize(cross(vec3(0.0, 1.0, 0.0), md));
    vec3 my = cross(md, mx);
    vec2 pp = vec2(dot(d, mx), dot(d, my)) / sr;
    float rr = length(pp);
    vec2 rq = rot(-0.42) * pp;
    float er = length(vec2(rq.x, rq.y * 3.5)) - 1.58;
    float ringBand = smoothstep(0.15, 0.0, abs(er)) * (0.55 + 0.45 * sin(rq.x * 8.0 + 1.3));
    vec3 ringCol = mix(pal(0.52), pal(0.86), 0.55);
    float ringBack = ringBand * (1.0 - smoothstep(0.02, 0.14, rq.y));
    col += ringCol * ringBack * 0.4 * u_sky;

    // Planet disc.
    float disc = 1.0 - smoothstep(0.965, 1.0, rr);
    if (disc > 0.001) {
      float mu = sqrt(max(1.0 - rr * rr, 0.0));
      vec3 pn = normalize(md * mu + mx * pp.x + my * pp.y);
      // Light the planet from the camera side so a bright gibbous disc always
      // greets the viewer, with its terminator falling on the lower right.
      vec3 pl = normalize(mx * (-0.45) + my * 0.5 + md * 0.72);
      float diff = clamp(dot(pn, pl) * 1.15 + 0.1, 0.0, 1.0) * smoothstep(0.0, 0.2, mu);
      float bands = 0.5 + 0.5 * sin(pp.y * 8.5 + 0.9 * sin(pp.x * 4.0 + 0.8 * sin(pp.y * 3.0 + 1.0)));
      float bandMix = smoothstep(0.25, 0.8, bands);
      vec3 pcol = mix(pal(0.16), pal(0.4), bandMix);
      pcol = mix(pcol, pal(0.64), bandMix * 0.3 * diff);
      pcol *= 0.14 + 0.62 * diff;
      pcol += pal(0.6) * pow(1.0 - mu, 3.2) * 0.28 * u_sky;
      col = mix(col, pcol, disc);
    }
    // Front half of the ring crosses in front of the planet.
    float ringFront = ringBand * smoothstep(0.0, 0.12, rq.y);
    col = mix(col, ringCol * 0.62, ringFront * 0.62 * disc);
  }
  return col;
}

// Signed distance field of the whole relic. Geometry is authored in a unit
// frame and scaled down by AE_SCALE into world space.
float aeMap(vec3 p, mat3 wA, mat3 wB, mat3 wC, mat3 wD, mat3 cr, vec3 o0, vec3 o1, vec3 o2, vec3 o3, float coreK, float ang) {
  vec3 ps = p / AE_SCALE;
  vec3 pa = wA * ps;
  float aa = atan(pa.z, pa.x);
  float d = aeTorus(pa, vec2(1.08 + 0.026 * cos(3.0 * aa + ang * 2.0), 0.05));

  vec3 pb = wB * ps;
  float ab = atan(pb.z, pb.x);
  d = min(d, aeTorus(pb, vec2(1.14 + 0.022 * cos(4.0 * ab - ang * 2.0 + 1.3), 0.043)));

  vec3 pc = wC * ps;
  float ac = atan(pc.z, pc.x);
  d = min(d, aeTorus(pc, vec2(1.04 + 0.03 * cos(2.0 * ac + ang * 2.0 + 2.1), 0.045)));

  vec3 pd = wD * ps;
  float ad = atan(pd.z, pd.x);
  d = min(d, aeTorus(pd, vec2(1.43 + 0.014 * cos(5.0 * ad - ang * 2.0), 0.018)));

  // Faceted crystal core: an elongated octahedron tumbling on its own axis.
  vec3 cp = cr * ps;
  float dc = (abs(cp.x) + abs(cp.y * 0.84) + abs(cp.z) - 0.36 * coreK) * 0.57735;
  d = min(d, dc);

  // Glowing satellites on tilted orbits.
  d = min(d, length(ps - o0) - 0.062);
  d = min(d, length(ps - o1) - 0.056);
  d = min(d, length(ps - o2) - 0.05);
  d = min(d, length(ps - o3) - 0.058);
  return d * AE_SCALE;
}

float aeMarch(vec3 ro, vec3 rd, mat3 wA, mat3 wB, mat3 wC, mat3 wD, mat3 cr, vec3 o0, vec3 o1, vec3 o2, vec3 o3, float coreK, float ang) {
  float b = dot(ro, rd);
  float c = dot(ro, ro) - AE_BOUND * AE_BOUND;
  float h = b * b - c;
  if (h < 0.0) return -1.0;
  h = sqrt(h);
  float t = max(-b - h, 0.0);
  float tmax = -b + h;
  for (int i = 0; i < 72; i++) {
    float d = aeMap(ro + rd * t, wA, wB, wC, wD, cr, o0, o1, o2, o3, coreK, ang);
    if (d < 0.0016) return t;
    t += max(d * 0.88, 0.0035);
    if (t > tmax) break;
  }
  return -1.0;
}

vec3 aeNormal(vec3 p, mat3 wA, mat3 wB, mat3 wC, mat3 wD, mat3 cr, vec3 o0, vec3 o1, vec3 o2, vec3 o3, float coreK, float ang) {
  vec2 e = vec2(1.0, -1.0) * 0.0013;
  return normalize(
    e.xyy * aeMap(p + e.xyy, wA, wB, wC, wD, cr, o0, o1, o2, o3, coreK, ang) +
    e.yyx * aeMap(p + e.yyx, wA, wB, wC, wD, cr, o0, o1, o2, o3, coreK, ang) +
    e.yxy * aeMap(p + e.yxy, wA, wB, wC, wD, cr, o0, o1, o2, o3, coreK, ang) +
    e.xxx * aeMap(p + e.xxx, wA, wB, wC, wD, cr, o0, o1, o2, o3, coreK, ang)
  );
}

vec3 aeShade(vec3 p, vec3 rd, mat3 wA, mat3 wB, mat3 wC, mat3 wD, mat3 cr, vec3 o0, vec3 o1, vec3 o2, vec3 o3, float coreK, float ang, float sd) {
  vec3 n = aeNormal(p, wA, wB, wC, wD, cr, o0, o1, o2, o3, coreK, ang);
  float aoA = clamp(aeMap(p + n * 0.075, wA, wB, wC, wD, cr, o0, o1, o2, o3, coreK, ang) / 0.075, 0.0, 1.0);
  float aoB = clamp(aeMap(p + n * 0.028, wA, wB, wC, wD, cr, o0, o1, o2, o3, coreK, ang) / 0.028, 0.0, 1.0);
  float ao = mix(1.0, min(aoA, aoB), 0.8);

  vec3 L = normalize(vec3(-0.46, 0.82, 0.56));
  vec3 V = -rd;
  float ndv = max(dot(n, V), 0.0);
  float fres = pow(1.0 - ndv, 3.2);
  vec3 env = aeSky(reflect(rd, n), ang, sd);
  vec3 H = normalize(L + V);
  float spec = pow(max(dot(n, H), 0.0), 120.0);
  float ndl = 0.5 + 0.5 * dot(n, L);

  vec3 R = reflect(rd, n);
  vec3 L2 = normalize(vec3(0.72, -0.15, 0.42));

  // Polished chrome for the rings and satellites: dark metallic body, sky
  // reflections, and crisp warm/cool studio-light streaks across the tubes.
  vec3 metal = mix(pal(0.12), pal(0.38), ndl) * 0.38;
  metal += env * (0.48 + 0.46 * fres) * u_polish + pal(0.3) * 0.12;
  float keyA = pow(max(dot(R, L), 0.0), 9.0);
  float keyB = pow(max(dot(R, L), 0.0), 46.0);
  metal += mix(pal(0.82), vec3(1.0, 0.96, 0.85), 0.6) * (keyA * 0.5 + keyB * 1.75) * u_polish;
  metal += mix(pal(0.55), vec3(0.8, 0.95, 1.0), 0.5) * pow(max(dot(R, L2), 0.0), 8.0) * 0.42 * u_polish;
  metal += mix(pal(0.82), vec3(1.0), 0.5) * spec * 3.2 * u_polish;
  metal += mix(pal(0.64), pal(0.86), 0.4) * fres * (0.34 + 0.12 * gAudioHigh) * u_rings;
  metal += pal(0.2) * 0.12 * (0.5 + 0.5 * n.y);

  // Faceted crystal core: glassy, self-luminous and alive with inner light.
  vec3 coreC = mix(pal(0.18), pal(0.54), ndl);
  coreC += env * (0.42 + 0.5 * fres) * u_polish;
  coreC += mix(pal(0.76), vec3(1.0, 0.97, 0.9), 0.5) * keyB * 1.1 * u_polish;
  coreC += mix(pal(0.82), vec3(1.0), 0.55) * pow(max(dot(n, H), 0.0), 72.0) * 2.2 * u_polish;
  coreC += mix(pal(0.68), vec3(1.0), 0.45) * fres * 1.0 * u_rings;
  float pulseK = 0.78 + 0.22 * sin(ang * 2.0 + p.y * 9.0 + sd);
  coreC += pal(0.78) * (0.1 + 0.08 * fres) * pulseK * u_rings * (0.8 + 0.45 * gAudioBass + 0.35 * gAudioBeat);
  // Sharp glassy rim along the silhouette.
  coreC += mix(pal(0.8), vec3(1.0), 0.5) * pow(1.0 - ndv, 6.0) * 0.75 * u_rings;

  float coreLim = min((0.5 * coreK + 0.14) * AE_SCALE, 0.7);
  float isCore = 1.0 - smoothstep(coreLim - 0.035, coreLim + 0.035, length(p));
  vec3 obj = mix(metal, coreC, isCore);

  // Satellites glow like captive stars (orbits live in the scaled unit frame).
  vec3 ps = p / AE_SCALE;
  float od = min(min(length(ps - o0), length(ps - o1)), min(length(ps - o2), length(ps - o3)));
  float orbR = 0.062;
  float isOrb = 1.0 - smoothstep(orbR * 0.65, orbR * 1.75, od);
  obj += mix(pal(0.72), vec3(1.0), 0.5) * isOrb * (0.95 + 0.42 * gAudioHigh + 0.32 * gAudioBeat);

  obj *= mix(0.5, 1.0, ao);
  obj *= 1.0 + 0.1 * gAudioBass + 0.12 * gAudioBeat;
  return obj;
}

vec4 renderEffect(vec2 uv, vec2 p) {
  float ang = gPhase * TAU;
  float sd = gSeed * 0.013 + 4.7;
  vec2 ptr = toDesign(gPointer);
  float turns = floor(u_spin + 0.5);
  float orbit = floor(u_orbit + 0.5);
  float coreK = u_core;

  // ---- Camera: high dolly looking down so both the relic and its mirror
  // reflection sit in frame. The orbit is timed so the fixed ice giant drifts
  // into the upper-left sky a third of the way through the loop. -------------
  float az = -1.84 + ang * orbit;
  float el = 0.135 + 0.035 * sin(ang + 0.6);
  vec3 ro = 4.65 * vec3(sin(az) * cos(el), sin(el), cos(az) * cos(el));
  vec3 ta = vec3(0.0, -0.66, 0.0);
  vec3 fw = normalize(ta - ro);
  vec3 rt = normalize(cross(fw, vec3(0.0, 1.0, 0.0)));
  vec3 up = cross(rt, fw);
  vec2 s = (uv - 0.5) * 2.0;
  vec3 rd = normalize(fw * 1.94 + (rt * s.x + up * s.y) / max(u_zoom, 0.4));

  // ---- Animated object transforms --------------------------------------------
  mat3 wr = rotY3(ang * turns + 0.35);
  mat3 cr = rotX3(0.25) * rotY3(ang * 2.0 + 0.3);
  mat3 wA = rotZ3(0.2) * rotX3(0.58) * wr;
  mat3 wB = rotZ3(1.05) * rotX3(-0.55) * wr;
  mat3 wC = rotZ3(-0.82) * rotX3(1.25) * wr;
  mat3 wD = wr;

  // Four satellites on tilted orbits in the scaled object frame (seamless).
  vec3 o0 = vec3(cos(ang + 0.3) * 1.42, 0.26 * sin(ang + 0.9), sin(ang + 0.3) * 1.42);
  vec3 o1 = vec3(cos(-ang + 2.0) * 1.48, 0.3 * sin(ang * 2.0 + 0.2), sin(-ang + 2.0) * 1.48);
  vec3 o2 = vec3(cos(ang * 2.0 + 4.0) * 1.36, 0.22 * sin(ang + 2.4), sin(ang * 2.0 + 4.0) * 1.36);
  vec3 o3 = vec3(cos(-ang + 5.1) * 1.46, 0.32 * sin(ang + 4.0), sin(-ang + 5.1) * 1.46);

  // ---- Ray march the relic and intersect the mirror floor ---------------------
  float tObj = aeMarch(ro, rd, wA, wB, wC, wD, cr, o0, o1, o2, o3, coreK, ang);
  float tFloor = 1e9;
  if (rd.y < -0.0001) tFloor = (AE_FLOOR - ro.y) / rd.y;
  float tHit = 1e9;
  if (tObj > 0.0 && tObj < tFloor) tHit = tObj;

  vec3 col;
  if (tHit < 1e8) {
    // Object pixel: shade the surface directly.
    vec3 hp = ro + rd * tHit;
    col = aeShade(hp, rd, wA, wB, wC, wD, cr, o0, o1, o2, o3, coreK, ang, sd);
  } else if (tFloor < 120.0) {
    // Mirror floor pixel: perturb the mirror normal with liquid ripples and
    // trace a single reflection ray through the scene.
    vec3 pf = ro + rd * tFloor;
    float beam = exp(-dot(pf.xz, pf.xz) * 0.17) * 0.006 + 0.0022;
    float ripX = beam * 3.0 * sin(pf.z * 7.2 + ang * 4.0 + pf.x * 2.6)
               + beam * 1.8 * sin(pf.z * 15.0 - ang * 6.0 + pf.x * 6.3)
               + beam * 1.2 * sin(pf.x * 11.0 + pf.z * 8.0 + ang * 6.0);
    float ripZ = beam * 3.0 * cos(pf.x * 6.7 - ang * 4.0 + pf.z * 2.8)
               + beam * 1.8 * cos(pf.x * 14.0 + ang * 6.0 + pf.z * 5.1)
               + beam * 1.2 * cos(pf.z * 11.0 - pf.x * 6.0 - ang * 6.0);
    vec3 nF = normalize(vec3(ripX, 1.0, ripZ));
    vec3 rr = reflect(rd, nF);
    rr.y = abs(rr.y) + 0.004;
    rr = normalize(rr);
    vec3 fo = vec3(pf.x, AE_FLOOR + 0.012, pf.z);
    float tR = aeMarch(fo, rr, wA, wB, wC, wD, cr, o0, o1, o2, o3, coreK, ang);
    vec3 refl;
    if (tR > 0.0) refl = aeShade(fo + rr * tR, rr, wA, wB, wC, wD, cr, o0, o1, o2, o3, coreK, ang, sd);
    else refl = aeSky(rr, ang, sd);

    // Obsidian floor with concentric engraved light rings around the relic.
    float fr = length(pf.xz);
    vec3 floorCol = pal(0.028) * 0.95 + pal(0.12) * 0.12;
    float engr = exp(-pow((fr - 1.42) * 22.0, 2.0)) + 0.75 * exp(-pow((fr - 1.86) * 16.0, 2.0)) + 0.55 * exp(-pow((fr - 2.42) * 11.0, 2.0));
    floorCol += pal(0.58) * engr * 0.2 * u_rings * (0.75 + 0.25 * sin(ang * 2.0 + fr * 2.0));
    // Radial sweep marks between the two inner rings.
    float spokeF = pow(0.5 + 0.5 * sin(atan(pf.z, pf.x) * 36.0 + ang * 2.0), 12.0);
    floorCol += pal(0.5) * spokeF * smoothstep(1.55, 1.62, fr) * (1.0 - smoothstep(1.8, 1.88, fr)) * 0.16 * u_rings;

    float contact = exp(-fr * fr * 0.5);
    float fres = 0.42 + 0.58 * pow(1.0 - clamp(-rd.y, 0.0, 1.0), 2.5);
    float mirrorK = clamp(u_mirror * (0.56 + 0.46 * fres) * (1.0 - 0.22 * contact), 0.0, 1.2);
    floorCol *= 1.0 - 0.3 * contact * clamp(u_mirror, 0.0, 1.0);
    col = mix(floorCol, refl, clamp(mirrorK, 0.0, 1.0));
    col += pal(0.65) * contact * 0.07 * u_rings * (1.0 + 0.5 * gAudioBeat);

    // Melt into the horizon haze.
    float fogF = 1.0 - exp(-tFloor * 0.042);
    vec3 hdir = normalize(vec3(rd.x, 0.02, rd.z));
    col = mix(col, aeSky(hdir, ang, sd) * 0.78, fogF * 0.78);
  } else {
    col = aeSky(rd, ang, sd);
  }

  // ---- Foreground cosmic dust -------------------------------------------------
  {
    vec2 dp = (uv * vec2(gAspect, 1.0) + vec2(sd * 0.1, 0.0)) * 54.0;
    dp += vec2(0.35, 0.42) * sin(ang + vec2(0.0, 1.9));
    vec2 dc = floor(dp);
    vec2 df = fract(dp) - 0.5;
    float dh = hash21(dc + 6.7);
    vec2 doff = (hash22(dc * 1.31 + 4.1) - 0.5) * 0.6;
    float dd = length(df - doff);
    float mote = smoothstep(0.075, 0.0, dd) * step(0.87, dh);
    float tw = pow(0.5 + 0.5 * sin(ang * 3.0 + dh * 90.0), 2.0);
    col += mix(pal(0.66), vec3(0.95, 1.0, 1.0), fract(dh * 7.3)) * mote * (0.3 + 0.85 * tw + 0.4 * gAudioHigh) * 0.65 * u_sky;
  }

  // ---- Interaction ------------------------------------------------------------
  vec2 pd = p - ptr;
  float pd2 = dot(pd, pd);
  col += mix(pal(0.66), vec3(0.85, 1.0, 1.0), 0.45) * exp(-pd2 * 8.0) * gInteraction * 0.24;
  col += vec3(0.9, 0.98, 1.0) * exp(-pd2 * 75.0) * gInteraction * (0.55 + 0.25 * gAudioHigh);
  col += mix(pal(0.7), vec3(0.95, 1.0, 1.0), 0.5) * pulseRing(p, 1.25, 0.05) * 0.9;
  col += pal(0.6) * pulseRing(p, 0.92, 0.2) * 0.38;
  col += pal(0.72) * pulseRing(p, 1.55, 0.13) * 0.22;
  // Beat shockwave + crystal flare.
  float br = (1.0 - gAudioBeat) * 1.2;
  float bp = length(p) / max(u_zoom, 0.5);
  col += mix(pal(0.68), vec3(0.9, 1.0, 1.0), 0.5) * gAudioBeat * exp(-pow((bp - br) * 6.0, 2.0)) * 0.22;
  col *= 1.0 + 0.08 * gPulse;

  col *= 1.0 - 0.34 * smoothstep(0.9, 1.85, length(p * vec2(0.84, 1.0)));
  col += (hash21(gl_FragCoord.xy + gPhase * 17.0) - 0.5) * 0.01;
  return vec4(max(col, 0.0), 1.0);
}
`
