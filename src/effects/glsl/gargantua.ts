// Gargantua — a relativistic black hole. A razor-thin photon ring hugs a pitch
// black event horizon while an incandescent accretion disk wraps around it: the
// near side crosses in front as a Doppler-beamed band, the far side is lensed
// into a blazing arch above (and a thin echo below) the shadow, background
// stars smear into a frame-dragged Einstein ring, and twin polar jets fire out.
export const GARGANTUA_SHADER = /* glsl */ `
// Disk emission at one point of the accretion flow. rho and phi are disk-plane
// coordinates; "turns" whole rotations per loop keep the loop seamless.
vec3 gargDisk(float rho, float phi, float R, float ang, float sd, float turns, out float present) {
  float rIn = R * 1.16;
  float rOut = R * 5.35;
  float t = (rho - rIn) / (rOut - rIn);
  if (t <= 0.0 || t >= 1.0) {
    present = 0.0;
    return vec3(0.0);
  }
  present = smoothstep(0.0, 0.03, t) * (1.0 - smoothstep(0.82, 1.0, t));
  float env = smoothstep(0.0, 0.045, t) * pow(1.0 - t, 2.35) * (1.0 - smoothstep(0.8, 1.0, t));

  // Rotating, log-spiralled turbulence. Each noise layer samples points on a
  // small circle in noise space (periodic in angle, seamless per whole turn)
  // while sweeping radially with rho, which stretches the plasma into thin
  // orbital strands instead of isotropic blobs.
  float swirl = 1.75 * log(max(rho / rIn, 0.25));
  float a = phi - turns * ang + swirl;
  vec2 c1 = vec2(cos(a), sin(a)) * 0.95 + vec2(rho * (4.2 / R), 3.1) + vec2(sd);
  float n1 = fbm(c1 + vec2(0.5 * cos(ang), 0.5 * sin(ang)), 4);
  float a2 = a - 2.5 * swirl + 0.8;
  vec2 c2 = vec2(cos(a2), sin(a2)) * 1.8 + vec2(rho * (6.5 / R), 7.7) + vec2(sd * 1.7);
  float n2 = ridged(c2 + vec2(-0.45 * sin(ang), 0.45 * cos(ang)), 3);
  float fil = pow(clamp(n2, 0.0, 1.0), 2.4);

  float heat = clamp(1.0 - t * 1.04 + (n1 - 0.5) * 0.55 + (n2 - 0.4) * 0.22 + 0.1 * gAudioMid, 0.0, 1.0);
  float turb = (0.48 + 0.52 * smoothstep(-0.45, 0.5, n1) + 0.52 * fil) * (0.82 + 0.3 * u_turbulence);
  float dens = env * turb * (0.5 + 0.5 * heat);

  vec3 cOuter = pal(0.44 + 0.14 * t + 0.05 * n1);
  vec3 cMid = pal(0.78 + 0.09 * (n1 - 0.5));
  vec3 cHot = mix(pal(0.965), vec3(1.0), 0.55);
  vec3 col = mix(cOuter, cMid, smoothstep(0.0, 0.52, heat));
  col = mix(col, cHot, smoothstep(0.45, 1.0, heat) * 0.86);
  col += cHot * fil * env * 0.6;
  return col * dens * 1.5;
}

vec4 renderEffect(vec2 uv, vec2 p) {
  float ang = gPhase * TAU;
  float sd = gSeed * 0.013 + 1.7;
  vec2 ptr = toDesign(gPointer);

  // Bass swells the hole slightly; beats make it breathe.
  float R = u_horizon * (1.0 + 0.032 * gAudioBass + 0.02 * gAudioBeat);
  vec2 q = p / R;
  float r = length(q);
  float turns = floor(u_spin + 0.5);

  // ---- Lensed sky: radial compression + frame-dragging swirl ---------------
  float lens = u_lensing * (1.0 + 0.07 * gAudioBass + 0.05 * gAudioBeat);
  float bend = 1.0 - lens * 0.46 / (r * r + 0.2);
  float drag = -lens * 0.7 / (r * r + 0.34);
  vec2 sky = rot(drag) * q * bend;
  sky = rot(0.06 * sin(ang + sd) * gInteraction * 0.0) * sky;

  // Background stars, stretched into arcs by the bend.
  vec2 sp = sky * (R * 5.4) + vec2(sd * 7.0, sd * 3.0);
  float stars = 0.0;
  vec2 cc = floor(sp);
  vec2 ff = fract(sp) - 0.5;
  float h1 = hash21(cc + 4.7);
  vec2 off1 = (hash22(cc * 1.31 + 2.1) - 0.5) * 0.7;
  float d1 = length(ff - off1);
  float tw1 = 0.6 + 0.4 * sin(ang * 2.0 + h1 * 80.0 + sd);
  float rad1 = 0.032 + 0.085 * pow(h1, 3.5);
  stars += smoothstep(rad1, 0.0, d1) * step(0.84, h1) * (0.35 + 1.5 * pow(h1, 5.0)) * tw1;

  vec2 sp2 = sky * (R * 12.5) + vec2(sd * 3.0 + 11.0, 7.0);
  vec2 cc2 = floor(sp2);
  vec2 ff2 = fract(sp2) - 0.5;
  float h2 = hash21(cc2 + 9.1);
  vec2 off2 = (hash22(cc2 * 1.73 + 5.3) - 0.5) * 0.72;
  float d2 = length(ff2 - off2);
  float tw2 = 0.55 + 0.45 * sin(ang * 3.0 + h2 * 90.0);
  stars += smoothstep(0.05 + 0.035 * h2, 0.0, d2) * step(0.78, h2) * 0.5 * (0.35 + 0.9 * h2) * tw2;

  // Lensed dust clouds behind the hole.
  float dust = fbm(sky * 1.3 + vec2(sd * 2.0) + circ(ang, 0.2), 4);
  float dust2 = fbm(sky * 2.3 + vec2(3.3, sd) - circ(ang, 0.24), 3);

  vec3 col = pal(0.0) * 0.62;
  col += mix(pal(0.14), pal(0.27), smoothstep(-0.3, 0.6, dust)) * smoothstep(-0.25, 0.75, dust * 0.65 + dust2 * 0.5) * 0.34;
  col += pal(0.2) * 0.12 * smoothstep(0.0, 0.7, dust2) * exp(-r * 0.3);
  vec3 starCol = mix(pal(0.84), vec3(1.0), 0.55);
  col += starCol * stars * u_stars * (1.0 + 0.85 * gAudioHigh) * (0.55 + 0.45 * smoothstep(-0.1, 0.5, dust + 0.4));

  // ---- Accretion disk -------------------------------------------------------
  float tilt = clamp(u_tilt, 0.05, 0.6);
  // Direct image of the near side (an inclined ellipse below the hole).
  vec2 dF = vec2(q.x, q.y / tilt) * R;
  float pF;
  vec3 cF = gargDisk(length(dF), atan(dF.y, dF.x), R, ang, sd, turns, pF);
  // Lensed image of the far side (a halo hugging the shadow).
  float pL;
  vec3 cL = gargDisk(r * R * (1.0 + 0.012 * sin(ang + sd)), atan(q.y, q.x), R, ang, sd, turns, pL);

  float top = smoothstep(-0.35, 0.7, q.y / max(r, 1e-4));
  float nearMask = smoothstep(0.35, -0.05, q.y) * pF;
  float side = -q.x / max(r, 1e-4);
  vec3 cHot = mix(pal(0.965), vec3(1.0), 0.55);
  // Direct image: strong Doppler beaming (approaching left side burns hotter).
  float beamF = mix(1.0, clamp(1.0 + 0.72 * side, 0.22, 1.95), u_beaming);
  // Lensed arch: milder asymmetry so the whole top arc glows.
  float beamL = mix(1.0, clamp(1.0 + 0.4 * side, 0.45, 1.55), u_beaming);
  vec3 disk = cF * nearMask * (1.0 - 0.4 * top) * beamF + cL * pL * mix(0.14, 0.62, top) * beamL;
  // Blue-shift the approaching side toward white-hot; keep the receding side dusky.
  float approach = clamp(0.5 + 0.5 * side, 0.0, 1.0) * u_beaming;
  disk += cHot * dot(disk, vec3(0.3)) * 0.26 * approach;
  disk *= 1.0 + 0.38 * gAudioBass + 0.34 * gAudioBeat;

  // Event horizon shadow swallows the sky and the disk behind it.
  float shadow = smoothstep(1.0, 1.055, r);
  col *= shadow;
  col += disk * shadow * 1.05;

  // ---- Photon ring + lensed glow -------------------------------------------
  float ring1 = exp(-pow((r - 1.026) * 46.0, 2.0));
  float ring2 = exp(-pow((r - 1.078) * 56.0, 2.0)) * 0.42;
  float ringHalo = exp(-abs(r - 1.06) * 6.5) * 0.24;
  float ringI = u_ring * (0.58 + 0.42 * beamL + 0.8 * gAudioBeat + 0.28 * gAudioBass);
  col += mix(pal(0.84), cHot, 0.7) * (ring1 + ring2) * ringI * 1.75;
  col += pal(0.68) * ringHalo * ringI * 0.55;
  col += pal(0.58) * exp(-pow((r - 1.13) * 22.0, 2.0)) * 0.16 * (1.0 + 0.5 * gAudioBass);

  // Audio beat: a light echo ripples outward from the hole.
  float shockR = 1.15 + (1.0 - gAudioBeat) * 4.0;
  float shock = gAudioBeat * exp(-pow((r - shockR) * 3.0, 2.0));
  col += mix(pal(0.8), cHot, 0.45) * shock * 0.22 * (0.45 + 0.55 * top);

  // ---- Twin polar jets -------------------------------------------------------
  float ay = abs(q.y);
  float jStart = 1.03;
  float jw = 0.045 + 0.075 * max(ay - jStart, 0.0);
  float jwv = (q.x - 0.055 * sin(ay * 5.0 - ang * 2.0 + sd) * smoothstep(jStart, 3.0, ay)) / max(jw, 0.001);
  float jMask = smoothstep(jStart, jStart + 0.32, ay) * exp(-max(ay - jStart, 0.0) * 0.62);
  float knots = 0.55 + 0.45 * sin(ay * 12.5 - ang * 6.0 + 2.4 * gnoise(vec2(ay * 1.3 + sd, sd)));
  float jetBody = exp(-jwv * jwv * 1.7) * jMask * knots;
  float jetCore = exp(-jwv * jwv * 30.0) * jMask * knots;
  vec3 jetCol = mix(pal(0.46), mix(pal(0.92), vec3(1.0), 0.5), 0.35 + 0.45 * knots);
  float jetI = u_jet * (0.85 + 0.3 * gAudioHigh + 0.22 * gAudioBeat);
  col += jetCol * jetBody * jetI * 0.85;
  col += cHot * jetCore * jetI * 0.55;

  // ---- Interaction -----------------------------------------------------------
  vec2 pd = p - ptr;
  float pm = exp(-dot(pd, pd) * 8.0) * gInteraction;
  col += mix(pal(0.84), cHot, 0.5) * pm * 0.24;
  col += cHot * pulseRing(p, 1.2, 0.07) * 0.62;
  col += mix(pal(0.72), cHot, 0.3) * pulseRing(p, 0.86, 0.22) * 0.2;

  col *= 1.0 - 0.26 * smoothstep(0.92, 1.72, length(p));
  return vec4(col, 1.0);
}
`
